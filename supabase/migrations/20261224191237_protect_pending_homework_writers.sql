-- 102: staging public helper only. Run as one atomic migration.
DO $protect102$
DECLARE
  previous_attrs jsonb;
  updated_attrs jsonb;
BEGIN
  PERFORM pg_catalog.set_config('search_path','pg_catalog',true);
  PERFORM set_config('lock_timeout','2s',true);
  LOCK TABLE public.tasks IN SHARE ROW EXCLUSIVE MODE NOWAIT;
  IF current_setting('transaction_isolation') <> 'read committed'
     OR EXISTS (SELECT FROM pg_stat_activity WHERE datname=current_database()
       AND pid<>pg_backend_pid() AND backend_type='client backend' AND xact_start IS NOT NULL)
     OR EXISTS (SELECT FROM pg_locks WHERE relation='public.tasks'::regclass AND NOT granted)
  THEN RAISE EXCEPTION '102: require idle staging and read committed'; END IF;
  DECLARE
  scope_name text := 'test_homework_teacher_scope(text,text,text,text,text)';
  helper regprocedure := to_regprocedure('public.' || scope_name);
  alternate regprocedure := to_regprocedure('education_private.' || scope_name);
  current_body text;
BEGIN
  IF helper IS NULL
     OR NOT EXISTS (SELECT FROM pg_proc WHERE oid=helper AND prokind='f'
                    AND prorettype='boolean'::regtype AND NOT proretset) THEN
    RAISE EXCEPTION '074: missing, ambiguous or incompatible teacher scope';
  END IF;
  -- Different grants on the two helpers are intentional. Never change either ACL.
  IF alternate IS NOT NULL THEN
    IF (SELECT count(*) FROM pg_proc p JOIN pg_language l ON l.oid=p.prolang
        WHERE p.oid IN (helper,alternate) AND p.prokind='f' AND l.lanname='sql'
          AND p.prorettype='boolean'::regtype AND NOT p.proretset
          AND p.proargnames=ARRAY['org','actor','teacher','student','subject']
          AND p.provolatile='s' AND NOT p.prosecdef AND NOT p.proisstrict
          AND p.proconfig=ARRAY['search_path=""']
          AND p.proowner=(SELECT proowner FROM pg_proc WHERE oid=helper)
          AND encode(sha256(convert_to(btrim(p.prosrc,E' \n\r\t'),'UTF8')),'hex')='888456ccb4af7e134798ce9b3f26777341ddeee07536c875d60449d6b328c3c3') <> 2 THEN
      RAISE EXCEPTION '074: missing, ambiguous or incompatible teacher scope';
    END IF;
  END IF;
  IF alternate IS NOT NULL OR true THEN
    -- Pin all three bodies before patching or reversing a deployed revision.
    IF EXISTS (
      SELECT FROM (VALUES ('portal_homework_can_approve(text,text,public.education_level,public.tasks)','08f52ba692d052549058e17b70a3818fb7dde04fe7724439e1dff1d342900281','08f52ba692d052549058e17b70a3818fb7dde04fe7724439e1dff1d342900281'),
        ('teacher_homework_approval(text,text,public.education_level,text,text,boolean)','381e8e451a1965c2e1c7182915932ffd572f226e634d0756dad9c8cb2c81490d','381e8e451a1965c2e1c7182915932ffd572f226e634d0756dad9c8cb2c81490d'),
        ('teacher_homework_create(text,text,public.education_level,jsonb)','a507e00c55bbc44d649ea0bbb2c96a2ed91eef19e0f97ea3b557b13cf7fbfc65','a507e00c55bbc44d649ea0bbb2c96a2ed91eef19e0f97ea3b557b13cf7fbfc65')) AS expected(sig,digest,original)
      LEFT JOIN pg_proc p ON p.oid=to_regprocedure('education_private.' || expected.sig)
      WHERE p.oid IS NULL OR NOT p.prosecdef
         OR encode(sha256(convert_to(btrim(p.prosrc,E' \n\r\t'),'UTF8')),'hex')
            NOT IN (expected.digest,expected.original)
    ) THEN
      RAISE EXCEPTION '074: unexpected portal definitions';
    END IF;
  END IF;
  SELECT prosrc INTO current_body FROM pg_proc WHERE oid =
    to_regprocedure('education_private.portal_homework_can_approve(text,text,public.education_level,public.tasks)');
  IF current_body IS NULL OR strpos(current_body,'public.test_homework_teacher_scope(')=0
     OR strpos(current_body,'education_private.test_homework_teacher_scope(')>0
     OR to_regprocedure('education_private.teacher_homework_approval(text,text,public.education_level,text,text,boolean)') IS NULL
     OR to_regprocedure('education_private.teacher_homework_create(text,text,public.education_level,jsonb)') IS NULL THEN
    RAISE EXCEPTION '074: unexpected portal definitions';
  END IF;
  END;
  SELECT jsonb_agg(to_jsonb(p)-'prosrc' ORDER BY p.oid) INTO previous_attrs
  FROM pg_proc p WHERE pronamespace='education_private'::regnamespace
  AND proname IN ('teacher_homework_create','teacher_homework_approval');
  EXECUTE $writers$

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
  -- 101: locked writer
  LOCK TABLE public.tasks IN ROW EXCLUSIVE MODE;
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed'
     OR NOT EXISTS (
       SELECT FROM pg_catalog.pg_proc p
       WHERE p.oid=pg_catalog.to_regprocedure('education_private.teacher_homework_approval(text,text,public.education_level,text,text,boolean)')
         AND pg_catalog.strpos(p.prosrc,'-- 101: locked writer')>0
     ) THEN
    RAISE EXCEPTION 'Homework version changed' USING ERRCODE='PT409';
  END IF;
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
  -- 101: locked writer
  LOCK TABLE public.tasks IN ROW EXCLUSIVE MODE;
  IF pg_catalog.current_setting('transaction_isolation') <> 'read committed'
     OR NOT EXISTS (
       SELECT FROM pg_catalog.pg_proc p
       WHERE p.oid=pg_catalog.to_regprocedure('education_private.teacher_homework_create(text,text,public.education_level,jsonb)')
         AND pg_catalog.strpos(p.prosrc,'-- 101: locked writer')>0
     ) THEN
    RAISE EXCEPTION 'Homework version changed' USING ERRCODE='PT409';
  END IF;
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
$writers$;
  SELECT jsonb_agg(to_jsonb(p)-'prosrc' ORDER BY p.oid) INTO updated_attrs
  FROM pg_proc p WHERE pronamespace='education_private'::regnamespace
  AND proname IN ('teacher_homework_create','teacher_homework_approval');
  IF previous_attrs IS DISTINCT FROM updated_attrs OR
    (SELECT count(*) FROM pg_proc p WHERE pronamespace='education_private'::regnamespace
      AND (proname,encode(sha256(convert_to(btrim(prosrc,E' \n\r\t'),'UTF8')),'hex')) IN (
       ('teacher_homework_approval','eb4e24b202b24e79f3b3b4a0b4ee502ac5902f597cb9323c977d6b4106fa62c0'),
       ('teacher_homework_create','0cc1ec4da0d12cd724a380609f56ca5da6ebddcd4aa84e25f80b5f73e5b3d5f1'))) <> 2
  THEN RAISE EXCEPTION '102: unexpected function metadata or body'; END IF;
  PERFORM pg_stat_clear_snapshot();
  IF EXISTS (SELECT FROM pg_stat_activity WHERE datname=current_database()
       AND pid<>pg_backend_pid() AND backend_type='client backend' AND xact_start IS NOT NULL)
     OR EXISTS (SELECT FROM pg_locks WHERE relation='public.tasks'::regclass AND NOT granted)
  THEN RAISE EXCEPTION '102: concurrent request'; END IF;
END $protect102$;
