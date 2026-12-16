-- Staging only. Teacher actions are authorized from current scoped assignments.
CREATE OR REPLACE FUNCTION education_private.portal_homework_can_approve(o text,a text,l public.education_level,t public.tasks)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT coalesce(t.is_completed AND NOT t.is_deleted AND t.verification_status IN ('PENDING','VERIFIED','REJECTED')
 AND (t.task_type<>'TEST_TARGET' OR (
    t.verification_status IN ('PENDING','VERIFIED') AND t.verification_note IS DISTINCT FROM 'SELF_REPORTED_TEST_HOMEWORK'
    AND public.test_homework_teacher_scope(o,a,t.teacher_id,t.student_id,t.subject_id)
    AND NOT EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.task_id=t.id)
    AND EXISTS (SELECT 1 FROM public.task_tests x WHERE x.organization_id=o AND x.education_level=l AND x.task_id=t.id AND x.student_id=t.student_id AND x.origin='ASSIGNED' AND x.inactive_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM public.task_tests x WHERE x.organization_id=o AND x.education_level=l AND x.task_id=t.id AND x.student_id=t.student_id AND x.origin='ASSIGNED' AND x.inactive_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.student_test_progress p JOIN public.study_records s ON s.organization_id=o AND s.education_level=l AND s.id=p.study_record_id AND s.student_id=t.student_id AND s.task_id=t.id AND NOT s.is_deleted
        WHERE p.organization_id=o AND p.education_level=l AND p.task_test_id=x.id AND p.student_id=t.student_id AND p.task_id=t.id AND p.withdrawn_at IS NULL))
 )),false)
$$;
REVOKE ALL ON FUNCTION education_private.portal_homework_can_approve(text,text,public.education_level,public.tasks) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;

CREATE OR REPLACE FUNCTION education_private.portal_visible_homework(p_org text,p_actor text,p_level public.education_level)
RETURNS TABLE(task_id text,student_id text,student_name text,subject_name text,resource_name text,
  title text,task_type text,task_date date,due_date date,status text,verification_status text,
  is_completed boolean,can_approve boolean,target_questions integer,target_minutes integer,start_page integer,end_page integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  WITH targets AS MATERIALIZED (SELECT * FROM education_private.portal_homework_targets(p_org,p_actor,p_level))
  SELECT task.id,s.id,u.display_name,sub.name,b.name,task.title,task.task_type,task.task_date,
    coalesce(task.due_date,task.task_date),task.status,task.verification_status,task.is_completed,
    education_private.portal_homework_can_approve(p_org,p_actor,p_level,task),
    task.target_question_count,task.target_duration_minutes,task.start_page,task.end_page
  FROM public.tasks task
  JOIN public.teachers t ON t.id=task.teacher_id AND t.organization_id=p_org AND t.education_level=p_level AND t.is_active
  JOIN public.users a ON a.id=t.user_id AND a.organization_id=p_org AND a.role='TEACHER' AND a.is_active
  JOIN public.students s ON s.id=task.student_id AND s.organization_id=p_org AND s.education_level=p_level AND s.is_active
  JOIN public.users u ON u.id=s.user_id AND u.organization_id=p_org AND u.role='STUDENT' AND u.is_active
  JOIN public.subjects sub ON sub.id=task.subject_id AND sub.organization_id=p_org AND sub.education_level=p_level AND sub.is_active
  LEFT JOIN public.classes c ON c.id=s.class_id AND c.organization_id=p_org AND c.education_level=p_level AND c.is_active
  LEFT JOIN public.resources b ON b.id=task.resource_id AND b.organization_id=p_org AND b.education_level=p_level
    AND b.subject_id=sub.id AND NOT b.is_deleted AND NOT b.is_archived
  WHERE task.organization_id=p_org AND task.education_level=p_level AND NOT task.is_deleted AND t.user_id=p_actor
    AND (s.class_id IS NULL OR (c.id IS NOT NULL AND
      ((p_level='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8) OR (p_level='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12))))
    AND (
      EXISTS (SELECT 1 FROM targets x WHERE x.teacher_id=t.id AND x.student_id=s.id AND x.subject_id=sub.id)
      OR (s.class_id IS NULL AND b.id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.teacher_student_relations r WHERE r.organization_id=p_org AND r.education_level=p_level
          AND r.teacher_id=t.id AND r.student_id=s.id AND r.is_active AND r.relation_type='PRIVATE_TUTOR'))
    )
    AND (task.resource_id IS NULL OR (b.id IS NOT NULL AND (
      EXISTS (SELECT 1 FROM public.class_resource_assignments r WHERE r.organization_id=p_org AND r.education_level=p_level
        AND r.class_id=c.id AND r.resource_id=b.id AND r.is_active)
      OR EXISTS (SELECT 1 FROM public.student_resource_assignments r WHERE r.organization_id=p_org AND r.education_level=p_level
        AND r.student_id=s.id AND r.resource_id=b.id AND r.is_active AND r.status='ACTIVE')
    )))
    AND NOT EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e
      WHERE e.organization_id=p_org AND e.task_id=task.id AND e.student_id=s.id AND e.status='PRE_JOIN_EXEMPT')
$function$;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_approval(p_org text,p_actor text,p_level public.education_level,p_task text,p_expected text,p_approved boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE desired text:=CASE WHEN p_approved THEN 'VERIFIED' ELSE 'PENDING' END;
  t public.tasks; student_user text; actor_name text; result jsonb;
BEGIN
  IF p_level IS NULL OR NOT (p_level=ANY(education_private.teacher_assignment_levels(p_org,p_actor))) THEN
    RAISE EXCEPTION 'Education access required' USING ERRCODE='42501';
  END IF;
  IF p_approved IS NULL OR p_expected IS NULL OR p_expected NOT IN ('PENDING','VERIFIED','REJECTED')
    OR p_expected=desired OR (NOT p_approved AND p_expected<>'VERIFIED') THEN RAISE EXCEPTION 'Invalid approval' USING ERRCODE='22023'; END IF;
  SELECT * INTO t FROM public.tasks x WHERE x.organization_id=p_org AND x.education_level=p_level AND x.id=p_task AND NOT x.is_deleted FOR UPDATE;
  IF NOT FOUND OR t.verification_status IS DISTINCT FROM p_expected OR NOT EXISTS (
    SELECT 1 FROM education_private.portal_visible_homework(p_org,p_actor,p_level) v WHERE v.task_id=p_task AND v.can_approve) THEN
    RAISE EXCEPTION 'Task not eligible or changed' USING ERRCODE='PT409';
  END IF;
  IF t.task_type='TEST_TARGET' THEN
    result:=education_private.assessment_rpc(p_org,p_actor,p_level,'test_homework_approval',
      jsonb_build_object('task_id',p_task,'approved',p_approved,'expected',p_expected));
    IF result->>'id' IS DISTINCT FROM p_task OR result->>'education_level' IS DISTINCT FROM p_level::text
      OR result->>'verification_status' IS DISTINCT FROM desired THEN RAISE EXCEPTION 'Invalid approval scope' USING ERRCODE='42501'; END IF;
  ELSE
    UPDATE public.tasks SET verification_status=desired,verified_by=CASE WHEN p_approved THEN p_actor ELSE NULL END,
      teacher_verified_at=CASE WHEN p_approved THEN now() ELSE NULL END,verification_note=NULL,updated_at=now()
      WHERE organization_id=p_org AND education_level=p_level AND id=p_task AND is_completed AND verification_status=p_expected AND NOT is_deleted;
    IF NOT FOUND THEN RAISE EXCEPTION 'Task changed' USING ERRCODE='PT409'; END IF;
  END IF;
  SELECT user_id INTO student_user FROM public.students WHERE id=t.student_id AND organization_id=p_org AND education_level=p_level;
  SELECT display_name INTO actor_name FROM public.users WHERE id=p_actor AND organization_id=p_org AND role='TEACHER' AND is_active;
  INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
    VALUES(p_org,p_actor,CASE WHEN p_approved THEN 'TASK_VERIFIED' ELSE 'TASK_APPROVAL_REVOKED' END,'DAILY_TASK',p_task,
      jsonb_build_object('actorName',actor_name,'actorRole','TEACHER','previousValue',jsonb_build_object('verificationStatus',p_expected),
      'newValue',jsonb_build_object('verificationStatus',desired),'note',CASE WHEN p_approved THEN 'Öğretmen ödevi onayladı.' ELSE 'Öğretmen ödev onayını geri aldı.' END));
  IF p_approved THEN INSERT INTO public.notifications(id,organization_id,user_id,type,title,message)
    VALUES('notification-'||gen_random_uuid()::text,p_org,student_user,'TASK_COMPLETED','Ödevin Onaylandı',actor_name||', ödevini onayladı.'); END IF;
  RETURN jsonb_build_object('educationLevel',p_level,'id',p_task,'verificationStatus',desired);
END
$$;

-- The entire original batch must still be visible and have exactly its stored members.
-- Do not silently treat a partial, moved, or historical batch as an individual task.
CREATE OR REPLACE FUNCTION education_private.portal_homework_manage_group(o text,a text,l public.education_level,p_task text)
RETURNS SETOF public.tasks LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE seed public.tasks; stored jsonb; batch public.class_task_assignment_batches; ids text[]; stored_ids text[];
BEGIN
 SELECT t.* INTO seed FROM public.tasks t JOIN education_private.portal_visible_homework(o,a,l) v ON v.task_id=t.id
   WHERE t.organization_id=o AND t.education_level=l AND t.id=p_task;
 IF NOT FOUND THEN RETURN; END IF;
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
$$;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_management(o text,a text,l public.education_level,p_task text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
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
 reason:=CASE WHEN n=0 THEN 'Sınıf ödevinin tüm kayıtları doğrulanamadı.'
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
$$;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_manage(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE seed public.tasks; ids text[]; group_state jsonb; op text:=p->>'operation'; task_id_value text:=p->>'taskId';
  start_day date:=(p->>'taskDate')::date; due_day date:=(p->>'dueDate')::date; instruction text:=nullif(btrim(p->>'title'),'');
  questions integer:=(p->>'targetQuestions')::int; minutes integer:=(p->>'targetMinutes')::int; lo int:=(p->>'startPage')::int; hi int:=(p->>'endPage')::int;
  result jsonb; class_key text; class_id_value text; row_task public.tasks; count_updated integer; actor_name text; old_rows jsonb;
BEGIN
 IF op IS NULL OR op NOT IN ('EDIT','DELETE') OR p->>'token' IS NULL OR task_id_value IS NULL THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
 SELECT t.* INTO seed FROM public.tasks t JOIN education_private.portal_visible_homework(o,a,l) v ON v.task_id=t.id
   WHERE t.organization_id=o AND t.education_level=l AND t.id=task_id_value;
 IF NOT FOUND THEN RAISE EXCEPTION 'Task outside scope' USING ERRCODE='42501'; END IF;
 IF seed.class_assignment_batch_id IS NOT NULL THEN
   SELECT b.idempotency_key,b.class_id INTO class_key,class_id_value FROM public.class_task_assignment_batches b
     WHERE b.organization_id=o AND b.education_level=l AND b.id=seed.class_assignment_batch_id;
   IF class_id_value IS NULL THEN RAISE EXCEPTION 'Incomplete class assignment' USING ERRCODE='PT409'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||class_id_value,1));
 END IF;
 SELECT array_agg(t.id ORDER BY t.id) INTO ids FROM education_private.portal_homework_manage_group(o,a,l,task_id_value) t;
 IF ids IS NULL THEN RAISE EXCEPTION 'Incomplete assignment' USING ERRCODE='PT409'; END IF;
 -- Lock exactly the rows, then re-check membership, current assignments and completion state.
 PERFORM t.id FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids) ORDER BY t.id FOR UPDATE;
 PERFORM x.id FROM public.task_tests x WHERE x.organization_id=o AND x.education_level=l AND x.task_id=ANY(ids) ORDER BY x.id FOR UPDATE;
 group_state:=education_private.teacher_homework_management(o,a,l,task_id_value);
 IF group_state->>'token' IS DISTINCT FROM p->>'token' OR (group_state->>'groupCount')::int IS DISTINCT FROM cardinality(ids)
   OR (op='EDIT' AND group_state->>'canEdit' IS DISTINCT FROM 'true') OR (op='DELETE' AND group_state->>'canDelete' IS DISTINCT FROM 'true') THEN
   RAISE EXCEPTION 'Assignment locked or changed' USING ERRCODE='PT409';
 END IF;
 SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) INTO old_rows FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids);
 IF op='EDIT' THEN
   IF start_day IS NULL OR due_day IS NULL OR due_day<start_day OR length(coalesce(instruction,''))>500 THEN RAISE EXCEPTION 'Invalid edit' USING ERRCODE='22023'; END IF;
   IF NOT coalesce(CASE seed.task_type
      WHEN 'FREE_TASK' THEN instruction IS NOT NULL AND questions IS NOT DISTINCT FROM seed.target_question_count AND minutes IS NOT DISTINCT FROM seed.target_duration_minutes AND lo IS NOT DISTINCT FROM seed.start_page AND hi IS NOT DISTINCT FROM seed.end_page
      WHEN 'QUESTION_TARGET' THEN questions BETWEEN 1 AND 10000 AND minutes IS NOT DISTINCT FROM seed.target_duration_minutes AND lo IS NOT DISTINCT FROM seed.start_page AND hi IS NOT DISTINCT FROM seed.end_page
      WHEN 'DURATION_TARGET' THEN minutes BETWEEN 1 AND 1440 AND questions IS NOT DISTINCT FROM seed.target_question_count AND lo IS NOT DISTINCT FROM seed.start_page AND hi IS NOT DISTINCT FROM seed.end_page
      WHEN 'PAGE_TARGET' THEN lo>0 AND hi>=lo AND questions IS NOT DISTINCT FROM seed.target_question_count AND minutes IS NOT DISTINCT FROM seed.target_duration_minutes
      WHEN 'TEST_TARGET' THEN questions IS NOT DISTINCT FROM seed.target_question_count AND minutes IS NOT DISTINCT FROM seed.target_duration_minutes AND lo IS NOT DISTINCT FROM seed.start_page AND hi IS NOT DISTINCT FROM seed.end_page ELSE false END,false)
      THEN RAISE EXCEPTION 'Invalid edit target' USING ERRCODE='22023'; END IF;
   IF seed.task_type='PAGE_TARGET' THEN
     IF seed.resource_id IS NULL THEN RAISE EXCEPTION 'Invalid source' USING ERRCODE='22023'; END IF;
     FOR row_task IN SELECT t.* FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids) ORDER BY t.student_id,t.id LOOP
       PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(o,row_task.student_id,row_task.resource_id)::text,2));
       IF NOT EXISTS (SELECT 1 FROM education_private.portal_assignment_books(o,a,l,jsonb_build_object('recipientType','STUDENT','recipientId',row_task.student_id,
          'teacherId',row_task.teacher_id,'subjectId',row_task.subject_id)) b WHERE b.id=row_task.resource_id AND lo>=b.start_page AND hi<=b.end_page)
          OR (row_task.resource_topic_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.resource_topics q WHERE q.organization_id=o AND q.education_level=l AND q.id=row_task.resource_topic_id
             AND q.resource_id=row_task.resource_id AND lo>=q.start_page AND hi<=q.end_page)) THEN RAISE EXCEPTION 'Page range outside current assignment' USING ERRCODE='22023'; END IF;
       IF EXISTS(SELECT 1 FROM public.tasks x WHERE x.organization_id=o AND x.education_level=l AND x.student_id=row_task.student_id AND x.resource_id=row_task.resource_id
          AND NOT x.is_deleted AND NOT x.id=ANY(ids) AND x.start_page<=hi AND x.end_page>=lo) THEN RAISE EXCEPTION 'Overlapping pages' USING ERRCODE='PT409'; END IF;
     END LOOP;
   END IF;
 END IF;
 IF seed.task_type='TEST_TARGET' THEN
   result:=education_private.assessment_rpc(o,a,l,'test_homework_manage',jsonb_build_object('input',jsonb_build_object(
    'assignmentId',class_key,'taskId',CASE WHEN class_key IS NULL THEN task_id_value END,'delete',op='DELETE','resourceId',seed.resource_id,
    'taskDate',start_day,'dueDate',due_day,'description',instruction,'testSelections','[]'::jsonb)));
   IF (SELECT array_agg(v ORDER BY v) FROM jsonb_array_elements_text(result->'taskIds') v) IS DISTINCT FROM ids THEN
     RAISE EXCEPTION 'Unexpected management scope' USING ERRCODE='42501'; END IF;
 ELSE
   IF op='DELETE' THEN
     UPDATE public.tasks SET is_deleted=true,deleted_at=now(),updated_at=now()
       WHERE organization_id=o AND education_level=l AND id=ANY(ids) AND NOT is_deleted AND status='PLANNED' AND NOT is_completed AND verification_status='PENDING';
   ELSE
     UPDATE public.tasks SET title=instruction,task_date=start_day,due_date=due_day,target_question_count=questions,target_duration_minutes=minutes,
       start_page=lo,end_page=hi,updated_at=now()
       WHERE organization_id=o AND education_level=l AND id=ANY(ids) AND NOT is_deleted AND status='PLANNED' AND NOT is_completed AND verification_status='PENDING';
   END IF;
   GET DIAGNOSTICS count_updated=ROW_COUNT;
   IF count_updated<>cardinality(ids) THEN RAISE EXCEPTION 'Incomplete management' USING ERRCODE='PT409'; END IF;
 END IF;
 -- Verify exactly the intended changes and preserve student progress and all identity fields.
 IF EXISTS(SELECT 1 FROM public.tasks t JOIN jsonb_array_elements(old_rows) v ON v->>'id'=t.id
   WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids)
   AND ((to_jsonb(t)-ARRAY['title','task_date','due_date','target_question_count','target_duration_minutes','start_page','end_page','updated_at','is_deleted','deleted_at'])
      IS DISTINCT FROM (v-ARRAY['title','task_date','due_date','target_question_count','target_duration_minutes','start_page','end_page','updated_at','is_deleted','deleted_at'])
     OR t.is_deleted IS DISTINCT FROM (op='DELETE'))) THEN RAISE EXCEPTION 'Unexpected task mutation' USING ERRCODE='42501'; END IF;
 SELECT display_name INTO actor_name FROM public.users WHERE id=a AND organization_id=o AND role='TEACHER' AND is_active;
 INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
 SELECT o,a,CASE WHEN op='EDIT' THEN 'TASK_UPDATED' ELSE 'TASK_DELETED' END,'DAILY_TASK',t.id,jsonb_build_object('actorName',actor_name,'actorRole','TEACHER',
   'previousValue',jsonb_build_object('title',v->'title','taskDate',v->'task_date','dueDate',v->'due_date','startPage',v->'start_page','endPage',v->'end_page','targetQuestions',v->'target_question_count','targetMinutes',v->'target_duration_minutes'),
   'newValue',jsonb_build_object('title',t.title,'taskDate',t.task_date,'dueDate',t.due_date,'isDeleted',t.is_deleted,'startPage',t.start_page,'endPage',t.end_page,'targetQuestions',t.target_question_count,'targetMinutes',t.target_duration_minutes))
 FROM public.tasks t JOIN jsonb_array_elements(old_rows) v ON v->>'id'=t.id WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids);
 RETURN jsonb_build_object('educationLevel',l,'id',task_id_value,'operation',op,'affectedCount',cardinality(ids));
END
$$;

CREATE OR REPLACE FUNCTION public.education_teacher_homework_management(o text,a text,l public.education_level,p_task text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_homework_management(o,a,l,p_task) $$;
CREATE OR REPLACE FUNCTION public.education_teacher_homework_manage(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_homework_manage(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.portal_homework_manage_group(text,text,public.education_level,text),
 education_private.teacher_homework_management(text,text,public.education_level,text),education_private.teacher_homework_manage(text,text,public.education_level,jsonb),
 public.education_teacher_homework_management(text,text,public.education_level,text),public.education_teacher_homework_manage(text,text,public.education_level,jsonb)
 FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_homework_management(text,text,public.education_level,text),education_private.teacher_homework_manage(text,text,public.education_level,jsonb),
 public.education_teacher_homework_management(text,text,public.education_level,text),public.education_teacher_homework_manage(text,text,public.education_level,jsonb)
 TO service_role;
