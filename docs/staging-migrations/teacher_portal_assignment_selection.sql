-- Staging only: explicit selected-roster mode. Keep existing all-class requests compatible.
CREATE OR REPLACE FUNCTION education_private.teacher_assignment_create(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
 target jsonb:=p->'target'; profile text:=target->>'teacherId'; subject text:=target->>'subjectId';
 v_class text:=CASE WHEN target->>'recipientType'='CLASS' THEN target->>'recipientId' END;
 ids text[]; expected text[]; resource text:=p->>'resourceId'; kind text:=p->>'taskType';
 instruction text:=nullif(btrim(p->>'title'),''); start_day date:=(p->>'taskDate')::date; due_day date:=(p->>'dueDate')::date;
 questions integer:=(p->>'targetQuestions')::integer; minutes integer:=(p->>'targetMinutes')::integer;
 lo integer:=(p->>'startPage')::integer; hi integer:=(p->>'endPage')::integer;
 key text:=(p->>'requestId')::uuid::text; req_key text; prior public.homework_write_requests;
 batch uuid; roster jsonb; assignment jsonb; rows jsonb; output jsonb; legacy jsonb; student text; task public.tasks;
 selection_mode text:=coalesce(p->>'selectionMode','ALL');
 selected jsonb:=p->'testSelections'; book_lo integer; book_hi integer; teacher_branch text;
BEGIN
 IF key IS NULL OR l IS NULL OR kind IS NULL OR start_day IS NULL OR due_day IS NULL OR start_day>due_day
   OR length(coalesce(instruction,''))>500 OR jsonb_typeof(p->'studentIds') IS DISTINCT FROM 'array'
   OR jsonb_typeof(selected) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Geçersiz ödev' USING ERRCODE='22023'; END IF;
 SELECT array_agg(student_id ORDER BY student_id) INTO ids FROM education_private.portal_assignment_recipients(o,a,l,target);
 SELECT array_agg(v ORDER BY v) INTO expected FROM jsonb_array_elements_text(p->'studentIds') v;
 IF selection_mode NOT IN ('ALL','SELECTED') OR (selection_mode='SELECTED' AND v_class IS NULL)
   OR expected IS NULL OR cardinality(expected) NOT BETWEEN 1 AND 100
   OR cardinality(expected)<>(SELECT count(DISTINCT v) FROM unnest(expected) v)
   OR ids IS NULL OR cardinality(ids) NOT BETWEEN 1 AND 100
   OR (selection_mode='ALL' AND ids IS DISTINCT FROM expected)
   OR (selection_mode='SELECTED' AND NOT (expected<@ids)) THEN
   RAISE EXCEPTION 'Öğrenci kapsamı değişti' USING ERRCODE='42501';
 END IF;
 -- Verify whole roster, not merely the subset returned by a broken assignment.
 IF v_class IS NOT NULL AND EXISTS (SELECT 1 FROM public.students s JOIN public.users u
   ON u.id=s.user_id AND u.organization_id=o AND u.role='STUDENT' AND u.is_active
   WHERE s.organization_id=o AND s.class_id=v_class AND s.is_active AND (s.education_level<>l OR NOT s.id=ANY(ids))) THEN
   RAISE EXCEPTION 'Sınıf kapsamı değişti' USING ERRCODE='42501';
 END IF;
 -- Explicit selected mode may only narrow a verified class roster; absent mode retains full-class behavior.
 IF selection_mode='SELECTED' THEN ids:=expected; END IF;
 IF resource IS NOT NULL THEN
   SELECT b.start_page,b.end_page INTO book_lo,book_hi FROM education_private.portal_assignment_books(o,a,l,target) b WHERE b.id=resource;
   IF NOT FOUND THEN RAISE EXCEPTION 'Kaynak yetkisi yok' USING ERRCODE='42501'; END IF;
 END IF;
 IF NOT coalesce(CASE kind
   WHEN 'FREE_TASK' THEN v_class IS NOT NULL AND resource IS NULL AND instruction IS NOT NULL AND questions IS NULL AND minutes IS NULL AND lo IS NULL AND hi IS NULL AND jsonb_array_length(selected)=0
   WHEN 'QUESTION_TARGET' THEN v_class IS NOT NULL AND resource IS NULL AND questions BETWEEN 1 AND 10000 AND minutes IS NULL AND lo IS NULL AND hi IS NULL AND jsonb_array_length(selected)=0
   WHEN 'DURATION_TARGET' THEN v_class IS NOT NULL AND resource IS NULL AND minutes BETWEEN 1 AND 1440 AND questions IS NULL AND lo IS NULL AND hi IS NULL AND jsonb_array_length(selected)=0
   WHEN 'PAGE_TARGET' THEN resource IS NOT NULL AND lo>=book_lo AND hi<=book_hi AND lo>0 AND hi>=lo AND questions IS NULL AND minutes IS NULL AND jsonb_array_length(selected)=0
   WHEN 'TEST_TARGET' THEN resource IS NOT NULL AND lo IS NULL AND hi IS NULL AND questions IS NULL AND minutes IS NULL AND jsonb_array_length(selected) BETWEEN 1 AND 100
   ELSE false END,false) THEN RAISE EXCEPTION 'Geçersiz ödev hedefi' USING ERRCODE='22023'; END IF;
 -- Scoped create only: receipts are never replayed across school/actor or changed payload.
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||a||':portal-assignment:'||key,0));
 SELECT * INTO prior FROM public.homework_write_requests w WHERE w.organization_id=o AND w.actor_id=a AND w.operation='portal-assignment' AND w.request_key=key;
 IF FOUND THEN
   IF prior.education_level<>l OR prior.request_body IS DISTINCT FROM p THEN RAISE EXCEPTION 'İstek değişti' USING ERRCODE='PT409'; END IF;
   RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF v_class IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||v_class,1)); END IF;
 -- Acquire the same page-overlap locks as existing assignment creation.
 IF kind='PAGE_TARGET' THEN
   FOREACH student IN ARRAY ids LOOP
     PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(o,student,resource)::text,2));
   END LOOP;
 END IF;
 IF kind='TEST_TARGET' THEN
   -- Existing scoped assessment RPC applies catalog revision/closed-topic and test uniqueness rules.
   SELECT branch_subject_id INTO teacher_branch FROM public.teachers WHERE organization_id=o AND education_level=l AND id=profile AND user_id=a AND is_active;
   IF teacher_branch IS DISTINCT FROM subject THEN RAISE EXCEPTION 'Test ödevi için branş eşleşmesi gerekli' USING ERRCODE='42501'; END IF;
   IF EXISTS (SELECT 1 FROM jsonb_array_elements(selected) v WHERE NOT EXISTS (
     SELECT 1 FROM public.resource_tests r JOIN public.resource_topics q ON q.id=r.resource_topic_id AND q.organization_id=o AND q.education_level=l AND q.resource_id=resource
     WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=resource AND r.id::text=v->>'resourceTestId' AND r.state='PUBLISHED'
       AND r.revision::text=v->>'expectedRevision')) THEN RAISE EXCEPTION 'Test kataloğu değişti' USING ERRCODE='PT409'; END IF;
   legacy:=education_private.assessment_rpc(o,a,l,'test_homework_create',jsonb_build_object('key','portal-'||key,'input',
      jsonb_build_object('classId',v_class,'studentIds',ids,'resourceId',resource,'teacherId',profile,'taskDate',start_day,
        'dueDate',due_day,'description',instruction,'testSelections',selected,'assignmentKind',
        CASE WHEN v_class IS NULL AND EXISTS(SELECT 1 FROM public.students s WHERE s.organization_id=o AND s.education_level=l AND s.id=ids[1] AND s.class_id IS NOT NULL)
          THEN 'MAKEUP' ELSE 'INDIVIDUAL' END)));
   rows:=legacy->'tasks';
   IF legacy->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'İstek çakışması' USING ERRCODE='PT409'; END IF;
 ELSE
   IF EXISTS (SELECT 1 FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.student_id=ANY(ids) AND NOT t.is_deleted
     AND ((kind='PAGE_TARGET' AND t.resource_id=resource AND t.start_page<=hi AND t.end_page>=lo)
       OR (resource IS NULL AND t.resource_id IS NULL AND t.subject_id=subject AND t.task_date=start_day AND t.task_type=kind
        AND coalesce(t.target_question_count,0)=coalesce(questions,0) AND coalesce(t.target_duration_minutes,0)=coalesce(minutes,0)
        AND coalesce(t.title,'')=coalesce(instruction,'')))) THEN RAISE EXCEPTION 'Çakışan ödev' USING ERRCODE='PT409'; END IF;
   IF v_class IS NOT NULL THEN
     req_key:='portal-'||md5(a||':'||key);
     batch:=gen_random_uuid();
     assignment:=jsonb_build_array(jsonb_build_object('subjectId',subject,'resourceId',resource,'resourceTopicId',NULL,'taskDate',start_day,'dueDate',due_day,
        'taskType',kind,'targetQuestionCount',questions,'targetDurationMinutes',minutes,'startPage',lo,'endPage',hi,'description',instruction));
     SELECT jsonb_agg(jsonb_build_object('studentId',s.id,'membershipId',m.id,'joinedAt',m.joined_at,'membershipVerificationStatus',coalesce(m.verification_status,'NEEDS_REVIEW')) ORDER BY s.id)
       INTO roster FROM public.students s LEFT JOIN public.student_class_memberships m ON m.organization_id=o AND m.class_id=v_class AND m.student_id=s.id AND m.left_at IS NULL
       WHERE s.organization_id=o AND s.education_level=l AND s.id=ANY(ids);
     INSERT INTO public.class_task_assignment_requests(organization_id,education_level,idempotency_key,request_hash,response)
       VALUES(o,l,req_key,md5(p::text),'{}');
     INSERT INTO public.class_task_assignment_batches(id,organization_id,education_level,idempotency_key,request_hash,class_id,teacher_id,subject_id,assigned_at,roster_snapshot,assignment_snapshot)
       VALUES(batch,o,l,req_key,md5(p::text),v_class,profile,subject,clock_timestamp(),roster,assignment);
   END IF;
   rows:='[]'::jsonb;
   FOREACH student IN ARRAY ids LOOP
     INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,resource_id,title,task_date,due_date,task_type,
       target_question_count,target_duration_minutes,start_page,end_page,status,assignment_kind,class_assignment_batch_id,is_completed,verification_status,is_deleted)
     VALUES('task-'||gen_random_uuid()::text,o,l,student,profile,subject,resource,instruction,start_day,due_day,kind,questions,minutes,lo,hi,'PLANNED',
       CASE WHEN batch IS NOT NULL THEN 'CLASS' ELSE 'INDIVIDUAL' END,batch,false,'PENDING',false) RETURNING * INTO task;
     rows:=rows||to_jsonb(task);
   END LOOP;
   IF v_class IS NOT NULL THEN
     UPDATE public.class_task_assignment_requests SET response=jsonb_build_object('tasks',rows,'studentCount',cardinality(ids),'createdCount',cardinality(ids),
       'replayed',false,'classId',v_class,'classAssignmentBatchId',batch,'rosterSnapshot',roster,'assignmentSnapshot',assignment)
       WHERE organization_id=o AND education_level=l AND idempotency_key=req_key;
   END IF;
 END IF;
 -- Never return an unscoped legacy result; verify actual identities and level before committing.
 IF jsonb_array_length(rows) IS DISTINCT FROM cardinality(ids)
   OR (SELECT array_agg(v->>'student_id' ORDER BY v->>'student_id') FROM jsonb_array_elements(rows) v) IS DISTINCT FROM ids
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(rows) v WHERE v->>'organization_id' IS DISTINCT FROM o
      OR v->>'education_level' IS DISTINCT FROM l::text OR v->>'teacher_id' IS DISTINCT FROM profile
      OR v->>'subject_id' IS DISTINCT FROM subject OR v->>'resource_id' IS DISTINCT FROM resource) THEN
   RAISE EXCEPTION 'Ödev kapsamı doğrulanamadı' USING ERRCODE='42501';
 END IF;
 INSERT INTO public.notifications(id,organization_id,user_id,type,title,message)
 SELECT 'notification-'||gen_random_uuid()::text,o,s.user_id,'NEW_TASK','Yeni ödev','Yeni bir ödevin var.'
 FROM public.students s WHERE s.organization_id=o AND s.education_level=l AND s.id=ANY(ids);
 output:=jsonb_build_object('educationLevel',l,'requestId',key,'studentCount',cardinality(ids),'createdCount',cardinality(ids),'replayed',false);
 INSERT INTO public.homework_write_requests(organization_id,education_level,actor_id,operation,request_key,request_body,result)
 VALUES(o,l,a,'portal-assignment',key,p,output);
 RETURN output;
END;
$$;

