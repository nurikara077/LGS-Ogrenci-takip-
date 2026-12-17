-- Staging only. New packages reuse ordinary scoped tasks and student submissions.
CREATE TABLE IF NOT EXISTS education_private.homework_packages(
 organization_id text NOT NULL REFERENCES public.organizations(id),
 education_level public.education_level NOT NULL, id uuid NOT NULL,
 actor_id text NOT NULL REFERENCES public.users(id), title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120),
 task_date date NOT NULL,due_date date NOT NULL CHECK(due_date>=task_date),
 part_count integer NOT NULL CHECK(part_count BETWEEN 1 AND 10),created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,education_level,id)
);
CREATE TABLE IF NOT EXISTS education_private.homework_package_items(
 organization_id text NOT NULL,education_level public.education_level NOT NULL, package_id uuid NOT NULL,
 student_id text NOT NULL, task_id text NOT NULL, position integer NOT NULL CHECK(position BETWEEN 1 AND 10),
 label text NOT NULL CHECK(length(btrim(label)) BETWEEN 1 AND 350),
 PRIMARY KEY(organization_id,education_level,package_id,student_id,position),
 UNIQUE(organization_id,education_level,task_id),
 FOREIGN KEY(organization_id,education_level,package_id) REFERENCES education_private.homework_packages(organization_id,education_level,id),
 FOREIGN KEY(organization_id,education_level,student_id) REFERENCES public.students(organization_id,education_level,id),
 FOREIGN KEY(organization_id,education_level,task_id) REFERENCES public.tasks(organization_id,education_level,id),
 FOREIGN KEY(organization_id,task_id,student_id) REFERENCES public.tasks(organization_id,id,student_id)
);
CREATE INDEX IF NOT EXISTS homework_package_student_idx ON education_private.homework_package_items(organization_id,education_level,student_id,package_id);
ALTER TABLE education_private.homework_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE education_private.homework_package_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON education_private.homework_packages,education_private.homework_package_items FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;

CREATE OR REPLACE FUNCTION education_private.teacher_assignment_create(o text, a text, l public.education_level, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 topic_value text:=p->>'resourceTopicId'; selected jsonb:=p->'testSelections'; book_lo integer; book_hi integer; teacher_branch text;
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
   -- Serialize new staged homework with catalogue correction/archive.
   PERFORM 1 FROM public.resources r WHERE r.organization_id=o AND r.education_level=l AND r.id=resource AND NOT r.is_archived AND NOT r.is_deleted FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Resource unavailable' USING ERRCODE='42501'; END IF;
   SELECT b.start_page,b.end_page INTO book_lo,book_hi FROM education_private.portal_assignment_books(o,a,l,target) b WHERE b.id=resource;
   IF NOT FOUND THEN RAISE EXCEPTION 'Kaynak yetkisi yok' USING ERRCODE='42501'; END IF;
 END IF;
 IF topic_value IS NOT NULL AND (kind IS DISTINCT FROM 'PAGE_TARGET' OR NOT EXISTS(
   SELECT 1 FROM public.resource_topics q LEFT JOIN public.resource_units u ON u.organization_id=o AND u.education_level=l AND u.resource_id=resource AND u.id=q.resource_unit_id
   WHERE q.organization_id=o AND q.education_level=l AND q.resource_id=resource AND q.id=topic_value AND lo=q.start_page AND hi=q.end_page
     AND (q.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL)))) THEN RAISE EXCEPTION 'Topic changed or outside resource' USING ERRCODE='PT409'; END IF;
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
     assignment:=jsonb_build_array(jsonb_build_object('subjectId',subject,'resourceId',resource,'resourceTopicId',topic_value,'taskDate',start_day,'dueDate',due_day,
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
     INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,resource_id,resource_topic_id,title,task_date,due_date,task_type,
       target_question_count,target_duration_minutes,start_page,end_page,status,assignment_kind,class_assignment_batch_id,is_completed,verification_status,is_deleted)
     VALUES('task-'||gen_random_uuid()::text,o,l,student,profile,subject,resource,topic_value,instruction,start_day,due_day,kind,questions,minutes,lo,hi,'PLANNED',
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
 INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
 SELECT 'notification-'||gen_random_uuid()::text,o,s.user_id,l,s.id,r->>'id','NEW_TASK','Yeni ödev','Yeni bir ödevin var.'
 FROM jsonb_array_elements(rows) r JOIN public.students s ON s.organization_id=o AND s.education_level=l AND s.id=r->>'student_id';
 output:=jsonb_build_object('educationLevel',l,'requestId',key,'studentCount',cardinality(ids),'createdCount',cardinality(ids),'replayed',false,'taskRefs',(SELECT jsonb_agg(jsonb_build_object('taskId',v->>'id','studentId',v->>'student_id') ORDER BY v->>'student_id') FROM jsonb_array_elements(rows) v));
 INSERT INTO public.homework_write_requests(organization_id,education_level,actor_id,operation,request_key,request_body,result)
 VALUES(o,l,a,'portal-assignment',key,p,output);
 RETURN output;
END;
$function$;

CREATE OR REPLACE FUNCTION education_private.portal_homework_manage_group(o text, a text, l public.education_level, p_task text)
 RETURNS SETOF public.tasks
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE seed public.tasks; stored jsonb; batch public.class_task_assignment_batches; ids text[]; stored_ids text[];
BEGIN
 SELECT t.* INTO seed FROM public.tasks t JOIN education_private.portal_visible_homework(o,a,l) v ON v.task_id=t.id
   WHERE t.organization_id=o AND t.education_level=l AND t.id=p_task;
 IF NOT FOUND THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.task_id=p_task) THEN RETURN; END IF;
 IF seed.class_assignment_batch_id IS NULL THEN
   IF seed.assignment_kind IS DISTINCT FROM 'CLASS' THEN RETURN NEXT seed; END IF;
   RETURN;
 END IF;
 SELECT * INTO batch FROM public.class_task_assignment_batches b WHERE b.organization_id=o AND b.education_level=l
   AND b.id=seed.class_assignment_batch_id AND b.teacher_id=seed.teacher_id AND b.subject_id=seed.subject_id;
 IF NOT FOUND THEN RETURN; END IF;
 SELECT w.response->'tasks' INTO stored FROM public.class_task_assignment_requests w
   WHERE w.organization_id=o AND w.education_level=l AND w.idempotency_key=batch.idempotency_key;
 IF jsonb_typeof(stored) IS DISTINCT FROM 'array' THEN RETURN; END IF;
 SELECT array_agg(v->>'id' ORDER BY v->>'id') INTO stored_ids FROM jsonb_array_elements(stored) v;
 SELECT array_agg(t.id ORDER BY t.id) INTO ids FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.class_assignment_batch_id=batch.id AND NOT t.is_deleted;
 IF ids IS NULL OR cardinality(ids) NOT BETWEEN 1 AND 200 OR ids IS DISTINCT FROM stored_ids OR NOT p_task=ANY(ids) THEN RETURN; END IF;
 IF EXISTS (SELECT 1 FROM public.tasks t LEFT JOIN public.students s ON s.id=t.student_id AND s.organization_id=o AND s.education_level=l AND s.is_active
   WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids)
   AND (t.teacher_id<>batch.teacher_id OR t.subject_id<>batch.subject_id OR t.assignment_kind IS DISTINCT FROM 'CLASS'
     OR s.class_id IS DISTINCT FROM batch.class_id
     OR NOT EXISTS (SELECT 1 FROM education_private.portal_visible_homework(o,a,l) v WHERE v.task_id=t.id))) THEN RETURN; END IF;
 RETURN QUERY SELECT t.* FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids) ORDER BY t.id;
END
$function$;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_management(o text, a text, l public.education_level, p_task text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE seed public.tasks; token text; n integer; can_delete boolean; can_edit boolean; reason text; class_name text; test_rows jsonb;
  study_count integer; study_questions bigint; study_minutes bigint;
BEGIN
 SELECT t.* INTO seed FROM public.tasks t JOIN education_private.portal_visible_homework(o,a,l) v ON v.task_id=t.id
   WHERE t.organization_id=o AND t.education_level=l AND t.id=p_task;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task outside active scope' USING ERRCODE='42501'; END IF;
 SELECT count(*)::int,md5(jsonb_agg(to_jsonb(t) ORDER BY t.id)::text),
   coalesce(bool_and(t.status='PLANNED' AND NOT t.is_completed AND t.student_completed_at IS NULL
     AND t.verification_status='PENDING' AND t.weekly_plan_id IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.study_records s WHERE s.organization_id=o AND s.education_level=l AND s.task_id=t.id AND NOT s.is_deleted)
     AND NOT EXISTS (SELECT 1 FROM public.student_test_progress p WHERE p.organization_id=o AND p.education_level=l AND p.task_id=t.id)
     AND NOT EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.task_id=t.id)),false),
   coalesce(bool_and(t.task_type=seed.task_type AND t.resource_id IS NOT DISTINCT FROM seed.resource_id
     AND t.resource_topic_id IS NOT DISTINCT FROM seed.resource_topic_id AND t.title IS NOT DISTINCT FROM seed.title
     AND t.task_date=seed.task_date AND t.due_date IS NOT DISTINCT FROM seed.due_date
     AND t.target_question_count IS NOT DISTINCT FROM seed.target_question_count AND t.target_duration_minutes IS NOT DISTINCT FROM seed.target_duration_minutes
     AND t.start_page IS NOT DISTINCT FROM seed.start_page AND t.end_page IS NOT DISTINCT FROM seed.end_page),false)
 INTO n,token,can_delete,can_edit FROM education_private.portal_homework_manage_group(o,a,l,p_task) t;
 can_edit:=can_edit AND can_delete AND seed.task_type IN ('FREE_TASK','QUESTION_TARGET','DURATION_TARGET','PAGE_TARGET','TEST_TARGET');
 IF seed.task_type='TEST_TARGET' THEN
   -- Existing scoped test RPC handles mutation and rejects legacy/self-reported conversion evidence.
   IF NOT public.test_homework_teacher_scope(o,a,seed.teacher_id,seed.student_id,seed.subject_id)
     OR EXISTS (SELECT 1 FROM education_private.portal_homework_manage_group(o,a,l,p_task) t
       WHERE t.task_type<>'TEST_TARGET' OR t.verification_note='SELF_REPORTED_TEST_HOMEWORK'
        OR NOT public.test_homework_teacher_scope(o,a,t.teacher_id,t.student_id,t.subject_id)) THEN can_edit:=false;can_delete:=false; END IF;
 ELSIF EXISTS (SELECT 1 FROM education_private.portal_homework_manage_group(o,a,l,p_task) t WHERE t.task_type='TEST_TARGET') THEN
   can_edit:=false;can_delete:=false;
 END IF;
 reason:=CASE WHEN EXISTS(SELECT 1 FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.task_id=p_task) THEN 'Bu ödev paketinin bileşeni tek başına düzenlenemez veya silinemez.' WHEN n=0 THEN 'Sınıf ödevinin tüm kayıtları doğrulanamadı.'
   WHEN NOT can_delete THEN 'Ödev başlamış, tamamlanmış, onaylanmış veya çalışma kaydı içeriyor. Düzenleme ve silme kilitli.'
   WHEN NOT can_edit THEN 'Bu ödev türü veya çok parçalı sınıf ödevi düzenlenemiyor.' END;
 IF seed.class_assignment_batch_id IS NOT NULL THEN
   SELECT c.name INTO class_name FROM public.class_task_assignment_batches b JOIN public.classes c ON c.id=b.class_id AND c.organization_id=o AND c.education_level=l
     WHERE b.id=seed.class_assignment_batch_id AND b.organization_id=o AND b.education_level=l;
 END IF;
 SELECT count(*)::int,coalesce(sum(s.actual_question_count),0),coalesce(sum(s.duration_minutes),0)
 INTO study_count,study_questions,study_minutes FROM public.study_records s WHERE s.organization_id=o AND s.education_level=l AND s.task_id=p_task AND s.student_id=seed.student_id AND NOT s.is_deleted;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'topicName',coalesce(x.snapshot->>'topicName','Test'),
   'testNumber',(x.snapshot->>'testNumber')::int,'questionCount',x.question_count,'completed',p.study_record_id IS NOT NULL AND s.id IS NOT NULL,
   'correct',CASE WHEN s.id IS NOT NULL THEN p.correct_count END,'incorrect',CASE WHEN s.id IS NOT NULL THEN p.incorrect_count END,
   'blank',CASE WHEN s.id IS NOT NULL THEN p.blank_count END) ORDER BY x.sort_order,x.id),'[]'::jsonb)
 INTO test_rows FROM public.task_tests x LEFT JOIN public.student_test_progress p ON p.organization_id=o AND p.education_level=l AND p.task_test_id=x.id AND p.student_id=seed.student_id AND p.task_id=p_task AND p.withdrawn_at IS NULL
 LEFT JOIN public.study_records s ON s.organization_id=o AND s.education_level=l AND s.id=p.study_record_id AND s.task_id=p_task AND s.student_id=seed.student_id AND NOT s.is_deleted
 WHERE x.organization_id=o AND x.education_level=l AND x.task_id=p_task AND x.student_id=seed.student_id AND x.inactive_at IS NULL;
 RETURN jsonb_build_object('educationLevel',l,'id',p_task,'token',token,'groupCount',n,'isClass',seed.class_assignment_batch_id IS NOT NULL,
   'className',class_name,'canEdit',can_edit,'canDelete',can_delete,'lockReason',reason,'title',seed.title,'taskType',seed.task_type,
   'taskDate',seed.task_date,'dueDate',coalesce(seed.due_date,seed.task_date),'targetQuestions',seed.target_question_count,'targetMinutes',seed.target_duration_minutes,
   'startPage',seed.start_page,'endPage',seed.end_page,'studyCount',study_count,'studyQuestions',study_questions,'studyMinutes',study_minutes,'tests',test_rows);
END
$function$;

CREATE OR REPLACE FUNCTION education_private.package_assignment_topics(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE result jsonb:=education_private.teacher_assignment_options(o,a,l,p); book text:=p->>'resourceId';
BEGIN
 IF book IS NULL THEN RETURN result; END IF;
 RETURN result||jsonb_build_object('topics',coalesce((
  SELECT jsonb_agg(jsonb_build_object('id',q.id,'name',q.name,'startPage',q.start_page,'endPage',q.end_page) ORDER BY q.sort_order,q.id)
  FROM (SELECT t.* FROM public.resource_topics t
   JOIN education_private.portal_assignment_books(o,a,l,p->'target') b ON b.id=t.resource_id
   LEFT JOIN public.resource_units u ON u.organization_id=o AND u.education_level=l AND u.resource_id=book AND u.id=t.resource_unit_id
   WHERE t.organization_id=o AND t.education_level=l AND t.resource_id=book AND t.start_page>=greatest(1,b.start_page)
    AND t.end_page<=b.end_page AND t.end_page>=t.start_page
    AND (t.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL))
   ORDER BY t.sort_order,t.id LIMIT 1000) q),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.education_teacher_assignment_options(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.package_assignment_topics(o,a,l,p) $$;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_package_create(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE k uuid:=(p->>'requestId')::uuid; target jsonb:=p->'target'; title_value text:=nullif(btrim(p->>'title'),'');
 start_day date:=(p->>'taskDate')::date; due_day date:=(p->>'dueDate')::date; cnt integer; ids text[]; allowed text[]; part jsonb;
 pos integer:=0; kind text; child_kind text; rid text; topic text; lo integer; hi integer; amount integer; minutes integer; label_value text; book_name text;
 child jsonb; refs jsonb; rowref jsonb; childresult jsonb; childkey uuid; student text; result jsonb; prior public.homework_write_requests; mode text:=coalesce(p->>'selectionMode','ALL');
BEGIN
 IF l IS NULL OR NOT(l=ANY(education_private.teacher_assignment_levels(o,a))) THEN RAISE EXCEPTION 'Education access required' USING ERRCODE='42501'; END IF;
 IF k IS NULL OR title_value IS NULL OR length(title_value)>120 OR start_day IS NULL OR due_day IS NULL OR due_day<start_day
  OR jsonb_typeof(p->'parts') IS DISTINCT FROM 'array' OR jsonb_typeof(p->'studentIds') IS DISTINCT FROM 'array'
  OR mode NOT IN ('ALL','SELECTED') OR target->>'recipientType' IS NULL OR target->>'recipientType' NOT IN ('CLASS','STUDENT')
  OR (mode='SELECTED' AND target->>'recipientType'<>'CLASS') THEN RAISE EXCEPTION 'Invalid package' USING ERRCODE='22023'; END IF;
 cnt:=jsonb_array_length(p->'parts');
 SELECT array_agg(x ORDER BY x) INTO ids FROM jsonb_array_elements_text(p->'studentIds') x;
 SELECT array_agg(student_id ORDER BY student_id) INTO allowed FROM education_private.portal_assignment_recipients(o,a,l,target);
 IF cnt NOT BETWEEN 1 AND 10 OR ids IS NULL OR cardinality(ids) NOT BETWEEN 1 AND 100 OR cnt*cardinality(ids)>500
  OR cardinality(ids)<>(SELECT count(DISTINCT x) FROM unnest(ids) x) OR (SELECT count(DISTINCT value) FROM jsonb_array_elements(p->'parts'))<>cnt
  THEN RAISE EXCEPTION 'Invalid package size or duplicate' USING ERRCODE='22023'; END IF;
 IF allowed IS NULL OR NOT(ids<@allowed) OR (mode='ALL' AND ids IS DISTINCT FROM allowed)
  OR (target->>'recipientType'='STUDENT' AND (cardinality(ids)<>1 OR ids[1] IS DISTINCT FROM target->>'recipientId'))
  THEN RAISE EXCEPTION 'Recipient scope changed' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||a||':school-package:'||k::text,0));
 SELECT * INTO prior FROM public.homework_write_requests w WHERE w.organization_id=o AND w.actor_id=a AND w.operation='school-package' AND w.request_key=k::text;
 IF FOUND THEN
  IF prior.education_level<>l OR prior.request_body IS DISTINCT FROM p THEN RAISE EXCEPTION 'Request changed' USING ERRCODE='PT409'; END IF;
  IF EXISTS(SELECT 1 FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.package_id=k AND NOT EXISTS(SELECT 1 FROM education_private.portal_visible_homework(o,a,l) v WHERE v.task_id=i.task_id)) THEN RAISE EXCEPTION 'Package scope changed' USING ERRCODE='42501'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 -- Acquire resource locks in stable order before any child creates; preserve catalogue revision/archival checks.
 PERFORM r.id FROM public.resources r WHERE r.organization_id=o AND r.education_level=l AND r.id IN(SELECT v->>'resourceId' FROM jsonb_array_elements(p->'parts') v) ORDER BY r.id FOR SHARE;
 INSERT INTO education_private.homework_packages(organization_id,education_level,id,actor_id,title,task_date,due_date,part_count) VALUES(o,l,k,a,title_value,start_day,due_day,cnt);
 FOR part IN SELECT value FROM jsonb_array_elements(p->'parts') LOOP
  pos:=pos+1;kind:=part->>'kind';rid:=NULL;topic:=NULL;lo:=NULL;hi:=NULL;amount:=NULL;minutes:=NULL;label_value:=NULL;book_name:=NULL;childkey:=gen_random_uuid();
  IF kind IN ('PAGE','TOPIC','TEST') THEN
   rid:=part->>'resourceId';
   SELECT b.name INTO book_name FROM education_private.portal_assignment_books(o,a,l,target) b WHERE b.id=rid;
   IF NOT FOUND THEN RAISE EXCEPTION 'Book outside scope' USING ERRCODE='42501'; END IF;
   IF kind='TEST' THEN
    child_kind:='TEST_TARGET';
    IF jsonb_typeof(part->'testSelections') IS DISTINCT FROM 'array' OR jsonb_array_length(part->'testSelections') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid tests' USING ERRCODE='22023'; END IF;
    label_value:=left(book_name,240)||' · '||jsonb_array_length(part->'testSelections')||' test';
   ELSE
    child_kind:='PAGE_TARGET';lo:=(part->>'startPage')::integer;hi:=(part->>'endPage')::integer;
    IF kind='TOPIC' THEN
     topic:=part->>'topicId';
     SELECT q.name INTO label_value FROM public.resource_topics q LEFT JOIN public.resource_units u ON u.organization_id=o AND u.education_level=l AND u.resource_id=rid AND u.id=q.resource_unit_id
     WHERE q.organization_id=o AND q.education_level=l AND q.resource_id=rid AND q.id=topic AND q.start_page=lo AND q.end_page=hi AND (q.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL));
     IF NOT FOUND THEN RAISE EXCEPTION 'Topic changed' USING ERRCODE='PT409'; END IF;
     label_value:=left(label_value,210)||' · s. '||lo||'–'||hi;
    ELSE label_value:=left(book_name,210)||' · s. '||lo||'–'||hi; END IF;
   END IF;
  ELSIF kind='QUESTIONS' THEN child_kind:='QUESTION_TARGET';amount:=(part->>'amount')::integer;label_value:=amount||' soru';
  ELSIF kind='MINUTES' THEN child_kind:='DURATION_TARGET';minutes:=(part->>'amount')::integer;label_value:=minutes||' dakika';
  ELSIF kind='FREE' THEN child_kind:='FREE_TASK';label_value:=nullif(btrim(part->>'instruction'),'');
  ELSE RAISE EXCEPTION 'Invalid part' USING ERRCODE='22023'; END IF;
  IF label_value IS NULL OR length(label_value)>350 THEN RAISE EXCEPTION 'Invalid part description' USING ERRCODE='22023'; END IF;
  child:=jsonb_build_object('requestId',childkey,'target',target,'studentIds',ids,'selectionMode',mode,'resourceId',rid,'resourceTopicId',topic,'taskType',child_kind,
   'title',title_value||' · '||pos||'/'||cnt||' · '||label_value,'taskDate',start_day,'dueDate',due_day,'targetQuestions',amount,'targetMinutes',minutes,'startPage',lo,'endPage',hi,'testSelections',CASE WHEN kind='TEST' THEN part->'testSelections' ELSE '[]'::jsonb END);
  IF target->>'recipientType'='STUDENT' AND child_kind IN ('FREE_TASK','QUESTION_TARGET','DURATION_TARGET') THEN
   childresult:=education_private.teacher_homework_create(o,a,l,jsonb_build_object('requestId',childkey,'studentId',ids[1],'teacherId',target->>'teacherId','subjectId',target->>'subjectId','taskType',child_kind,'title',child->>'title','taskDate',start_day,'dueDate',due_day,'targetQuestions',amount,'targetMinutes',minutes));
   refs:=jsonb_build_array(jsonb_build_object('taskId',childresult->>'id','studentId',ids[1]));
  ELSE
   childresult:=education_private.teacher_assignment_create(o,a,l,child);
   refs:=childresult->'taskRefs';
  END IF;
  IF childresult->>'replayed' IS DISTINCT FROM 'false' OR jsonb_typeof(refs) IS DISTINCT FROM 'array' OR jsonb_array_length(refs)<>cardinality(ids)
   OR (SELECT array_agg(x->>'studentId' ORDER BY x->>'studentId') FROM jsonb_array_elements(refs) x) IS DISTINCT FROM ids THEN RAISE EXCEPTION 'Child result mismatch' USING ERRCODE='PT409'; END IF;
  FOR rowref IN SELECT value FROM jsonb_array_elements(refs) LOOP
   IF NOT EXISTS(SELECT 1 FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=rowref->>'taskId' AND t.student_id=rowref->>'studentId'
    AND t.teacher_id=target->>'teacherId' AND t.subject_id=target->>'subjectId' AND t.resource_id IS NOT DISTINCT FROM rid
    AND t.resource_topic_id IS NOT DISTINCT FROM topic AND t.task_type=child_kind AND NOT t.is_deleted) THEN RAISE EXCEPTION 'Child scope mismatch' USING ERRCODE='42501'; END IF;
   INSERT INTO education_private.homework_package_items(organization_id,education_level,package_id,student_id,task_id,position,label)
   VALUES(o,l,k,rowref->>'studentId',rowref->>'taskId',pos,label_value);
  END LOOP;
 END LOOP;
 result:=jsonb_build_object('educationLevel',l,'requestId',k,'studentCount',cardinality(ids),'partCount',cnt,'createdCount',cnt*cardinality(ids),'replayed',false);
 INSERT INTO public.homework_write_requests(organization_id,education_level,actor_id,operation,request_key,request_body,result) VALUES(o,l,a,'school-package',k::text,p,result);
 RETURN result;
END $$;

-- Progress measures completed work, not accuracy. Page repetitions count once.
CREATE OR REPLACE FUNCTION education_private.homework_part_percent(t public.tasks)
RETURNS integer LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT CASE WHEN t.is_completed THEN 100 ELSE greatest(0,least(99,coalesce(floor(100*(
  CASE t.task_type
   WHEN 'PAGE_TARGET' THEN (SELECT coalesce(sum(upper(x)-lower(x)),0)::numeric FROM unnest((
    SELECT range_agg(int8range(greatest(r.start_page,t.start_page)::bigint,least(r.end_page,t.end_page)::bigint+1,'[)'))
    FROM public.study_records r WHERE r.organization_id=t.organization_id AND r.education_level=t.education_level AND r.student_id=t.student_id AND r.task_id=t.id AND NOT r.is_deleted
    AND r.start_page>0 AND r.end_page>=r.start_page AND t.start_page<=r.end_page AND t.end_page>=r.start_page)) x)/nullif(t.end_page-t.start_page+1,0)
   WHEN 'QUESTION_TARGET' THEN (SELECT coalesce(sum(r.actual_question_count),0)::numeric FROM public.study_records r WHERE r.organization_id=t.organization_id AND r.education_level=t.education_level AND r.student_id=t.student_id AND r.task_id=t.id AND NOT r.is_deleted)/nullif(t.target_question_count,0)
   WHEN 'DURATION_TARGET' THEN (SELECT coalesce(sum(r.duration_minutes),0)::numeric FROM public.study_records r WHERE r.organization_id=t.organization_id AND r.education_level=t.education_level AND r.student_id=t.student_id AND r.task_id=t.id AND NOT r.is_deleted)/nullif(t.target_duration_minutes,0)
   WHEN 'TEST_TARGET' THEN (SELECT count(*) FILTER(WHERE EXISTS(SELECT 1 FROM public.student_test_progress p JOIN public.study_records r ON r.organization_id=t.organization_id AND r.education_level=t.education_level AND r.student_id=t.student_id AND r.task_id=t.id AND r.id=p.study_record_id AND NOT r.is_deleted
     WHERE p.organization_id=t.organization_id AND p.education_level=t.education_level AND p.student_id=t.student_id AND p.task_id=t.id AND p.task_test_id=tt.id AND p.withdrawn_at IS NULL))::numeric/nullif(count(*),0)
     FROM public.task_tests tt WHERE tt.organization_id=t.organization_id AND tt.education_level=t.education_level AND tt.student_id=t.student_id AND tt.task_id=t.id AND tt.origin='ASSIGNED' AND tt.inactive_at IS NULL)
   ELSE 0 END))::integer,0))) END
$$;

CREATE OR REPLACE FUNCTION education_private.homework_package_snapshot(o text,a text,l public.education_level,s text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE result jsonb; identity public.students;
BEGIN
 IF s IS NULL THEN
  IF l IS NULL OR NOT(l=ANY(education_private.teacher_assignment_levels(o,a))) THEN RAISE EXCEPTION 'Education access required' USING ERRCODE='42501'; END IF;
 ELSE
  identity:=education_private.student_portal_identity(o,a,l);
  IF identity.id IS DISTINCT FROM s THEN RAISE EXCEPTION 'Student scope required' USING ERRCODE='42501'; END IF;
 END IF;
 WITH visible AS MATERIALIZED(
  SELECT v.task_id,v.student_id,v.student_name,v.can_approve FROM education_private.portal_visible_homework(o,a,l) v WHERE s IS NULL
  UNION ALL SELECT t.id,t.student_id,u.display_name,false FROM education_private.student_portal_tasks(o,l,s) t
   JOIN public.users u ON u.organization_id=o AND u.id=a AND u.role='STUDENT' AND u.is_active WHERE s IS NOT NULL),
 eligible AS MATERIALIZED(
  SELECT p.id,i.student_id,max(v.student_name) student_name,p.title,p.task_date,p.due_date,p.part_count
  FROM education_private.homework_packages p JOIN education_private.homework_package_items i ON i.organization_id=o AND i.education_level=l AND i.package_id=p.id
   JOIN visible v ON v.task_id=i.task_id AND v.student_id=i.student_id
  WHERE p.organization_id=o AND p.education_level=l AND (s IS NOT NULL OR p.actor_id=a)
  GROUP BY p.id,i.student_id,p.title,p.task_date,p.due_date,p.part_count HAVING count(*)=p.part_count),
 selected AS (SELECT * FROM eligible ORDER BY task_date DESC,id,student_id LIMIT 200),
 calculated AS (
  SELECT q.*,details.parts,details.percent,details.completed,details.verified,details.can_approve
  FROM selected q CROSS JOIN LATERAL(
   SELECT jsonb_agg(jsonb_build_object('taskId',t.id,'label',i.label,'position',i.position,'percent',pct.val,'completed',t.is_completed,'verified',t.verification_status='VERIFIED') ORDER BY i.position) parts,
   floor(avg(pct.val))::integer percent,bool_and(t.is_completed) completed,bool_and(t.verification_status='VERIFIED') verified,
   bool_and(t.is_completed AND v.can_approve) AND bool_or(t.verification_status<>'VERIFIED') AND s IS NULL can_approve
   FROM education_private.homework_package_items i JOIN public.tasks t ON t.organization_id=o AND t.education_level=l AND t.id=i.task_id AND t.student_id=i.student_id
    JOIN visible v ON v.task_id=t.id AND v.student_id=t.student_id CROSS JOIN LATERAL(SELECT education_private.homework_part_percent(t) val) pct
   WHERE i.organization_id=o AND i.education_level=l AND i.package_id=q.id AND i.student_id=q.student_id) details)
 SELECT jsonb_build_object('packageCount',(SELECT count(*) FROM eligible),'packages',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'studentId',student_id,'studentName',student_name,'title',title,'taskDate',task_date,'dueDate',due_date,
  'percent',percent,'completed',completed,'verified',verified,'canApprove',can_approve,'parts',parts) ORDER BY task_date DESC,id,student_id) FROM calculated),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_package_approve(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE k uuid:=(p->>'packageId')::uuid; student text:=p->>'studentId'; ids text[]; expected integer; t public.tasks; changed integer:=0;
BEGIN
 IF l IS NULL OR NOT(l=ANY(education_private.teacher_assignment_levels(o,a))) THEN RAISE EXCEPTION 'Education access required' USING ERRCODE='42501'; END IF;
 SELECT part_count INTO expected FROM education_private.homework_packages WHERE organization_id=o AND education_level=l AND id=k AND actor_id=a;
 IF NOT FOUND THEN RAISE EXCEPTION 'Package outside scope' USING ERRCODE='42501'; END IF;
 SELECT array_agg(i.task_id ORDER BY i.task_id) INTO ids FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.package_id=k AND i.student_id=student;
 IF cardinality(ids) IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Student outside package' USING ERRCODE='42501'; END IF;
 PERFORM t1.id FROM public.tasks t1 WHERE t1.organization_id=o AND t1.education_level=l AND t1.student_id=student AND t1.id=ANY(ids) ORDER BY t1.id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM unnest(ids) x WHERE NOT EXISTS(SELECT 1 FROM education_private.portal_visible_homework(o,a,l) v WHERE v.task_id=x AND v.student_id=student AND v.can_approve AND v.is_completed))
 THEN RAISE EXCEPTION 'Incomplete or changed package' USING ERRCODE='PT409'; END IF;
 FOR t IN SELECT * FROM public.tasks x WHERE x.organization_id=o AND x.education_level=l AND x.student_id=student AND x.id=ANY(ids) ORDER BY x.id LOOP
  IF t.verification_status<>'VERIFIED' THEN
   PERFORM education_private.teacher_homework_approval(o,a,l,t.id,t.verification_status,true);
   changed:=changed+1;
  END IF;
 END LOOP;
 RETURN jsonb_build_object('educationLevel',l,'packageId',k,'studentId',student,'partCount',expected,'approvedCount',changed);
END $$;

CREATE OR REPLACE FUNCTION public.education_teacher_homework_package_create(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.teacher_homework_package_create(o,a,l,p) $$;
CREATE OR REPLACE FUNCTION public.education_teacher_homework_package_approve(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.teacher_homework_package_approve(o,a,l,p) $$;
CREATE OR REPLACE FUNCTION public.education_teacher_homework_preview(p_org text,p_actor text,p_level public.education_level)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 SELECT education_private.teacher_homework_preview(p_org,p_actor,p_level)||education_private.homework_package_snapshot(p_org,p_actor,p_level,NULL)
$$;
CREATE OR REPLACE FUNCTION public.education_student_portal_snapshot(o text,a text,p_level public.education_level)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
 WITH snap AS MATERIALIZED(SELECT education_private.student_portal_snapshot(o,a,p_level) j)
 SELECT j||education_private.homework_package_snapshot(o,a,(j->>'educationLevel')::public.education_level,j->>'studentId') FROM snap
$$;
REVOKE ALL ON FUNCTION education_private.package_assignment_topics(text,text,public.education_level,jsonb),
 education_private.teacher_homework_package_create(text,text,public.education_level,jsonb),
 education_private.homework_part_percent(public.tasks),education_private.homework_package_snapshot(text,text,public.education_level,text),
 education_private.teacher_homework_package_approve(text,text,public.education_level,jsonb),
 public.education_teacher_homework_package_create(text,text,public.education_level,jsonb),public.education_teacher_homework_package_approve(text,text,public.education_level,jsonb)
 FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.package_assignment_topics(text,text,public.education_level,jsonb),
 education_private.teacher_homework_package_create(text,text,public.education_level,jsonb),
 education_private.homework_package_snapshot(text,text,public.education_level,text),education_private.teacher_homework_package_approve(text,text,public.education_level,jsonb),
 public.education_teacher_homework_package_create(text,text,public.education_level,jsonb),public.education_teacher_homework_package_approve(text,text,public.education_level,jsonb) TO service_role;
