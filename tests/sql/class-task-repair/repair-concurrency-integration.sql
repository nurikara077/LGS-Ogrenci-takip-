CREATE EXTENSION IF NOT EXISTS dblink;

CREATE TABLE public.class_task_repair_concurrency_test_plans (
  plan_name text PRIMARY KEY CHECK (plan_name IN ('first', 'second')),
  plan_id text NOT NULL,
  plan_hash text NOT NULL
);

DO $prepare$
DECLARE
  plan jsonb;
  proposed jsonb;
  approved jsonb;
  v_plan_id text;
  v_plan_hash text;
BEGIN
  plan := pg_catalog.jsonb_build_object(
    'organizationId', 'org-test',
    'classId', 'repair-class-general',
    'teacherId', 'teacher-test',
    'subjectId', 'subject-test',
    'evidence', pg_catalog.jsonb_build_object(
      'type', 'ORIGINAL_ROSTER_EXPORT',
      'reference', 'synthetic://roster-export/concurrency-first',
      'verifiedBy', 'admin-user',
      'verifiedAt', '2026-10-24T12:00:00Z'
    ),
    'expectedStudentIds', '["repair-student-1","repair-student-2","repair-student-3"]'::jsonb,
    'assignments', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'resourceId', 'resource-test',
      'resourceTopicId', 'topic-test',
      'taskDate', '2026-10-25',
      'dueDate', '2026-10-26',
      'taskType', 'TOPIC_TARGET',
      'targetQuestionCount', 0,
      'targetDurationMinutes', 0,
      'startPage', 1,
      'endPage', 3,
      'title', NULL,
      'missingStudentIds', '["repair-student-3"]'::jsonb
    ))
  );
  proposed := public.propose_class_task_repair_plan('admin-user', 'org-test', plan);
  v_plan_id := proposed->>'planId';
  v_plan_hash := proposed->>'planHash';
  approved := public.approve_class_task_repair_plan(
    'admin-user', 'org-test', v_plan_id, v_plan_hash
  );
  IF approved->>'status' <> 'APPROVED' THEN
    RAISE EXCEPTION 'First concurrent plan was not approved: %', approved;
  END IF;
  INSERT INTO public.class_task_repair_concurrency_test_plans
    (plan_name, plan_id, plan_hash)
  VALUES ('first', v_plan_id, v_plan_hash);

  plan := pg_catalog.jsonb_set(plan, '{evidence,reference}', '"synthetic://roster-export/concurrency-second"'::jsonb);
  plan := pg_catalog.jsonb_set(plan, '{assignments,0,startPage}', '8'::jsonb);
  plan := pg_catalog.jsonb_set(plan, '{assignments,0,endPage}', '8'::jsonb);
  plan := pg_catalog.jsonb_set(
    plan,
    '{assignments,0,missingStudentIds}',
    '["repair-student-3"]'::jsonb
  );
  proposed := public.propose_class_task_repair_plan('admin-user', 'org-test', plan);
  v_plan_id := proposed->>'planId';
  v_plan_hash := proposed->>'planHash';
  approved := public.approve_class_task_repair_plan(
    'admin-user', 'org-test', v_plan_id, v_plan_hash
  );
  IF approved->>'status' <> 'APPROVED' THEN
    RAISE EXCEPTION 'Second concurrent plan was not approved: %', approved;
  END IF;
  INSERT INTO public.class_task_repair_concurrency_test_plans
    (plan_name, plan_id, plan_hash)
  VALUES ('second', v_plan_id, v_plan_hash);
END
$prepare$;

CREATE FUNCTION public.test_execute_and_hold_repair_lock(p_plan_id text, p_plan_hash text)
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  v_result := public.execute_class_task_repair_plan(
    'admin-user', 'org-test', p_plan_id, p_plan_hash
  );
  PERFORM pg_catalog.pg_sleep(8);
  RETURN v_result->>'status';
END
$function$;

CREATE FUNCTION public.test_execute_and_capture_repair_lockout(p_plan_id text, p_plan_hash text)
RETURNS text
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  PERFORM public.execute_class_task_repair_plan(
    'admin-user', 'org-test', p_plan_id, p_plan_hash
  );
  RETURN 'UNEXPECTED_SUCCESS';
EXCEPTION WHEN OTHERS THEN
  PERFORM public.record_class_task_repair_failure(
    'admin-user',
    'org-test',
    p_plan_id,
    p_plan_hash,
    SQLERRM
  );
  RETURN SQLERRM;
END
$function$;

DO $concurrency_test$
DECLARE
  connection_base text;
  query_text text;
  first_plan public.class_task_repair_concurrency_test_plans%ROWTYPE;
  second_plan public.class_task_repair_concurrency_test_plans%ROWTYPE;
  first_result text;
  second_result text;
  first_sleeping boolean := false;
  second_blocked boolean := false;
  activity_snapshot jsonb;
  loop_index integer;
BEGIN
  SELECT * INTO STRICT first_plan
    FROM public.class_task_repair_concurrency_test_plans
   WHERE plan_name = 'first';
  SELECT * INTO STRICT second_plan
    FROM public.class_task_repair_concurrency_test_plans
   WHERE plan_name = 'second';

  connection_base := pg_catalog.format(
    'host=127.0.0.1 port=%s dbname=%s user=%s',
    pg_catalog.inet_server_port(),
    pg_catalog.current_database(),
    CURRENT_USER
  );
  PERFORM public.dblink_connect(
    'repair_concurrency_a',
    connection_base || ' application_name=repair_concurrency_a'
  );
  PERFORM public.dblink_connect(
    'repair_concurrency_b',
    connection_base || ' application_name=repair_concurrency_b'
  );

  query_text := pg_catalog.format(
    'SELECT public.test_execute_and_hold_repair_lock(%L, %L)',
    first_plan.plan_id,
    first_plan.plan_hash
  );
  IF public.dblink_send_query('repair_concurrency_a', query_text) <> 1 THEN
    RAISE EXCEPTION 'Could not start the first concurrent repair.';
  END IF;

  FOR loop_index IN 1..100 LOOP
    IF EXISTS (
      SELECT 1
        FROM pg_catalog.pg_stat_activity
       WHERE application_name = 'repair_concurrency_a'
         AND state = 'active'
         AND wait_event = 'PgSleep'
    ) THEN
      first_sleeping := true;
      EXIT;
    END IF;
    PERFORM pg_catalog.pg_sleep(0.05);
  END LOOP;
  IF NOT first_sleeping THEN
    RAISE EXCEPTION 'The first repair did not hold its transaction open after success.';
  END IF;

  query_text := pg_catalog.format(
    'SELECT public.test_execute_and_capture_repair_lockout(%L, %L)',
    second_plan.plan_id,
    second_plan.plan_hash
  );
  IF public.dblink_send_query('repair_concurrency_b', query_text) <> 1 THEN
    RAISE EXCEPTION 'Could not start the second concurrent repair.';
  END IF;

  FOR loop_index IN 1..100 LOOP
    IF EXISTS (
      SELECT 1
        FROM pg_catalog.pg_stat_activity
       WHERE application_name = 'repair_concurrency_b'
         AND wait_event_type = 'Lock'
    ) THEN
      second_blocked := true;
      EXIT;
    END IF;
    PERFORM pg_catalog.pg_sleep(0.05);
  END LOOP;
  IF NOT second_blocked THEN
    SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'applicationName', activity.application_name,
      'state', activity.state,
      'waitEventType', activity.wait_event_type,
      'waitEvent', activity.wait_event,
      'query', activity.query
    ))
      INTO activity_snapshot
      FROM pg_catalog.pg_stat_activity AS activity
     WHERE activity.datname = pg_catalog.current_database()
       AND activity.pid <> pg_catalog.pg_backend_pid();
    RAISE EXCEPTION 'The second repair did not block on the global lock: %', activity_snapshot;
  END IF;

  FOR loop_index IN 1..300 LOOP
    EXIT WHEN public.dblink_is_busy('repair_concurrency_a') = 0;
    PERFORM pg_catalog.pg_sleep(0.05);
  END LOOP;
  IF public.dblink_is_busy('repair_concurrency_a') <> 0 THEN
    RAISE EXCEPTION 'The first concurrent repair did not finish in time.';
  END IF;
  SELECT result INTO first_result
    FROM public.dblink_get_result('repair_concurrency_a') AS response(result text);

  FOR loop_index IN 1..100 LOOP
    EXIT WHEN public.dblink_is_busy('repair_concurrency_b') = 0;
    PERFORM pg_catalog.pg_sleep(0.05);
  END LOOP;
  IF public.dblink_is_busy('repair_concurrency_b') <> 0 THEN
    RAISE EXCEPTION 'The second concurrent repair did not resume after the first committed.';
  END IF;
  SELECT result INTO second_result
    FROM public.dblink_get_result('repair_concurrency_b') AS response(result text);

  PERFORM public.dblink_disconnect('repair_concurrency_a');
  PERFORM public.dblink_disconnect('repair_concurrency_b');

  IF first_result <> 'CONSUMED' THEN
    RAISE EXCEPTION 'The first concurrent repair did not succeed: %', first_result;
  END IF;
  IF second_result <> 'TASK_REPAIR_ALREADY_USED' THEN
    RAISE EXCEPTION 'The second concurrent repair was not rejected by the global lock: %', second_result;
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM public.class_task_repair_global_lock
     WHERE singleton_id
       AND consumed_plan_id = first_plan.plan_id
       AND consumed_plan_hash = first_plan.plan_hash
  ) THEN
    RAISE EXCEPTION 'The global lock was not consumed by the first successful plan.';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.tasks
      WHERE resource_id = 'resource-test'
        AND student_id = 'repair-student-3'
       AND start_page = 8
       AND end_page = 8
       AND is_deleted = false
  ) THEN
    RAISE EXCEPTION 'The blocked second plan inserted tasks.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM public.class_task_repair_audit_log
     WHERE plan_id = second_plan.plan_id
       AND event = 'FAILED'
       AND error_code = 'TASK_REPAIR_ALREADY_USED'
  ) THEN
    RAISE EXCEPTION 'The rejected concurrent attempt was not audited.';
  END IF;
END
$concurrency_test$;
