CREATE FUNCTION public.test_fail_membership_batch_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.idempotency_key = 'key-membership-rollback' THEN
    RAISE EXCEPTION USING MESSAGE = 'TEST_MEMBERSHIP_BATCH_FAILURE';
  END IF;
  RETURN NEW;
END
$function$;
CREATE TRIGGER test_fail_membership_batch_insert
BEFORE INSERT ON public.class_task_assignment_batches
FOR EACH ROW EXECUTE FUNCTION public.test_fail_membership_batch_insert();

SET ROLE service_role;

DO $test$
DECLARE
  result jsonb;
  batch_id uuid;
  batch_time timestamptz;
  membership_id uuid;
  membership_status text;
  membership_joined_at timestamptz;
  roster jsonb;
  row_count integer;
  error_message text;
  assigned_task_id text;
  episode_count integer;
  partial_result jsonb;
  partial_batch_id uuid;
  partial_task_id text;
  post_join_result jsonb;
  post_join_batch_id uuid;
  post_join_task_id text;
BEGIN
  SELECT id, verification_status, joined_at
    INTO membership_id, membership_status, membership_joined_at
    FROM public.student_class_memberships
   WHERE organization_id = 'org-test'
     AND student_id = 'student-membership-legacy'
     AND class_id = 'class-membership'
     AND left_at IS NULL;
  IF membership_id IS NULL OR membership_status <> 'NEEDS_REVIEW' OR membership_joined_at IS NOT NULL THEN
    RAISE EXCEPTION 'Legacy join date must remain unknown and require review: %, %, %',
      membership_id, membership_status, membership_joined_at;
  END IF;

  INSERT INTO public.tasks (
    id, organization_id, student_id, teacher_id, subject_id, task_date, task_type,
    assignment_kind, is_completed, verification_status, is_deleted
  )
  VALUES (
    'task-membership-preserved', 'org-test', 'student-membership-legacy',
    'teacher-test', 'subject-test', DATE '2026-11-01', 'FREE_TASK', 'INDIVIDUAL', true, 'VERIFIED', false
  ), (
    'task-membership-deleted-preserved', 'org-test', 'student-membership-legacy',
    'teacher-test', 'subject-test', DATE '2026-11-01', 'FREE_TASK', 'INDIVIDUAL', false, 'PENDING', true
  );

  result := public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-membership', 'teacher-test', 'subject-test',
    'key-membership-snapshot',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-11-15","dueDate":"2026-11-22","taskType":"TOPIC_TARGET","startPage":50,"endPage":60}]'::jsonb
  );
  IF result->>'studentCount' <> '1' OR result->>'createdCount' <> '1'
    OR result->>'replayed' <> 'false' OR result->'classAssignmentBatchId' IS NULL THEN
    RAISE EXCEPTION 'Expected one atomic class assignment and a batch snapshot: %', result;
  END IF;
  batch_id := (result->>'classAssignmentBatchId')::uuid;
  assigned_task_id := result->'tasks'->0->>'id';
  SELECT assigned_at, roster_snapshot INTO batch_time, roster
    FROM public.class_task_assignment_batches WHERE id = batch_id;
  IF jsonb_array_length(roster) <> 1
    OR roster->0->>'studentId' <> 'student-membership-legacy'
    OR roster->0->>'joinedAt' IS NOT NULL
    OR roster->0->>'membershipVerificationStatus' <> 'NEEDS_REVIEW' THEN
    RAISE EXCEPTION 'Unknown membership must be represented explicitly in the roster snapshot: %', roster;
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.class_task_prejoin_exemptions
     WHERE organization_id = 'org-test'
       AND student_id = 'student-membership-legacy'
       AND class_assignment_batch_id = batch_id
  ) THEN
    RAISE EXCEPTION 'An unknown legacy join date must not be automatically treated as pre-join.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.tasks
     WHERE id = assigned_task_id
       AND assignment_kind = 'CLASS'
       AND class_assignment_batch_id = batch_id
  ) THEN
    RAISE EXCEPTION 'Class task row was not tagged with its immutable batch.';
  END IF;
  IF (SELECT count(*) FROM public.tasks
       WHERE id IN ('task-membership-preserved', 'task-membership-deleted-preserved')
         AND is_completed = (id = 'task-membership-preserved')
         AND is_deleted = (id = 'task-membership-deleted-preserved')) <> 2 THEN
    RAISE EXCEPTION 'Pre-existing completed or soft-deleted tasks were modified.';
  END IF;

  result := public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-membership', 'teacher-test', 'subject-test',
    'key-membership-snapshot',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-11-15","dueDate":"2026-11-22","taskType":"TOPIC_TARGET","startPage":50,"endPage":60}]'::jsonb
  );
  IF result->>'replayed' <> 'true'
    OR (SELECT count(*) FROM public.class_task_assignment_batches
         WHERE organization_id = 'org-test' AND idempotency_key = 'key-membership-snapshot') <> 1
    OR (SELECT count(*) FROM public.tasks WHERE class_assignment_batch_id = batch_id) <> 1 THEN
    RAISE EXCEPTION 'Idempotent replay must not create another batch or task: %', result;
  END IF;
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-membership', 'teacher-test', 'subject-test',
      'key-membership-overlap',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-11-16","dueDate":"2026-11-23","taskType":"TOPIC_TARGET","startPage":55,"endPage":65}]'::jsonb
    );
    RAISE EXCEPTION 'Expected the existing page-conflict trigger to reject the overlap.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_DUPLICATE' THEN
      RAISE;
    END IF;
  END;
  IF (SELECT count(*) FROM public.tasks WHERE class_assignment_batch_id = batch_id) <> 1
    OR EXISTS (
      SELECT 1 FROM public.class_task_assignment_requests
       WHERE organization_id = 'org-test' AND idempotency_key = 'key-membership-overlap'
    ) THEN
    RAISE EXCEPTION 'Page-conflict failure must not leave partial tasks or an idempotency record.';
  END IF;

  INSERT INTO public.users (id, organization_id, role, is_active)
  VALUES ('account-membership-late', 'org-test', 'STUDENT', true);
  INSERT INTO public.students (id, organization_id, user_id, class_id, is_active)
  VALUES ('student-membership-late', 'org-test', 'account-membership-late', 'class-membership', true);
  IF NOT EXISTS (
    SELECT 1 FROM public.student_class_memberships
     WHERE organization_id = 'org-test'
       AND student_id = 'student-membership-late'
       AND class_id = 'class-membership'
       AND joined_at IS NOT NULL
       AND verification_status = 'VERIFIED'
  ) THEN
    RAISE EXCEPTION 'A new class enrollment must record its start time.';
  END IF;
  SELECT count(*)::integer INTO row_count
    FROM public.class_task_prejoin_exemptions
   WHERE organization_id = 'org-test'
     AND student_id = 'student-membership-late'
     AND class_assignment_batch_id = batch_id;
  IF row_count <> 1 THEN
    RAISE EXCEPTION 'Later joiner should see one virtual exemption, not an inserted task: %', row_count;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.tasks
     WHERE class_assignment_batch_id = batch_id
       AND student_id = 'student-membership-late'
  ) THEN
    RAISE EXCEPTION 'A later joiner must not receive the earlier class task.';
  END IF;

  partial_result := public.create_class_tasks_atomic_for_students(
    'admin-user', 'org-test', 'class-membership', 'teacher-test', 'subject-test',
    'key-membership-partial',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-11-16","dueDate":"2026-11-23","taskType":"TOPIC_TARGET","startPage":50,"endPage":60}]'::jsonb,
    ARRAY['student-membership-late']
  );
  IF partial_result->>'studentCount' <> '1'
    OR partial_result->>'createdCount' <> '1'
    OR partial_result->>'replayed' <> 'false' THEN
    RAISE EXCEPTION 'Partial assignment must create only the selected recipient task: %', partial_result;
  END IF;
  partial_batch_id := (partial_result->>'classAssignmentBatchId')::uuid;
  SELECT task.value->>'id'
    INTO partial_task_id
    FROM pg_catalog.jsonb_array_elements(partial_result->'tasks') AS task(value);
  IF partial_task_id IS NULL
    OR (SELECT count(*) FROM public.tasks WHERE class_assignment_batch_id = partial_batch_id) <> 1
    OR NOT EXISTS (
      SELECT 1
        FROM public.tasks
       WHERE id = partial_task_id
         AND student_id = 'student-membership-late'
         AND assignment_kind = 'CLASS'
         AND class_assignment_batch_id = partial_batch_id
    )
    OR (SELECT count(*) FROM public.tasks WHERE id = assigned_task_id) <> 1 THEN
    RAISE EXCEPTION 'Partial assignment changed an earlier task or wrote an invalid batch snapshot.';
  END IF;
  SELECT roster_snapshot
    INTO roster
    FROM public.class_task_assignment_batches
   WHERE id = partial_batch_id;
  IF pg_catalog.jsonb_array_length(roster) <> 1
    OR roster->0->>'studentId' <> 'student-membership-late' THEN
    RAISE EXCEPTION 'Partial batch snapshot must contain exactly the chosen recipient: %', roster;
  END IF;

  partial_result := public.create_class_tasks_atomic_for_students(
    'admin-user', 'org-test', 'class-membership', 'teacher-test', 'subject-test',
    'key-membership-partial',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-11-16","dueDate":"2026-11-23","taskType":"TOPIC_TARGET","startPage":50,"endPage":60}]'::jsonb,
    ARRAY['student-membership-late']
  );
  IF partial_result->>'replayed' <> 'true'
    OR (SELECT count(*) FROM public.class_task_assignment_batches
         WHERE organization_id = 'org-test' AND idempotency_key = 'key-membership-partial') <> 1
    OR (SELECT count(*) FROM public.tasks WHERE class_assignment_batch_id = partial_batch_id) <> 1 THEN
    RAISE EXCEPTION 'Partial assignment replay must not duplicate tasks or batch rows: %', partial_result;
  END IF;
  BEGIN
    PERFORM public.create_class_tasks_atomic_for_students(
      'admin-user', 'org-test', 'class-membership', 'teacher-test', 'subject-test',
      'key-membership-partial-duplicate',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-11-16","dueDate":"2026-11-23","taskType":"TOPIC_TARGET","startPage":50,"endPage":60}]'::jsonb,
      ARRAY['student-membership-legacy', 'student-membership-late']
    );
    RAISE EXCEPTION 'Expected an existing recipient page conflict to reject the whole request.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_DUPLICATE' THEN
      RAISE;
    END IF;
  END;
  IF (SELECT count(*) FROM public.tasks
       WHERE student_id IN ('student-membership-legacy', 'student-membership-late')
         AND resource_id = 'resource-test'
         AND start_page = 50
         AND end_page = 60) <> 2
    OR EXISTS (
      SELECT 1 FROM public.class_task_assignment_requests
       WHERE organization_id = 'org-test'
         AND idempotency_key = 'key-membership-partial-duplicate'
    ) THEN
    RAISE EXCEPTION 'A mixed-eligibility request must not partially assign remaining students.';
  END IF;

  post_join_result := public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-membership', 'teacher-test', 'subject-test',
    'key-membership-after-join',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-11-16","dueDate":"2026-11-23","taskType":"TOPIC_TARGET","startPage":61,"endPage":70}]'::jsonb
  );
  IF post_join_result->>'studentCount' <> '2'
    OR post_join_result->>'createdCount' <> '2'
    OR post_join_result->>'replayed' <> 'false' THEN
    RAISE EXCEPTION 'Post-join class work must be atomically assigned to the current roster: %', post_join_result;
  END IF;
  post_join_batch_id := (post_join_result->>'classAssignmentBatchId')::uuid;
  SELECT task.value->>'id'
    INTO post_join_task_id
    FROM pg_catalog.jsonb_array_elements(post_join_result->'tasks') AS task(value)
   WHERE task.value->>'student_id' = 'student-membership-late';
  IF post_join_task_id IS NULL OR NOT EXISTS (
    SELECT 1
      FROM public.tasks
     WHERE id = post_join_task_id
       AND student_id = 'student-membership-late'
       AND class_assignment_batch_id = post_join_batch_id
       AND assignment_kind = 'CLASS'
  ) THEN
    RAISE EXCEPTION 'A later joiner must receive new class work through the normal atomic assignment.';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.class_task_prejoin_task_evaluations
     WHERE organization_id = 'org-test'
       AND task_id = post_join_task_id
  ) THEN
    RAISE EXCEPTION 'A post-join class task must not be classified as pre-join exempt.';
  END IF;

  UPDATE public.students
     SET class_id = 'class-membership-next'
   WHERE id = 'student-membership-late';
  SELECT count(*)::integer INTO episode_count
    FROM public.student_class_memberships
   WHERE organization_id = 'org-test'
     AND student_id = 'student-membership-late'
     AND class_id = 'class-membership'
     AND left_at IS NOT NULL;
  IF episode_count <> 1 OR NOT EXISTS (
    SELECT 1 FROM public.student_class_memberships
     WHERE organization_id = 'org-test'
       AND student_id = 'student-membership-late'
       AND class_id = 'class-membership-next'
       AND left_at IS NULL
       AND joined_at IS NOT NULL
       AND verification_status = 'VERIFIED'
  ) THEN
    RAISE EXCEPTION 'Class change must close the former episode and create a new verified episode.';
  END IF;

  PERFORM pg_catalog.pg_sleep(0.02);
  result := public.verify_student_class_membership(
    'admin-user', 'org-test', membership_id, pg_catalog.clock_timestamp(),
    'Synthetic enrollment record verified for test.'
  );
  IF result->>'verification_status' <> 'VERIFIED'
    OR (result->>'joined_at')::timestamptz <= batch_time THEN
    RAISE EXCEPTION 'ADMIN verification should preserve evidence and allow dated review: %', result;
  END IF;
  SELECT count(*)::integer INTO row_count
    FROM public.class_task_prejoin_task_evaluations
   WHERE organization_id = 'org-test'
     AND class_task_prejoin_task_evaluations.task_id = assigned_task_id;
  IF row_count <> 1 THEN
    RAISE EXCEPTION 'Confirmed pre-join task view did not return the assigned task.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.student_class_membership_audit
     WHERE organization_id = 'org-test'
       AND student_id = 'student-membership-legacy'
       AND action = 'JOIN_DATE_VERIFIED'
  ) IS NOT TRUE THEN
    RAISE EXCEPTION 'ADMIN verification must be auditable.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.class_task_prejoin_task_evaluations
     WHERE organization_id = 'org-test'
       AND class_assignment_batch_id = batch_id
       AND student_id = 'student-membership-legacy'
       AND status = 'PRE_JOIN_EXEMPT'
  ) THEN
    RAISE EXCEPTION 'Confirmed pre-join actual task should be classified as exempt.';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.class_task_prejoin_task_evaluations
     WHERE organization_id = 'org-test'
       AND task_id IN ('task-membership-preserved', 'task-membership-deleted-preserved')
  ) THEN
    RAISE EXCEPTION 'Existing individual tasks must not be reclassified as class pre-join exemptions.';
  END IF;
  RAISE NOTICE 'PASS: unknown legacy date, new enrollment, partial recipient assignment, selected-recipient snapshot, duplicate rejection, idempotent replay, post-join assignment, later-join exemption, ADMIN audit, and task preservation.';
END
$test$;

DO $test$
DECLARE
  error_message text;
  task_count integer;
  request_count integer;
  batch_count integer;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-membership-fail', 'teacher-test', 'subject-test',
      'key-membership-rollback',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-11-16","dueDate":"2026-11-23","taskType":"TOPIC_TARGET","startPage":70,"endPage":80}]'::jsonb
    );
    RAISE EXCEPTION 'Expected injected batch insert failure.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TEST_MEMBERSHIP_BATCH_FAILURE' THEN
      RAISE;
    END IF;
  END;

  SELECT count(*)::integer INTO task_count
    FROM public.tasks
   WHERE student_id IN ('student-membership-fail-1', 'student-membership-fail-2')
     AND task_date = DATE '2026-11-16';
  SELECT count(*)::integer INTO request_count
    FROM public.class_task_assignment_requests
   WHERE organization_id = 'org-test' AND idempotency_key = 'key-membership-rollback';
  SELECT count(*)::integer INTO batch_count
    FROM public.class_task_assignment_batches
   WHERE organization_id = 'org-test' AND idempotency_key = 'key-membership-rollback';
  IF task_count <> 0 OR request_count <> 0 OR batch_count <> 0 THEN
    RAISE EXCEPTION 'Failed class assignment left partial data: tasks %, requests %, batches %',
      task_count, request_count, batch_count;
  END IF;
  RAISE NOTICE 'PASS: injected wrapper failure rolled back every task, idempotency row, and batch.';
END
$test$;

RESET ROLE;
DROP TRIGGER test_fail_membership_batch_insert ON public.class_task_assignment_batches;
DROP FUNCTION public.test_fail_membership_batch_insert();
