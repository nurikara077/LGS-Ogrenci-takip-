-- Staging only. Never exposes unscoped legacy data. No-resource individual tasks
-- are the only write-enabled task types in this increment; class/book/test writes
-- require their existing atomic domain operations to be migrated separately.
CREATE OR REPLACE FUNCTION education_private.portal_homework_targets(p_org text,p_actor text,p_level public.education_level)
RETURNS TABLE(student_id text,student_name text,teacher_id text,subject_id text,subject_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  SELECT DISTINCT s.id,u.display_name,t.id,sub.id,sub.name
  FROM public.teachers t
  JOIN public.users a ON a.organization_id=t.organization_id AND a.id=t.user_id AND a.role='TEACHER' AND a.is_active
  JOIN public.students s ON s.organization_id=t.organization_id AND s.education_level=t.education_level AND s.is_active
  JOIN public.users u ON u.organization_id=s.organization_id AND u.id=s.user_id AND u.role='STUDENT' AND u.is_active
  JOIN public.subjects sub ON sub.organization_id=t.organization_id AND sub.education_level=t.education_level AND sub.is_active
  LEFT JOIN public.classes c ON c.organization_id=s.organization_id AND c.id=s.class_id AND c.education_level=s.education_level AND c.is_active
  WHERE t.organization_id=p_org AND t.user_id=p_actor AND t.education_level=p_level AND t.is_active
    AND (s.class_id IS NULL OR (c.id IS NOT NULL AND
      ((p_level='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8) OR (p_level='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12))))
    AND (
      (c.id IS NOT NULL AND EXISTS (SELECT 1 FROM public.teacher_class_relations r
        WHERE r.organization_id=p_org AND r.education_level=p_level AND r.teacher_id=t.id
          AND r.class_id=c.id AND r.subject_id=sub.id AND r.is_active))
      OR (s.class_id IS NULL AND t.branch_subject_id=sub.id AND EXISTS (
        SELECT 1 FROM public.teacher_student_relations r WHERE r.organization_id=p_org
          AND r.education_level=p_level AND r.teacher_id=t.id AND r.student_id=s.id
          AND r.is_active AND r.relation_type='PRIVATE_TUTOR'))
    )
$function$;
REVOKE ALL ON FUNCTION education_private.portal_homework_targets(text,text,public.education_level) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;

-- All read rows must be owned by an active profile of this account and have a
-- current valid student/subject path. Resource-linked rows also require an active
-- matching resource assignment. A classless private pupil may have an explicitly
-- assigned book in a different subject (existing independent-pupil rule).
CREATE OR REPLACE FUNCTION education_private.portal_visible_homework(p_org text,p_actor text,p_level public.education_level)
RETURNS TABLE(task_id text,student_id text,student_name text,subject_name text,resource_name text,
  title text,task_type text,task_date date,due_date date,status text,verification_status text,
  is_completed boolean,can_approve boolean,target_questions integer,target_minutes integer,start_page integer,end_page integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  WITH targets AS MATERIALIZED (SELECT * FROM education_private.portal_homework_targets(p_org,p_actor,p_level))
  SELECT task.id,s.id,u.display_name,sub.name,b.name,task.title,task.task_type,task.task_date,
    coalesce(task.due_date,task.task_date),task.status,task.verification_status,task.is_completed,
    (task.resource_id IS NULL AND task.resource_topic_id IS NULL AND task.weekly_plan_id IS NULL
      AND task.class_assignment_batch_id IS NULL AND task.task_type IN ('FREE_TASK','QUESTION_TARGET','DURATION_TARGET')
      AND task.is_completed AND task.verification_status IN ('PENDING','VERIFIED','REJECTED')),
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
REVOKE ALL ON FUNCTION education_private.portal_visible_homework(text,text,public.education_level) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_preview(p_org text,p_actor text,p_level public.education_level)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE result jsonb; today date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
  IF p_level IS NULL OR NOT (p_level=ANY(education_private.teacher_assignment_levels(p_org,p_actor))) THEN
    RAISE EXCEPTION 'Education access required' USING ERRCODE='42501';
  END IF;
  WITH visible AS MATERIALIZED (SELECT * FROM education_private.portal_visible_homework(p_org,p_actor,p_level)),
  targets AS MATERIALIZED (SELECT * FROM education_private.portal_homework_targets(p_org,p_actor,p_level)),
  page AS (SELECT * FROM visible ORDER BY task_date DESC,task_id LIMIT 500),
  options AS (SELECT * FROM targets ORDER BY student_name,subject_name,student_id,teacher_id,subject_id LIMIT 1000)
  SELECT jsonb_build_object('educationLevel',p_level,
    'taskCount',(SELECT count(*) FROM visible),
    'activeCount',(SELECT count(*) FROM visible WHERE NOT is_completed AND verification_status<>'VERIFIED' AND due_date>=today),
    'overdueCount',(SELECT count(*) FROM visible WHERE NOT is_completed AND verification_status<>'VERIFIED' AND due_date<today),
    'pendingCount',(SELECT count(*) FROM visible WHERE is_completed AND verification_status='PENDING'),
    'targetCount',(SELECT count(*) FROM targets),
    'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',task_id,'studentId',student_id,'studentName',student_name,
      'subjectName',subject_name,'resourceName',resource_name,'title',title,'taskType',task_type,
      'taskDate',task_date,'dueDate',due_date,'status',status,'verificationStatus',verification_status,
      'isCompleted',is_completed,'canApprove',can_approve,'targetQuestions',target_questions,'targetMinutes',target_minutes,
      'startPage',start_page,'endPage',end_page) ORDER BY task_date DESC,task_id) FROM page),'[]'::jsonb),
    'targets',coalesce((SELECT jsonb_agg(jsonb_build_object('studentId',student_id,'studentName',student_name,
      'teacherId',teacher_id,'subjectId',subject_id,'subjectName',subject_name) ORDER BY student_name,subject_name,student_id,teacher_id,subject_id) FROM options),'[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_create(p_org text,p_actor text,p_level public.education_level,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  task_id text := 'task-portal-' || (p_input->>'requestId')::uuid::text;
  student text := p_input->>'studentId';
  profile text := p_input->>'teacherId';
  subject text := p_input->>'subjectId';
  kind text := p_input->>'taskType';
  instruction text := nullif(btrim(p_input->>'title'),'');
  start_day date := (p_input->>'taskDate')::date;
  due_day date := (p_input->>'dueDate')::date;
  questions integer := (p_input->>'targetQuestions')::integer;
  minutes integer := (p_input->>'targetMinutes')::integer;
  created text;
BEGIN
  IF p_level IS NULL OR NOT EXISTS (SELECT 1 FROM education_private.portal_homework_targets(p_org,p_actor,p_level) x
    WHERE x.student_id=student AND x.teacher_id=profile AND x.subject_id=subject) THEN
    RAISE EXCEPTION 'Assignment access required' USING ERRCODE='42501';
  END IF;
  IF task_id IS NULL OR kind IS NULL OR kind NOT IN ('FREE_TASK','QUESTION_TARGET','DURATION_TARGET')
    OR start_day IS NULL OR due_day IS NULL OR due_day<start_day OR length(coalesce(instruction,''))>500
    OR NOT (CASE kind WHEN 'FREE_TASK' THEN instruction IS NOT NULL AND questions IS NULL AND minutes IS NULL
      WHEN 'QUESTION_TARGET' THEN coalesce(questions,0) BETWEEN 1 AND 10000 AND minutes IS NULL
      WHEN 'DURATION_TARGET' THEN coalesce(minutes,0) BETWEEN 1 AND 1440 AND questions IS NULL ELSE false END) THEN
    RAISE EXCEPTION 'Invalid homework' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,title,task_date,due_date,
    task_type,target_question_count,target_duration_minutes,status,assignment_kind,is_completed,verification_status,is_deleted)
  SELECT task_id,p_org,p_level,student,profile,subject,instruction,start_day,due_day,
    kind,questions,minutes,'PLANNED','INDIVIDUAL',false,'PENDING',false
  FROM education_private.portal_homework_targets(p_org,p_actor,p_level) x
  WHERE x.student_id=student AND x.teacher_id=profile AND x.subject_id=subject
  ON CONFLICT (id) DO NOTHING RETURNING id INTO created;
  IF created IS NULL AND NOT EXISTS (SELECT 1 FROM public.tasks t
    WHERE t.id=task_id AND t.organization_id=p_org AND t.education_level=p_level AND t.student_id=student
      AND t.teacher_id=profile AND t.subject_id=subject AND t.task_type=kind
      AND t.title IS NOT DISTINCT FROM instruction AND t.task_date=start_day AND t.due_date=due_day
      AND t.target_question_count IS NOT DISTINCT FROM questions AND t.target_duration_minutes IS NOT DISTINCT FROM minutes
      AND t.resource_id IS NULL AND t.resource_topic_id IS NULL AND t.weekly_plan_id IS NULL
      AND t.assignment_kind='INDIVIDUAL' AND NOT t.is_deleted
      AND EXISTS (SELECT 1 FROM education_private.portal_homework_targets(p_org,p_actor,p_level) x
        WHERE x.student_id=t.student_id AND x.teacher_id=t.teacher_id AND x.subject_id=t.subject_id)) THEN
    RAISE EXCEPTION 'Homework request conflict' USING ERRCODE='PT409';
  END IF;
  RETURN jsonb_build_object('educationLevel',p_level,'id',task_id,'replayed',created IS NULL);
END;
$function$;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_approval(p_org text,p_actor text,p_level public.education_level,p_task text,p_expected text,p_approved boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE desired text := CASE WHEN p_approved THEN 'VERIFIED' ELSE 'PENDING' END; student_user text; actor_name text;
BEGIN
  IF p_level IS NULL OR NOT (p_level=ANY(education_private.teacher_assignment_levels(p_org,p_actor))) THEN
    RAISE EXCEPTION 'Education access required' USING ERRCODE='42501';
  END IF;
  IF p_approved IS NULL OR p_expected IS NULL OR p_expected NOT IN ('PENDING','VERIFIED','REJECTED')
    OR p_expected=desired OR (NOT p_approved AND p_expected<>'VERIFIED') THEN
    RAISE EXCEPTION 'Invalid approval' USING ERRCODE='22023';
  END IF;
  UPDATE public.tasks t SET verification_status=desired,verified_by=CASE WHEN p_approved THEN p_actor ELSE NULL END,
    teacher_verified_at=CASE WHEN p_approved THEN now() ELSE NULL END,verification_note=NULL,updated_at=now()
  WHERE t.id=p_task AND t.organization_id=p_org AND t.education_level=p_level
    AND t.verification_status=p_expected AND t.is_completed AND NOT t.is_deleted
    AND t.resource_id IS NULL AND t.resource_topic_id IS NULL AND t.weekly_plan_id IS NULL
    AND t.class_assignment_batch_id IS NULL AND t.task_type IN ('FREE_TASK','QUESTION_TARGET','DURATION_TARGET')
    AND EXISTS (SELECT 1 FROM education_private.portal_visible_homework(p_org,p_actor,p_level) v WHERE v.task_id=t.id AND v.can_approve)
  RETURNING (SELECT s.user_id FROM public.students s WHERE s.id=t.student_id AND s.organization_id=p_org AND s.education_level=p_level)
  INTO student_user;
  IF student_user IS NULL THEN RAISE EXCEPTION 'Task not eligible or changed' USING ERRCODE='PT409'; END IF;
  SELECT display_name INTO actor_name FROM public.users WHERE id=p_actor AND organization_id=p_org AND role='TEACHER' AND is_active;
  INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
  VALUES (p_org,p_actor,CASE WHEN p_approved THEN 'TASK_VERIFIED' ELSE 'TASK_APPROVAL_REVOKED' END,'DAILY_TASK',p_task,
    jsonb_build_object('actorName',actor_name,'actorRole','TEACHER','previousValue',jsonb_build_object('verificationStatus',p_expected),
    'newValue',jsonb_build_object('verificationStatus',desired),'note',CASE WHEN p_approved THEN 'Öğretmen ödevi onayladı.' ELSE 'Öğretmen ödev onayını geri aldı.' END));
  IF p_approved THEN
    INSERT INTO public.notifications(id,organization_id,user_id,type,title,message)
    VALUES ('notification-'||gen_random_uuid()::text,p_org,student_user,'TASK_COMPLETED','Ödevin Onaylandı',actor_name||', ödevini onayladı.');
  END IF;
  RETURN jsonb_build_object('educationLevel',p_level,'id',p_task,'verificationStatus',desired);
END;
$function$;

-- Only service-role entrypoints; private functions perform all row checks.
CREATE OR REPLACE FUNCTION public.education_teacher_homework_preview(p_org text,p_actor text,p_level public.education_level)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $function$ SELECT education_private.teacher_homework_preview(p_org,p_actor,p_level) $function$;
CREATE OR REPLACE FUNCTION public.education_teacher_homework_create(p_org text,p_actor text,p_level public.education_level,p_input jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO ''
AS $function$ SELECT education_private.teacher_homework_create(p_org,p_actor,p_level,p_input) $function$;
CREATE OR REPLACE FUNCTION public.education_teacher_homework_approval(p_org text,p_actor text,p_level public.education_level,p_task text,p_expected text,p_approved boolean)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO ''
AS $function$ SELECT education_private.teacher_homework_approval(p_org,p_actor,p_level,p_task,p_expected,p_approved) $function$;
REVOKE ALL ON FUNCTION education_private.teacher_homework_preview(text,text,public.education_level), public.education_teacher_homework_preview(text,text,public.education_level),
 education_private.teacher_homework_create(text,text,public.education_level,jsonb),public.education_teacher_homework_create(text,text,public.education_level,jsonb),
 education_private.teacher_homework_approval(text,text,public.education_level,text,text,boolean),public.education_teacher_homework_approval(text,text,public.education_level,text,text,boolean)
FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_homework_preview(text,text,public.education_level), public.education_teacher_homework_preview(text,text,public.education_level),
 education_private.teacher_homework_create(text,text,public.education_level,jsonb),public.education_teacher_homework_create(text,text,public.education_level,jsonb),
 education_private.teacher_homework_approval(text,text,public.education_level,text,text,boolean),public.education_teacher_homework_approval(text,text,public.education_level,text,text,boolean)
TO service_role;
