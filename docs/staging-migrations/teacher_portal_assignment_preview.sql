-- Staging-only scoped class and resource homework. Keep legacy API paths closed.
CREATE OR REPLACE FUNCTION education_private.portal_assignment_recipients(o text,a text,l public.education_level,p jsonb)
RETURNS TABLE(student_id text,student_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT x.student_id,x.student_name
 FROM education_private.portal_homework_targets(o,a,l) x
 JOIN public.students s ON s.id=x.student_id AND s.organization_id=o AND s.education_level=l
 WHERE x.teacher_id=p->>'teacherId' AND x.subject_id=p->>'subjectId'
 AND ((p->>'recipientType'='STUDENT' AND x.student_id=p->>'recipientId')
   OR (p->>'recipientType'='CLASS' AND s.class_id=p->>'recipientId'))
$$;

CREATE OR REPLACE FUNCTION education_private.portal_assignment_books(o text,a text,l public.education_level,p jsonb)
RETURNS TABLE(id text,name text,start_page integer,end_page integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 WITH recipients AS MATERIALIZED (
   SELECT s.id,s.class_id FROM education_private.portal_assignment_recipients(o,a,l,p) x
   JOIN public.students s ON s.id=x.student_id AND s.organization_id=o AND s.education_level=l
 ), grants AS (
   SELECT b.id,b.name, greatest(coalesce(b.start_page,1),coalesce(sa.assigned_start_page,1)) AS lo,
     least(coalesce(b.end_page,b.total_pages),coalesce(sa.assigned_end_page,b.end_page,b.total_pages)) AS hi,
     r.id AS student_id
   FROM public.resources b CROSS JOIN recipients r
   LEFT JOIN public.class_resource_assignments ca ON ca.organization_id=o AND ca.education_level=l AND ca.class_id=r.class_id
     AND ca.resource_id=b.id AND ca.is_active
   LEFT JOIN public.student_resource_assignments sa ON ca.id IS NULL AND sa.organization_id=o AND sa.education_level=l
     AND sa.student_id=r.id AND sa.resource_id=b.id AND sa.is_active AND sa.status='ACTIVE'
   WHERE b.organization_id=o AND b.education_level=l AND b.subject_id=p->>'subjectId' AND NOT b.is_archived AND NOT b.is_deleted
     AND (ca.id IS NOT NULL OR sa.id IS NOT NULL)
     AND (p->>'recipientType'='STUDENT' OR ca.id IS NOT NULL OR EXISTS (
       SELECT 1 FROM public.teacher_resource_assignments ta WHERE ta.organization_id=o AND ta.education_level=l
         AND ta.teacher_id=p->>'teacherId' AND ta.resource_id=b.id AND ta.is_active))
 )
 SELECT g.id,g.name,max(g.lo),min(g.hi) FROM grants g GROUP BY g.id,g.name
 HAVING count(DISTINCT g.student_id)=(SELECT count(*) FROM recipients) AND count(*)>0
$$;

CREATE OR REPLACE FUNCTION education_private.teacher_assignment_options(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE result jsonb; recipients jsonb; book text:=p->>'resourceId'; target jsonb:=p->'target';
BEGIN
 IF l IS NULL OR NOT (l=ANY(education_private.teacher_assignment_levels(o,a))) THEN RAISE EXCEPTION 'Kademe yetkisi yok' USING ERRCODE='42501'; END IF;
 IF target IS NULL OR target='null'::jsonb THEN
   WITH t AS MATERIALIZED (SELECT * FROM education_private.portal_homework_targets(o,a,l)), options AS (
     SELECT DISTINCT 'CLASS' AS kind,c.id,c.name,t.teacher_id,t.subject_id,t.subject_name
     FROM t JOIN public.students s ON s.id=t.student_id AND s.organization_id=o AND s.education_level=l
     JOIN public.classes c ON c.id=s.class_id AND c.organization_id=o AND c.education_level=l AND c.is_active
     UNION ALL SELECT 'STUDENT',student_id,student_name,teacher_id,subject_id,subject_name FROM t
   )
   SELECT jsonb_build_object('educationLevel',l,'targets',coalesce(jsonb_agg(jsonb_build_object(
      'recipientType',kind,'recipientId',id,'name',name,'teacherId',teacher_id,'subjectId',subject_id,'subjectName',subject_name)
      ORDER BY kind,name,subject_name,id,teacher_id),'[]'::jsonb))
   INTO result FROM (SELECT * FROM options ORDER BY kind,name,subject_name,id,teacher_id LIMIT 1500) q;
   RETURN result;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',student_id,'name',student_name) ORDER BY student_id),'[]'::jsonb)
 INTO recipients FROM education_private.portal_assignment_recipients(o,a,l,target);
 IF jsonb_array_length(recipients) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Geçerli öğrenci veya sınıf gerekli (en çok 100)' USING ERRCODE='42501'; END IF;
 IF book IS NOT NULL AND NOT EXISTS (SELECT 1 FROM education_private.portal_assignment_books(o,a,l,target) b WHERE b.id=book) THEN
   RAISE EXCEPTION 'Kaynak yetkisi yok' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('educationLevel',l,'recipients',recipients,
   'books',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'startPage',b.start_page,'endPage',b.end_page) ORDER BY b.name,b.id)
     FROM (SELECT * FROM education_private.portal_assignment_books(o,a,l,target) ORDER BY name,id LIMIT 500) b),'[]'::jsonb),
   'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'topicName',r.topic_name,'number',r.test_number,'questions',r.question_count,'revision',r.revision)
      ORDER BY r.sort_order,r.test_number,r.id) FROM (
       SELECT rt.*,q.name topic_name,q.sort_order FROM public.resource_tests rt
       JOIN public.resource_topics q ON q.organization_id=o AND q.education_level=l AND q.id=rt.resource_topic_id AND q.resource_id=book
       LEFT JOIN public.resource_units u ON u.id=q.resource_unit_id AND u.organization_id=o AND u.education_level=l
       WHERE rt.organization_id=o AND rt.education_level=l AND rt.resource_id=book AND rt.state='PUBLISHED'
       AND (q.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL))
       ORDER BY q.sort_order,rt.test_number,rt.id LIMIT 2000
     ) r),'[]'::jsonb));
END;
$$;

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
 selected jsonb:=p->'testSelections'; book_lo integer; book_hi integer; teacher_branch text;
BEGIN
 IF key IS NULL OR l IS NULL OR kind IS NULL OR start_day IS NULL OR due_day IS NULL OR start_day>due_day
   OR length(coalesce(instruction,''))>500 OR jsonb_typeof(p->'studentIds') IS DISTINCT FROM 'array'
   OR jsonb_typeof(selected) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Geçersiz ödev' USING ERRCODE='22023'; END IF;
 SELECT array_agg(student_id ORDER BY student_id) INTO ids FROM education_private.portal_assignment_recipients(o,a,l,target);
 SELECT array_agg(v ORDER BY v) INTO expected FROM jsonb_array_elements_text(p->'studentIds') v;
 IF ids IS NULL OR cardinality(ids) NOT BETWEEN 1 AND 100 OR ids IS DISTINCT FROM expected THEN
   RAISE EXCEPTION 'Öğrenci kapsamı değişti' USING ERRCODE='42501';
 END IF;
 -- Verify whole roster, not merely the subset returned by a broken assignment.
 IF v_class IS NOT NULL AND EXISTS (SELECT 1 FROM public.students s JOIN public.users u
   ON u.id=s.user_id AND u.organization_id=o AND u.role='STUDENT' AND u.is_active
   WHERE s.organization_id=o AND s.class_id=v_class AND s.is_active AND (s.education_level<>l OR NOT s.id=ANY(ids))) THEN
   RAISE EXCEPTION 'Sınıf kapsamı değişti' USING ERRCODE='42501';
 END IF;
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

CREATE OR REPLACE FUNCTION public.education_teacher_assignment_options(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_assignment_options(o,a,l,p) $$;
CREATE OR REPLACE FUNCTION public.education_teacher_assignment_create(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_assignment_create(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.portal_assignment_recipients(text,text,public.education_level,jsonb),education_private.portal_assignment_books(text,text,public.education_level,jsonb),
 education_private.teacher_assignment_options(text,text,public.education_level,jsonb),education_private.teacher_assignment_create(text,text,public.education_level,jsonb),
 public.education_teacher_assignment_options(text,text,public.education_level,jsonb),public.education_teacher_assignment_create(text,text,public.education_level,jsonb)
 FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_assignment_options(text,text,public.education_level,jsonb),education_private.teacher_assignment_create(text,text,public.education_level,jsonb),
 public.education_teacher_assignment_options(text,text,public.education_level,jsonb),public.education_teacher_assignment_create(text,text,public.education_level,jsonb) TO service_role;
