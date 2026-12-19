SET LOCAL lock_timeout='3s';
DO $$ BEGIN
 IF to_regprocedure('public.education_assessment_rpc(text,text,public.education_level,text,jsonb)') IS NULL OR to_regclass('public.user_education_level_access') IS NULL THEN RAISE EXCEPTION 'Requires staging education schema'; END IF;
END $$;
CREATE FUNCTION public.limit_8a_homework_create(org text, actor text, key text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  actor_role text := public.test_homework_actor_role(org, actor);
  book public.resources;
  teacher public.teachers;
  class text := nullif(input->>'classId', '');
  students text[];
  student text;
  assignment text;
  assignment_value public.tasks.assignment_kind%TYPE;
  task public.tasks;
  tests jsonb;
  snapshots jsonb;
  output jsonb;
  rows jsonb := '[]'::jsonb;
  batch uuid;
  roster jsonb;
  total_questions integer;
  start_day date := (input->>'taskDate')::date;
  due_day date := coalesce((input->>'dueDate')::date, start_day);
  class_key text := 'test-' || md5(actor || ':' || key);
BEGIN
  IF org IS DISTINCT FROM 'kurum-1' OR class IS DISTINCT FROM 'class-8a'
    OR input->>'resourceId' IS DISTINCT FROM 'res-limit-8-fen'
    OR actor_role IS DISTINCT FROM 'TEACHER' THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF start_day IS NULL OR due_day < start_day OR jsonb_typeof(input->'studentIds') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_ASSIGNMENT' USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(DISTINCT v ORDER BY v) INTO students FROM jsonb_array_elements_text(input->'studentIds') v;
  IF cardinality(students) IS NULL OR cardinality(students) NOT BETWEEN 1 AND 100
      OR cardinality(students) <> jsonb_array_length(input->'studentIds')
      OR (class IS NULL AND cardinality(students) <> 1) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_RECIPIENTS' USING ERRCODE = '22023';
  END IF;
  SELECT jsonb_agg(v ORDER BY v->>'resourceTestId') INTO tests FROM jsonb_array_elements(input->'testSelections') v;
  input := input || jsonb_build_object('studentIds', students, 'testSelections', tests);
  output := public.test_homework_request(org, actor, 'create', key, input);
  IF output IS NOT NULL THEN RETURN output || '{"replayed":true}'::jsonb; END IF;

  SELECT * INTO book FROM public.resources r
    WHERE r.organization_id = org AND r.id = input->>'resourceId' AND NOT r.is_archived AND NOT r.is_deleted
    FOR SHARE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.subjects s
      WHERE s.organization_id = org AND s.id = book.subject_id AND s.is_active) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_RESOURCE_UNAVAILABLE' USING ERRCODE = 'PT404';
  END IF;
  SELECT t.* INTO teacher FROM public.teachers t JOIN public.users u
    ON u.id = t.user_id AND u.organization_id = org AND u.role = 'TEACHER' AND u.is_active
    WHERE t.organization_id = org AND t.is_active AND
      ((actor_role = 'TEACHER' AND t.user_id = actor) OR (actor_role = 'ADMIN' AND t.id = input->>'teacherId'));
  IF NOT FOUND THEN RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF class IS NOT NULL AND (NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.organization_id = org AND c.id = class AND c.is_active)
      OR teacher.branch_subject_id <> book.subject_id
      OR (actor_role = 'TEACHER' AND NOT EXISTS (SELECT 1 FROM public.teacher_class_relations l
        WHERE l.organization_id = org AND l.class_id = class AND l.teacher_id = teacher.id AND l.subject_id = book.subject_id AND l.is_active))) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  assignment := CASE WHEN class IS NOT NULL THEN 'CLASS' WHEN input->>'assignmentKind' = 'MAKEUP' THEN 'MAKEUP' ELSE 'INDIVIDUAL' END;
  assignment_value := assignment;
  IF class IS NOT NULL THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(org || ':' || class || ':' || book.id, 1935));
  END IF;
  PERFORM s.id FROM public.students s WHERE s.organization_id = org AND s.id = ANY(students) ORDER BY s.id FOR SHARE;
  FOREACH student IN ARRAY students LOOP
    IF NOT EXISTS (SELECT 1 FROM public.students s
      JOIN public.users u ON u.organization_id = org AND u.id = s.user_id AND u.is_active AND u.role = 'STUDENT'
      WHERE s.organization_id = org AND s.id = student AND s.is_active AND (
        (assignment = 'CLASS' AND s.class_id = class)
        OR (assignment = 'INDIVIDUAL' AND s.class_id IS NULL)
        OR (assignment = 'MAKEUP' AND s.class_id IS NOT NULL))
      AND (EXISTS (SELECT 1 FROM public.student_resource_assignments sa
        WHERE sa.organization_id = org AND sa.student_id = student AND sa.resource_id = book.id AND sa.is_active)
        OR EXISTS (SELECT 1 FROM public.class_resource_assignments ca
        WHERE ca.organization_id = org AND ca.class_id = s.class_id AND ca.resource_id = book.id AND ca.is_active))
    ) OR (actor_role = 'TEACHER' AND NOT public.test_homework_teacher_scope(org, actor, teacher.id, student, book.subject_id)) THEN
      RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
    END IF;
  END LOOP;

  snapshots := public.test_homework_catalog_snapshot(org, book.id, tests);
  IF class IS NOT NULL AND EXISTS (SELECT 1 FROM jsonb_array_elements(snapshots) x
    WHERE x->>'resourceTopicId' = ANY(public.limit_8a_homework_closed_topics(org, class, book.id))) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_TOPIC_CLOSED' USING ERRCODE = 'PT409';
  END IF;
  SELECT sum((v->>'questionCount')::integer) INTO total_questions FROM jsonb_array_elements(snapshots) v;
  IF class IS NOT NULL THEN
    batch := gen_random_uuid();
    SELECT jsonb_agg(jsonb_build_object('studentId', s.id, 'membershipId', m.id, 'joinedAt', m.joined_at,
      'membershipVerificationStatus', coalesce(m.verification_status,'NEEDS_REVIEW')) ORDER BY s.id) INTO roster
      FROM public.students s LEFT JOIN public.student_class_memberships m ON m.organization_id = org
        AND m.class_id = class AND m.student_id = s.id AND m.left_at IS NULL
      WHERE s.organization_id = org AND s.id = ANY(students);
    INSERT INTO public.class_task_assignment_requests (organization_id, idempotency_key, request_hash, response)
      VALUES (org, class_key, md5(input::text), '{}'::jsonb);
    INSERT INTO public.class_task_assignment_batches (id, organization_id, idempotency_key, request_hash,
      class_id, teacher_id, subject_id, assigned_at, roster_snapshot, assignment_snapshot)
    VALUES (batch, org, class_key, md5(input::text), class, teacher.id, book.subject_id, clock_timestamp(), roster,
      jsonb_build_array(jsonb_build_object('taskType','TEST_TARGET','resourceId',book.id,
        'taskDate',start_day,'dueDate',due_day,'description',input->>'description','tests',snapshots)));
  END IF;

  PERFORM set_config('app.test_homework_task_write', 'on', true);
  FOREACH student IN ARRAY students LOOP
    INSERT INTO public.tasks (id, organization_id, student_id, teacher_id, subject_id, resource_id,
      title, task_date, due_date, task_type, status, verification_status, target_question_count,
      target_duration_minutes, assignment_kind, class_assignment_batch_id, is_completed, is_deleted)
    VALUES ('task-' || gen_random_uuid(), org, student, teacher.id, book.subject_id, book.id,
      input->>'description', start_day, due_day, 'TEST_TARGET', 'PLANNED', 'PENDING', total_questions,
      0, assignment_value, batch, false, false) RETURNING * INTO task;
    INSERT INTO public.task_tests (organization_id, task_id, student_id, resource_id, resource_test_id, snapshot, question_count, sort_order)
      SELECT org, task.id, student, book.id, (v->>'resourceTestId')::uuid, v, (v->>'questionCount')::integer, ordinality
      FROM jsonb_array_elements(snapshots) WITH ORDINALITY a(v, ordinality);
    rows := rows || to_jsonb(task);
  END LOOP;
  PERFORM set_config('app.test_homework_task_write', 'off', true);
  output := jsonb_build_object('tasks',rows,'studentCount',cardinality(students),
    'createdCount',cardinality(students),'replayed',false,'classId',class,'classAssignmentBatchId',batch);
  IF class IS NOT NULL THEN
    UPDATE public.class_task_assignment_requests SET response = output
      WHERE organization_id = org AND idempotency_key = class_key;
  END IF;
  UPDATE public.homework_write_requests SET result = output
    WHERE organization_id = org AND actor_id = actor AND operation = 'create' AND request_key = key;
  RETURN output;
END
$function$
;
REVOKE ALL ON FUNCTION public.limit_8a_homework_create FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.limit_8a_homework_create TO service_role;
CREATE FUNCTION public.limit_8a_homework_approval(org text, actor text, task_id text, approved boolean, expected text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  task public.tasks;
  role text := public.test_homework_actor_role(org, actor);
BEGIN
  SELECT * INTO task FROM public.tasks t WHERE t.organization_id = org AND t.id = task_id
    AND t.task_type::text = 'TEST_TARGET' AND NOT t.is_deleted AND org = 'kurum-1' AND t.resource_id = 'res-limit-8-fen'
    AND EXISTS (SELECT 1 FROM public.class_task_assignment_batches b
      WHERE b.organization_id = org AND b.id = t.class_assignment_batch_id AND b.class_id = 'class-8a') FOR UPDATE;
  IF NOT FOUND OR approved IS NULL OR role IS NULL OR role NOT IN ('ADMIN','TEACHER') OR (role = 'TEACHER' AND NOT
      public.test_homework_teacher_scope(org, actor, task.teacher_id, task.student_id, task.subject_id)) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF NOT task.is_completed OR task.verification_note = 'SELF_REPORTED_TEST_HOMEWORK'
    OR task.verification_status::text IS DISTINCT FROM expected
    OR (approved AND expected <> 'PENDING') OR (NOT approved AND expected <> 'VERIFIED')
    OR EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id = org AND e.task_id = task.id)
    OR NOT EXISTS (SELECT 1 FROM public.task_tests a WHERE a.organization_id = org AND a.task_id = task.id
        AND a.origin = 'ASSIGNED' AND a.inactive_at IS NULL)
    OR EXISTS (SELECT 1 FROM public.task_tests a WHERE a.organization_id = org AND a.task_id = task.id
      AND a.origin = 'ASSIGNED' AND a.inactive_at IS NULL AND NOT EXISTS (
        SELECT 1 FROM public.student_test_progress p JOIN public.study_records s
          ON s.organization_id = p.organization_id AND s.id = p.study_record_id AND NOT s.is_deleted
        WHERE p.organization_id = org AND p.task_test_id = a.id AND p.withdrawn_at IS NULL)) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_LOCKED' USING ERRCODE = 'PT409';
  END IF;
  PERFORM set_config('app.test_homework_task_write', 'on', true);
  IF approved THEN
    UPDATE public.tasks SET verification_status = 'VERIFIED', verified_by = actor, teacher_verified_at = now(),
      verification_note = NULL, updated_at = now() WHERE organization_id = org AND id = task.id RETURNING * INTO task;
  ELSE
    UPDATE public.tasks SET verification_status = 'PENDING', verified_by = NULL, teacher_verified_at = NULL,
      verification_note = NULL, updated_at = now() WHERE organization_id = org AND id = task.id RETURNING * INTO task;
  END IF;
  PERFORM set_config('app.test_homework_task_write', 'off', true);
  RETURN to_jsonb(task);
END
$function$
;
REVOKE ALL ON FUNCTION public.limit_8a_homework_approval FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.limit_8a_homework_approval TO service_role;
CREATE FUNCTION public.limit_8a_homework_submit(org text, actor text, key text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  task public.tasks;
  item public.task_tests;
  progress public.student_test_progress;
  submission jsonb;
  entries jsonb;
  quick_completion boolean := coalesce(input->'completeAll' = 'true'::jsonb, false);
  output jsonb;
  submitted_count integer;
  assigned_count integer;
  c integer;
  w integer;
  b integer;
  minutes integer;
  record_id text;
  did_complete boolean;
  next_status public.tasks.status%TYPE;
  now_at timestamptz := statement_timestamp();
  today date := (now_at AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
  SELECT t.* INTO task FROM public.tasks t
    JOIN public.students s ON s.id = t.student_id AND s.organization_id = org AND s.user_id = actor AND s.is_active
    WHERE t.organization_id = org AND t.id = input->>'taskId' AND NOT t.is_deleted AND t.task_type::text = 'TEST_TARGET' AND org = 'kurum-1' AND t.resource_id = 'res-limit-8-fen'
    AND EXISTS (SELECT 1 FROM public.class_task_assignment_batches b
      WHERE b.organization_id = org AND b.id = t.class_assignment_batch_id AND b.class_id = 'class-8a')
    FOR UPDATE OF t;
  IF NOT FOUND OR public.test_homework_actor_role(org, actor) IS DISTINCT FROM 'STUDENT'
      OR EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id = org AND e.task_id = task.id) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF NOT quick_completion AND (jsonb_typeof(input->'entries') IS DISTINCT FROM 'array' OR jsonb_array_length(input->'entries') NOT BETWEEN 1 AND 100
      OR (SELECT count(DISTINCT v->>'taskTestId') FROM jsonb_array_elements(input->'entries') v) <> jsonb_array_length(input->'entries')) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_SUBMISSION' USING ERRCODE = '22023';
  END IF;
  IF quick_completion THEN
    input := jsonb_build_object('taskId', task.id, 'completeAll', true);
  ELSE
    input := input || jsonb_build_object('entries', (
      SELECT jsonb_agg(v ORDER BY v->>'taskTestId') FROM jsonb_array_elements(input->'entries') v));
  END IF;
  output := public.test_homework_request(org, actor, 'submit', key, input);
  IF output IS NOT NULL THEN RETURN output || '{"replayed":true,"newlyCompleted":false}'::jsonb; END IF;
  IF task.verification_status = 'VERIFIED' THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_LOCKED' USING ERRCODE = 'PT409';
  END IF;
  IF quick_completion THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('taskTestId', t.id, 'expectedRevision', coalesce(p.revision, 0))
      ORDER BY t.sort_order), '[]'::jsonb) INTO entries
    FROM public.task_tests t
    LEFT JOIN public.student_test_progress p ON p.organization_id = org AND p.task_test_id = t.id
    LEFT JOIN public.study_records s ON s.organization_id = org AND s.id = p.study_record_id AND NOT s.is_deleted
    WHERE t.organization_id = org AND t.task_id = task.id AND t.origin = 'ASSIGNED' AND t.inactive_at IS NULL
      AND (p.task_test_id IS NULL OR p.withdrawn_at IS NOT NULL
        OR (p.correct_count IS NULL AND s.actual_question_count IS DISTINCT FROM t.question_count));
  ELSE
    entries := input->'entries';
  END IF;
  PERFORM set_config('app.test_homework_task_write', 'on', true);
  FOR submission IN SELECT v FROM jsonb_array_elements(entries) v LOOP
    SELECT * INTO item FROM public.task_tests t WHERE t.organization_id = org AND t.task_id = task.id
      AND t.id::text = submission->>'taskTestId' AND t.origin = 'ASSIGNED' AND t.inactive_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'TEST_HOMEWORK_TEST_NOT_ASSIGNED' USING ERRCODE = '22023'; END IF;
    SELECT * INTO progress FROM public.student_test_progress p WHERE p.organization_id = org AND p.task_test_id = item.id;
    IF coalesce(progress.revision, 0) IS DISTINCT FROM (submission->>'expectedRevision')::integer THEN
      RAISE EXCEPTION 'TEST_HOMEWORK_STALE_PROGRESS' USING ERRCODE = 'PT409';
    END IF;

    IF submission->'withdraw' = 'true'::jsonb THEN
      IF progress.study_record_id IS NULL OR progress.withdrawn_at IS NOT NULL THEN
        RAISE EXCEPTION 'TEST_HOMEWORK_NO_SUBMISSION' USING ERRCODE = 'PT409';
      END IF;
      UPDATE public.study_records SET is_deleted = true, deleted_at = now_at, updated_at = now_at
        WHERE organization_id = org AND id = progress.study_record_id;
      UPDATE public.student_test_progress SET withdrawn_at = now_at, revision = revision + 1
        WHERE organization_id = org AND task_test_id = item.id;
      CONTINUE;
    END IF;

    c := (submission->>'correct')::integer;
    w := (submission->>'incorrect')::integer;
    b := (submission->>'blank')::integer;
    minutes := coalesce((submission->>'minutes')::integer, 0);
    IF minutes NOT BETWEEN 0 AND 1440 OR length(coalesce(submission->>'notes','')) > 2000
      OR (num_nonnulls(c,w,b) <> 0 AND (num_nonnulls(c,w,b) <> 3
        OR least(c,w,b) < 0 OR c::bigint + w + b <> item.question_count)) THEN
      RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_SCORE' USING ERRCODE = '22023';
    END IF;
    record_id := coalesce(progress.study_record_id, 'supabase-study-record-' || gen_random_uuid());
    INSERT INTO public.study_records (id, organization_id, student_id, resource_id, subject_id, task_id,
      studied_on, actual_question_count, duration_minutes, notes, is_deleted)
      VALUES (record_id, org, task.student_id, task.resource_id, task.subject_id, task.id, today,
        CASE WHEN quick_completion THEN item.question_count ELSE coalesce(c+w,0) END, minutes, submission->>'notes', false)
    ON CONFLICT (id) DO UPDATE SET actual_question_count = excluded.actual_question_count,
      duration_minutes = excluded.duration_minutes, notes = excluded.notes, is_deleted = false, deleted_at = NULL,
      studied_on = CASE WHEN study_records.is_deleted THEN excluded.studied_on ELSE study_records.studied_on END,
      updated_at = now_at;
    INSERT INTO public.student_test_progress (organization_id, task_id, student_id, task_test_id, study_record_id,
      correct_count, incorrect_count, blank_count, completed_at)
      VALUES (org, task.id, task.student_id, item.id, record_id, c, w, b, now_at)
    ON CONFLICT (organization_id, task_test_id) DO UPDATE SET correct_count = excluded.correct_count,
      incorrect_count = excluded.incorrect_count, blank_count = excluded.blank_count, withdrawn_at = NULL,
      completed_at = CASE WHEN student_test_progress.withdrawn_at IS NULL
        THEN student_test_progress.completed_at ELSE excluded.completed_at END,
      revision = student_test_progress.revision + 1;
  END LOOP;
  SELECT count(*), count(p.task_test_id) INTO assigned_count, submitted_count FROM public.task_tests t
    LEFT JOIN public.student_test_progress p ON p.organization_id = org AND p.task_test_id = t.id AND p.withdrawn_at IS NULL
    WHERE t.organization_id = org AND t.task_id = task.id AND t.origin = 'ASSIGNED' AND t.inactive_at IS NULL;
  IF quick_completion AND (assigned_count = 0 OR assigned_count <> submitted_count) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_SUBMISSION' USING ERRCODE = '22023';
  END IF;
  did_complete := NOT task.is_completed AND assigned_count > 0 AND assigned_count = submitted_count;
  next_status := CASE WHEN assigned_count = submitted_count AND assigned_count > 0 THEN
      CASE WHEN task.is_completed THEN task.status::text WHEN today > coalesce(task.due_date, task.task_date)
        THEN 'LATE_COMPLETED' ELSE 'COMPLETED' END
      WHEN submitted_count > 0 THEN 'IN_PROGRESS' ELSE 'PLANNED' END;
  UPDATE public.tasks SET is_completed = assigned_count > 0 AND assigned_count = submitted_count,
    status = next_status,
    student_completed_at = CASE WHEN assigned_count > 0 AND assigned_count = submitted_count
      THEN coalesce(task.student_completed_at, now_at) ELSE NULL END,
    verification_status = CASE WHEN quick_completion THEN 'VERIFIED' ELSE 'PENDING' END,
    verification_note = CASE WHEN quick_completion THEN 'SELF_REPORTED_TEST_HOMEWORK' ELSE NULL END,
    verified_by = NULL, teacher_verified_at = NULL, updated_at = now_at
    WHERE organization_id = org AND id = task.id RETURNING * INTO task;
  PERFORM set_config('app.test_homework_task_write', 'off', true);
  output := jsonb_build_object('task', to_jsonb(task), 'tests', public.limit_8a_homework_details(org, ARRAY[task.id]),
    'newlyCompleted', did_complete, 'replayed', false);
  UPDATE public.homework_write_requests SET result = output
    WHERE organization_id = org AND actor_id = actor AND operation = 'submit' AND request_key = key;
  RETURN output;
END
$function$
;
REVOKE ALL ON FUNCTION public.limit_8a_homework_submit FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.limit_8a_homework_submit TO service_role;
CREATE FUNCTION public.limit_8a_homework_details(org text, ids text[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT coalesce(jsonb_agg(t.snapshot || jsonb_build_object(
    'id', t.id, 'taskId', t.task_id, 'origin', t.origin, 'questionCount', t.question_count, 'conversionId', t.conversion_id,
    'progress', CASE WHEN p.task_test_id IS NULL THEN NULL ELSE jsonb_build_object(
      'revision', p.revision, 'studyRecordId', p.study_record_id, 'completedAt', p.completed_at,
      'withdrawn', p.withdrawn_at IS NOT NULL, 'correct', p.correct_count, 'incorrect', p.incorrect_count,
      'blank', p.blank_count, 'source', p.source, 'actualQuestionCount', s.actual_question_count) END)
    ORDER BY t.task_id, t.sort_order), '[]'::jsonb)
  FROM public.task_tests t
  LEFT JOIN public.student_test_progress p ON p.organization_id = t.organization_id AND p.task_test_id = t.id
  LEFT JOIN public.study_records s ON (s.organization_id, s.id) = (p.organization_id, p.study_record_id)
    AND NOT s.is_deleted
  WHERE org = 'kurum-1' AND t.organization_id = org AND t.task_id = ANY(ids) AND t.inactive_at IS NULL
    AND EXISTS (SELECT 1 FROM public.tasks a JOIN public.class_task_assignment_batches b
      ON b.organization_id = a.organization_id AND b.id = a.class_assignment_batch_id
      WHERE a.organization_id = org AND a.id = t.task_id AND a.resource_id = 'res-limit-8-fen'
        AND b.class_id = 'class-8a')
$function$
;
REVOKE ALL ON FUNCTION public.limit_8a_homework_details FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.limit_8a_homework_details TO service_role;
CREATE FUNCTION public.limit_8a_homework_closed_topics(org text, target_class text, book text)
 RETURNS text[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  WITH roster AS MATERIALIZED (
    SELECT s.id
    FROM public.classes c
    JOIN public.students s ON (s.organization_id, s.class_id) = (c.organization_id, c.id)
    JOIN public.users u ON u.organization_id = s.organization_id AND u.id = s.user_id
    WHERE org = 'kurum-1' AND target_class = 'class-8a' AND book = 'res-limit-8-fen'
      AND c.organization_id = org AND c.id = target_class AND c.is_active AND s.is_active AND u.is_active AND u.role = 'STUDENT'
  ), candidates AS MATERIALIZED (
    SELECT t.id, t.resource_topic_id
    FROM public.resource_tests t
    JOIN public.resource_topics q ON (q.organization_id, q.resource_id, q.id)
      = (t.organization_id, t.resource_id, t.resource_topic_id)
    LEFT JOIN public.resource_units u ON (u.organization_id, u.id)
      = (q.organization_id, q.resource_unit_id)
    WHERE t.organization_id = org AND t.resource_id = book AND t.state = 'PUBLISHED'
      AND (u.id IS NULL OR u.archived_at IS NULL)
  ), coverage AS (
    SELECT a.resource_test_id, count(DISTINCT r.id) AS student_count
    FROM roster r
    JOIN public.tasks t ON t.organization_id = org AND t.student_id = r.id
      AND t.resource_id = book AND t.task_type::text = 'TEST_TARGET' AND NOT t.is_deleted
    JOIN public.class_task_assignment_batches b ON (b.organization_id, b.id)
      = (t.organization_id, t.class_assignment_batch_id) AND b.class_id = target_class
    JOIN public.task_tests a ON (a.organization_id, a.task_id) = (t.organization_id, t.id)
      AND a.origin = 'ASSIGNED' AND a.inactive_at IS NULL
    JOIN candidates x ON x.id = a.resource_test_id
    WHERE NOT EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e
      WHERE e.organization_id = org AND e.task_id = t.id)
    GROUP BY a.resource_test_id
  ), roster_size AS (SELECT count(*) AS n FROM roster), closed AS (
    SELECT c.resource_topic_id
    FROM candidates c CROSS JOIN roster_size s
    LEFT JOIN coverage a ON a.resource_test_id = c.id
    WHERE s.n > 0
    GROUP BY c.resource_topic_id, s.n
    HAVING bool_and(coalesce(a.student_count, 0) = s.n)
  )
  SELECT coalesce(array_agg(resource_topic_id ORDER BY resource_topic_id), ARRAY[]::text[]) FROM closed
$function$
;
REVOKE ALL ON FUNCTION public.limit_8a_homework_closed_topics FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.limit_8a_homework_closed_topics TO service_role;

