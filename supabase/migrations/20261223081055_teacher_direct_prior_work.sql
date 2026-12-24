CREATE OR REPLACE FUNCTION education_private.portal_homework_can_approve(o text, a text, l public.education_level, t public.tasks)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 -- The caller also checks active teacher ownership, assignment, level and resource scope.
 SELECT coalesce(NOT t.is_deleted AND t.organization_id=o AND t.education_level=l AND
   (t.verification_status='PENDING' AND NOT t.is_completed AND t.student_completed_at IS NULL
      AND t.verification_note IS NULL AND t.status IN ('PLANNED','IN_PROGRESS','OVERDUE','INCOMPLETE')
    OR t.verification_status='VERIFIED' AND t.is_completed AND t.verified_by=a
      AND t.student_completed_at IS NULL AND t.verification_note IN
        ('DIRECT_074:PLANNED','DIRECT_074:IN_PROGRESS','DIRECT_074:OVERDUE','DIRECT_074:INCOMPLETE'))
   AND (t.task_type<>'TEST_TARGET' OR (
      public.test_homework_teacher_scope(o,a,t.teacher_id,t.student_id,t.subject_id)
      AND NOT EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.task_id=t.id)
      AND EXISTS (SELECT 1 FROM public.task_tests x WHERE x.organization_id=o AND x.education_level=l
        AND x.task_id=t.id AND x.student_id=t.student_id AND x.origin='ASSIGNED' AND x.inactive_at IS NULL)
   )),false)
 OR coalesce(t.is_completed AND coalesce(t.verification_note,'') NOT LIKE 'DIRECT_074:%' AND NOT t.is_deleted AND t.verification_status IN ('PENDING','VERIFIED','REJECTED')
 AND (t.task_type<>'TEST_TARGET' OR (
    t.verification_status IN ('PENDING','VERIFIED') AND t.verification_note IS DISTINCT FROM 'SELF_REPORTED_TEST_HOMEWORK'
    AND public.test_homework_teacher_scope(o,a,t.teacher_id,t.student_id,t.subject_id)
    AND NOT EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.task_id=t.id)
    AND EXISTS (SELECT 1 FROM public.task_tests x WHERE x.organization_id=o AND x.education_level=l AND x.task_id=t.id AND x.student_id=t.student_id AND x.origin='ASSIGNED' AND x.inactive_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM public.task_tests x WHERE x.organization_id=o AND x.education_level=l AND x.task_id=t.id AND x.student_id=t.student_id AND x.origin='ASSIGNED' AND x.inactive_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.student_test_progress p JOIN public.study_records s ON s.organization_id=o AND s.education_level=l AND s.id=p.study_record_id AND s.student_id=t.student_id AND s.task_id=t.id AND NOT s.is_deleted
        WHERE p.organization_id=o AND p.education_level=l AND p.task_test_id=x.id AND p.student_id=t.student_id AND p.task_id=t.id AND p.withdrawn_at IS NULL))
 )),false)
$function$
;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_approval(p_org text, p_actor text, p_level public.education_level, p_task text, p_expected text, p_approved boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE desired text:=CASE WHEN p_approved THEN 'VERIFIED' ELSE 'PENDING' END;
  t public.tasks; student_user text; actor_name text; result jsonb;
  direct boolean; previous_guard text;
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
  direct := NOT t.is_completed OR coalesce(t.verification_note,'') LIKE 'DIRECT_074:%';
  IF direct THEN
    -- Record the teacher decision only. Leave student evidence and test progress untouched.
    previous_guard:=current_setting('app.test_homework_task_write',true);
    IF t.task_type='TEST_TARGET' THEN PERFORM set_config('app.test_homework_task_write','on',true); END IF;
    UPDATE public.tasks SET verification_status=desired,verified_by=CASE WHEN p_approved THEN p_actor END,
      teacher_verified_at=CASE WHEN p_approved THEN now() END,
      verification_note=CASE WHEN p_approved THEN 'DIRECT_074:'||t.status END,
      status=CASE WHEN p_approved THEN 'COMPLETED' ELSE split_part(t.verification_note,':',2) END,
      is_completed=p_approved,updated_at=now()
      WHERE organization_id=p_org AND education_level=p_level AND id=p_task AND verification_status=p_expected
        AND student_completed_at IS NULL AND NOT is_deleted;
    IF NOT FOUND THEN RAISE EXCEPTION 'Task changed' USING ERRCODE='PT409'; END IF;
    IF t.task_type='TEST_TARGET' THEN PERFORM set_config('app.test_homework_task_write',coalesce(previous_guard,''),true); END IF;
  ELSIF t.task_type='TEST_TARGET' THEN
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
      jsonb_build_object('direct',direct,'actorName',actor_name,'actorRole','TEACHER','previousValue',jsonb_build_object('verificationStatus',p_expected),
      'newValue',jsonb_build_object('verificationStatus',desired),'note',CASE WHEN p_approved THEN 'Öğretmen ödevi onayladı.' ELSE 'Öğretmen ödev onayını geri aldı.' END));
  IF p_approved AND NOT direct THEN INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
    VALUES('notification-'||gen_random_uuid()::text,p_org,student_user,p_level,t.student_id,p_task,'TASK_COMPLETED','Ödevin Onaylandı',actor_name||', ödevini onayladı.'); END IF;
  RETURN jsonb_build_object('educationLevel',p_level,'id',p_task,'verificationStatus',desired);
END
$function$
;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_create(p_org text, p_actor text, p_level public.education_level, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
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
  book text:=p_input->>'resourceId';
  first_page integer:=(p_input->>'startPage')::integer;
  last_page integer:=(p_input->>'endPage')::integer;
BEGIN
  IF p_level IS NULL OR NOT EXISTS (SELECT 1 FROM education_private.portal_homework_targets(p_org,p_actor,p_level) x
    WHERE x.student_id=student AND x.teacher_id=profile AND x.subject_id=subject) THEN
    RAISE EXCEPTION 'Assignment access required' USING ERRCODE='42501';
  END IF;
  IF p_input->'priorWork'='true'::jsonb THEN
    task_id:='task-prior-'||(p_input->>'requestId')::uuid::text;
    IF task_id IS NULL OR start_day IS NULL OR NOT isfinite(start_day) OR start_day>(now() AT TIME ZONE 'Europe/Istanbul')::date
       OR due_day IS DISTINCT FROM start_day OR kind IS DISTINCT FROM 'FREE_TASK'
       OR questions IS NOT NULL OR minutes IS NOT NULL OR length(coalesce(instruction,''))>500
       OR (book IS NULL AND (instruction IS NULL OR first_page IS NOT NULL OR last_page IS NOT NULL))
       OR (book IS NOT NULL AND (first_page IS NULL OR last_page IS NULL OR first_page<1 OR last_page<first_page)) THEN
      RAISE EXCEPTION 'Invalid prior work' USING ERRCODE='22023';
    END IF;
    IF book IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM education_private.portal_assignment_books(p_org,p_actor,p_level,
        jsonb_build_object('recipientType','STUDENT','recipientId',student,'teacherId',profile,'subjectId',subject)) b
        JOIN public.resources r ON r.id=b.id AND r.organization_id=p_org AND r.education_level=p_level
        WHERE b.id=book AND first_page>=coalesce(b.start_page,1) AND last_page<=coalesce(b.end_page,r.total_pages)) THEN
        RAISE EXCEPTION 'Book or page out of scope' USING ERRCODE='42501';
      END IF;
      kind:='PAGE_TARGET';
    END IF;
    INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,title,task_date,due_date,
      task_type,resource_id,start_page,end_page,status,assignment_kind,is_completed,verification_status,
      verified_by,teacher_verified_at,verification_note,is_deleted)
    VALUES(task_id,p_org,p_level,student,profile,subject,instruction,start_day,start_day,
      kind,book,first_page,last_page,'COMPLETED','INDIVIDUAL',true,'VERIFIED',p_actor,now(),'DIRECT_074:PLANNED',false)
    ON CONFLICT (id) DO NOTHING RETURNING id INTO created;
    IF created IS NULL THEN
      IF NOT EXISTS (SELECT 1 FROM public.tasks t WHERE t.id=task_id AND t.organization_id=p_org AND t.education_level=p_level
        AND t.student_id=student AND t.teacher_id=profile AND t.subject_id=subject AND NOT t.is_deleted
        AND t.task_type=kind AND t.task_date=start_day AND t.due_date=start_day AND t.title IS NOT DISTINCT FROM instruction
        AND t.resource_id IS NOT DISTINCT FROM book AND t.start_page IS NOT DISTINCT FROM first_page
        AND t.end_page IS NOT DISTINCT FROM last_page AND t.verification_status='VERIFIED' AND t.verified_by=p_actor)
      THEN RAISE EXCEPTION 'Prior work conflict' USING ERRCODE='PT409'; END IF;
    ELSE
      INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
        SELECT p_org,p_actor,'TASK_VERIFIED','DAILY_TASK',task_id,jsonb_build_object('actorName',u.display_name,
          'actorRole','TEACHER','priorWork',true,'note','Geçmiş çalışma onaylı eklendi.')
        FROM public.users u WHERE u.id=p_actor AND u.organization_id=p_org AND u.is_active AND u.role='TEACHER';
    END IF;
    RETURN jsonb_build_object('educationLevel',p_level,'id',task_id,'replayed',created IS NULL);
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
  IF created IS NOT NULL THEN
    INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
      SELECT 'notification-'||gen_random_uuid()::text,p_org,s.user_id,p_level,s.id,task_id,'NEW_TASK','Yeni ödev','Yeni bir ödevin var.'
      FROM public.students s WHERE s.organization_id=p_org AND s.education_level=p_level AND s.id=student;
  END IF;
  RETURN jsonb_build_object('educationLevel',p_level,'id',task_id,'replayed',created IS NULL);
END;
$function$
;
