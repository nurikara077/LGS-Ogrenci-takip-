SET ROLE service_role;

DO $test$
DECLARE
  result jsonb;
  row_count integer;
  defaulted_row_count integer;
BEGIN
  result := public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-success', 'teacher-test', 'subject-test',
    'key-success-20261026-atomic-test',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
  );
  IF result->>'studentCount' <> '19'
    OR result->>'createdCount' <> '19'
    OR result->>'replayed' <> 'false'
    OR jsonb_array_length(result->'tasks') <> 19 THEN
    RAISE EXCEPTION '19-student assignment returned unexpected result: %', result;
  END IF;
  SELECT count(*)::integer INTO row_count
    FROM public.tasks JOIN public.students ON students.id = tasks.student_id
   WHERE students.class_id = 'class-success';
  IF row_count <> 19 THEN
    RAISE EXCEPTION 'Expected exactly 19 rows after assignment; found %', row_count;
  END IF;
  SELECT count(*)::integer INTO defaulted_row_count
    FROM public.tasks
   WHERE organization_id = 'org-test'
     AND student_id IN (SELECT id FROM public.students WHERE class_id = 'class-success')
     AND assigned_date = CURRENT_DATE
     AND status = 'PLANNED'
     AND verification_status = 'PENDING'
     AND is_completed = false
     AND is_deleted = false
     AND created_at IS NOT NULL
     AND updated_at IS NOT NULL;
  IF defaulted_row_count <> 19 THEN
    RAISE EXCEPTION 'Expected 19 migrated rows to use Production defaults/explicit values; found %.', defaulted_row_count;
  END IF;
  RAISE NOTICE 'PASS: 19 active students received 19 task rows; assigned_date and timestamp defaults were applied.';
END
$test$;

DO $test$
DECLARE
  type_name text;
  nullable_value text;
  default_value text;
BEGIN
  SELECT data_type, is_nullable, column_default
    INTO type_name, nullable_value, default_value
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'tasks'
     AND column_name = 'original_task_date';
  IF type_name <> 'date' OR nullable_value <> 'YES' OR default_value IS NOT NULL THEN
    RAISE EXCEPTION 'original_task_date fixture mismatch: type %, nullable %, default %',
      type_name, nullable_value, default_value;
  END IF;
  RAISE NOTICE 'PASS: original_task_date is nullable date with no default.';
END
$test$;

DO $test$
DECLARE
  result jsonb;
  error_message text;
  row_count integer;
BEGIN
  result := public.create_class_tasks_atomic(
    'teacher-user', 'org-test', 'class-teacher-authorized', 'teacher-test', 'subject-test',
    'key-teacher-authorized-20261027-atomic-test',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-27","dueDate":"2026-10-28","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
  );
  IF result->>'studentCount' <> '19' OR result->>'createdCount' <> '19' THEN
    RAISE EXCEPTION 'Authorized teacher assignment did not create exactly 19/19 tasks: %', result;
  END IF;

  UPDATE public.teacher_resource_assignments
     SET is_active = false
   WHERE id = 'resource-assignment-test';
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'teacher-user', 'org-test', 'class-teacher-authorized', 'teacher-test', 'subject-test',
      'key-teacher-authorized-20261027-atomic-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-27","dueDate":"2026-10-28","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
    );
    RAISE EXCEPTION 'Expected revoked resource authorization to block idempotent replay.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE' THEN
      RAISE;
    END IF;
  END;
  UPDATE public.teacher_resource_assignments
     SET is_active = true
   WHERE id = 'resource-assignment-test';

  SELECT count(*)::integer INTO row_count
    FROM public.tasks
   WHERE student_id IN (
     SELECT id FROM public.students WHERE class_id = 'class-teacher-authorized'
   );
  IF row_count <> 19 THEN
    RAISE EXCEPTION 'Authorization failure during replay changed the original 19 rows: %', row_count;
  END IF;
  RAISE NOTICE 'PASS: authorized teacher receives 19/19 tasks; revoked resource permission blocks replay without altering them.';
END
$test$;

DO $test$
DECLARE
  assigned_date_value date;
  status_value text;
  completed_value boolean;
  verification_value text;
  deleted_value boolean;
  created_at_value timestamptz;
  updated_at_value timestamptz;
BEGIN
  INSERT INTO public.tasks (
    id, organization_id, student_id, teacher_id, subject_id, task_date, task_type
  )
  VALUES (
    'task-defaults-check', 'org-test', 'student-success-1',
    'teacher-test', 'subject-test', DATE '2026-10-26', 'TOPIC_TARGET'
  );
  SELECT assigned_date, status, is_completed, verification_status, is_deleted, created_at, updated_at
    INTO assigned_date_value, status_value, completed_value, verification_value,
         deleted_value, created_at_value, updated_at_value
    FROM public.tasks
   WHERE id = 'task-defaults-check';
  IF assigned_date_value <> CURRENT_DATE
    OR status_value <> 'ASSIGNED'
    OR completed_value
    OR verification_value <> 'PENDING'
    OR deleted_value
    OR created_at_value IS NULL
    OR updated_at_value IS NULL THEN
    RAISE EXCEPTION 'Production-compatible task defaults differ: %, %, %, %, %, %, %',
      assigned_date_value, status_value, completed_value, verification_value,
      deleted_value, created_at_value, updated_at_value;
  END IF;
  DELETE FROM public.tasks WHERE id = 'task-defaults-check';
  RAISE NOTICE 'PASS: assigned_date, status, boolean, verification and timestamp defaults match supplied Production metadata.';
END
$test$;

DO $test$
DECLARE
  error_message text;
  row_count integer;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-success', 'teacher-test', 'subject-test',
      'key-success-duplicate-20261026-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
    );
    RAISE EXCEPTION 'Expected a new-key exact duplicate assignment to be rejected.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_DUPLICATE' THEN
      RAISE;
    END IF;
  END;

  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-success', 'teacher-test', 'subject-test',
      'key-success-overlap-20261026-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":25,"endPage":35}]'::jsonb
    );
    RAISE EXCEPTION 'Expected a partially overlapping page assignment to be rejected.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_DUPLICATE' THEN
      RAISE;
    END IF;
  END;

  SELECT count(*)::integer INTO row_count
    FROM public.tasks JOIN public.students ON students.id = tasks.student_id
   WHERE students.class_id = 'class-success';
  IF row_count <> 19 THEN
    RAISE EXCEPTION 'Rejected duplicate/overlap attempts changed the class task count to %.', row_count;
  END IF;
  RAISE NOTICE 'PASS: same-page/new-key and partial-overlap class assignments were rejected without additional rows.';
END
$test$;

DO $test$
DECLARE
  error_message text;
  row_count integer;
  request_count integer;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-rollback', 'teacher-test', 'subject-test',
      'key-rollback-20261026-atomic-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
    );
    RAISE EXCEPTION 'Expected injected insert failure did not occur.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TEST_INJECTED_INSERT_FAILURE' THEN
      RAISE;
    END IF;
  END;
  SELECT count(*)::integer INTO row_count
    FROM public.tasks JOIN public.students ON students.id = tasks.student_id
   WHERE students.class_id = 'class-rollback';
  SELECT count(*)::integer INTO request_count
    FROM public.class_task_assignment_requests
   WHERE idempotency_key = 'key-rollback-20261026-atomic-test';
  IF row_count <> 0 OR request_count <> 0 THEN
    RAISE EXCEPTION 'Rollback left task rows (%) or an idempotency record (%).', row_count, request_count;
  END IF;
  RAISE NOTICE 'PASS: injected mid-insert error rolled back all task rows and idempotency state.';
END
$test$;
DO $test$
DECLARE
  first_result jsonb;
  retry_result jsonb;
  row_count integer;
  error_message text;
BEGIN
  first_result := public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-retry', 'teacher-test', 'subject-test',
    'key-retry-20261026-atomic-test',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
  );
  retry_result := public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-retry', 'teacher-test', 'subject-test',
    'key-retry-20261026-atomic-test',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
  );
  SELECT count(*)::integer INTO row_count
    FROM public.tasks JOIN public.students ON students.id = tasks.student_id
   WHERE students.class_id = 'class-retry';
  IF first_result->>'replayed' <> 'false' OR retry_result->>'replayed' <> 'true'
    OR row_count <> 19 OR retry_result->>'createdCount' <> '19' THEN
    RAISE EXCEPTION 'Idempotent replay failed: %, %, row count %', first_result->>'replayed', retry_result->>'replayed', row_count;
  END IF;

  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-retry', 'teacher-test', 'subject-test',
      'key-retry-20261026-atomic-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":30,"endPage":35}]'::jsonb
    );
    RAISE EXCEPTION 'Expected same-key/different-request conflict was not raised.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_IDEMPOTENCY_CONFLICT' THEN
      RAISE;
    END IF;
  END;

  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-retry', 'teacher-test', 'subject-test',
      'key-retry-new-duplicate-20261026-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
    );
    RAISE EXCEPTION 'Expected new-key duplicate request to be rejected rather than replayed.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_DUPLICATE' THEN
      RAISE;
    END IF;
  END;

  SELECT count(*)::integer INTO row_count
    FROM public.tasks JOIN public.students ON students.id = tasks.student_id
   WHERE students.class_id = 'class-retry';
  IF row_count <> 19 THEN
    RAISE EXCEPTION 'Idempotency and duplicate checks left % rows instead of 19.', row_count;
  END IF;
  RAISE NOTICE 'PASS: same-key/same-request replay returned prior result; changed payload conflicted; new-key duplicate was rejected.';
END
$test$;

DO $test$
DECLARE
  first_result jsonb;
  retry_result jsonb;
  row_count integer;
BEGIN
  first_result := public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-disconnect', 'teacher-test', 'subject-test',
    'key-disconnect-20261026-atomic-test',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
  );
  retry_result := public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-disconnect', 'teacher-test', 'subject-test',
    'key-disconnect-20261026-atomic-test',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
  );
  SELECT count(*)::integer INTO row_count
    FROM public.tasks JOIN public.students ON students.id = tasks.student_id
   WHERE students.class_id = 'class-disconnect';
  IF first_result->>'replayed' <> 'false' OR retry_result->>'replayed' <> 'true' OR row_count <> 19 THEN
    RAISE EXCEPTION 'Lost-response retry duplicated or failed: %, %, row count %', first_result->>'replayed', retry_result->>'replayed', row_count;
  END IF;
  RAISE NOTICE 'PASS: discarded first response followed by retry returned the prior result without duplicates.';
END
$test$;

DO $test$
DECLARE
  error_message text;
  row_count integer;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-cross-private', 'teacher-test', 'subject-test',
      'key-cross-private-20261026-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
    );
    RAISE EXCEPTION 'Expected class assignment to reject a pre-existing private student overlap.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_DUPLICATE' THEN
      RAISE;
    END IF;
  END;

  SELECT count(*)::integer INTO row_count
    FROM public.tasks
   WHERE student_id = 'student-cross-private-1';
  IF row_count <> 1 THEN
    RAISE EXCEPTION 'Class/private conflict rejection changed the existing private task count to %.', row_count;
  END IF;
  RAISE NOTICE 'PASS: class RPC rejected overlapping pages already assigned to one student privately.';
END
$test$;

DO $test$
DECLARE
  error_message text;
  row_count integer;
BEGIN
  PERFORM public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-cross-class', 'teacher-test', 'subject-test',
    'key-cross-class-20261026-test',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
  );

  BEGIN
    INSERT INTO public.tasks (
      id, organization_id, student_id, teacher_id, subject_id, resource_id,
      resource_topic_id, task_date, start_page, end_page, due_date, task_type
    )
    VALUES (
      'task-private-after-class', 'org-test', 'student-cross-class-1',
      'teacher-test', 'subject-test', 'resource-test', 'topic-test',
      DATE '2026-10-26', 20, 24, DATE '2026-10-27', 'TOPIC_TARGET'
    );
    RAISE EXCEPTION 'Expected class assignment to block overlapping private task insert.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_DUPLICATE' THEN
      RAISE;
    END IF;
  END;

  SELECT count(*)::integer INTO row_count
    FROM public.tasks
   WHERE student_id = 'student-cross-class-1'
     AND resource_id = 'resource-test'
     AND is_deleted = false;
  IF row_count <> 1 THEN
    RAISE EXCEPTION 'Rejected private insert changed the existing class task count to %.', row_count;
  END IF;
  RAISE NOTICE 'PASS: a prior class assignment blocks a later overlapping private assignment.';
END
$test$;

DO $test$
DECLARE
  error_message text;
  row_count integer;
  request_count integer;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-cross-self', 'teacher-test', 'subject-test',
      'key-cross-self-20261026-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29},{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":25,"endPage":35}]'::jsonb
    );
    RAISE EXCEPTION 'Expected intra-request page overlap to be rejected.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_DUPLICATE' THEN
      RAISE;
    END IF;
  END;
  SELECT count(*)::integer INTO row_count
    FROM public.tasks
   WHERE student_id IN (SELECT id FROM public.students WHERE class_id = 'class-cross-self');
  SELECT count(*)::integer INTO request_count
    FROM public.class_task_assignment_requests
   WHERE organization_id = 'org-test'
     AND idempotency_key = 'key-cross-self-20261026-test';
  IF row_count <> 0 OR request_count <> 0 THEN
    RAISE EXCEPTION 'Rejected intra-request overlap left % task rows and % request rows.', row_count, request_count;
  END IF;
  RAISE NOTICE 'PASS: overlapping assignments within one class request were rejected before insert (zero rows, not 38).';
END
$test$;

DO $test$
DECLARE
  result jsonb;
  row_count integer;
BEGIN
  result := public.create_class_tasks_atomic(
    'admin-user', 'org-test', 'class-cross-book', 'teacher-test', 'subject-test',
    'key-cross-book-20261026-test',
    '[{"subjectId":"subject-test","resourceId":"resource-test-2","resourceTopicId":"topic-test-2","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
  );
  SELECT count(*)::integer INTO row_count
    FROM public.tasks
   WHERE student_id IN (SELECT id FROM public.students WHERE class_id = 'class-cross-book')
     AND resource_id = 'resource-test-2'
     AND start_page = 8 AND end_page = 29;
  IF result->>'createdCount' <> '19' OR row_count <> 19 THEN
    RAISE EXCEPTION 'Same page numbers in a different resource were unexpectedly blocked.';
  END IF;
  RAISE NOTICE 'PASS: identical page numbers from a different resource were allowed.';
END
$test$;

DO $test$
DECLARE
  error_message text;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'teacher-user', 'org-test', 'class-denied', 'teacher-test', 'subject-test',
      'key-unauthorized-20261026-atomic-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":30,"endPage":35}]'::jsonb
    );
    RAISE EXCEPTION 'Expected unauthorized access error did not occur.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message NOT LIKE '%TASK_ASSIGNMENT_UNAUTHORIZED%' THEN
      RAISE;
    END IF;
  END;
  RAISE NOTICE 'PASS: unauthorized teacher class assignment was rejected.';
END
$test$;

DO $test$
DECLARE
  error_message text;
  row_count integer;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-cross-book', 'teacher-test', 'subject-test',
      'key-unassigned-resource-direct-rpc-20261027-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test-unassigned","resourceTopicId":"topic-test-unassigned","taskDate":"2026-10-27","dueDate":"2026-10-28","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":40,"endPage":45}]'::jsonb
    );
    RAISE EXCEPTION 'Expected direct RPC call with an unassigned resource to be denied.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE' THEN
      RAISE;
    END IF;
  END;

  SELECT count(*)::integer INTO row_count
    FROM public.tasks
   WHERE student_id IN (SELECT id FROM public.students WHERE class_id = 'class-cross-book')
     AND resource_id = 'resource-test-unassigned';
  IF row_count <> 0 THEN
    RAISE EXCEPTION 'Unauthorized resource RPC created % task rows.', row_count;
  END IF;
  RAISE NOTICE 'PASS: direct RPC calls cannot assign a teacher-unassigned resource; no task rows were inserted.';
END
$test$;

DO $test$
DECLARE
  error_message text;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-cross-book', 'teacher-test', 'subject-test',
      'key-cross-organization-resource-20261027-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test-unassigned","resourceTopicId":"topic-test-unassigned","taskDate":"2026-10-27","dueDate":"2026-10-28","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":50,"endPage":55}]'::jsonb
    );
    RAISE EXCEPTION 'Expected a resource assignment from another organization to be denied.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE' THEN
      RAISE;
    END IF;
  END;
  RAISE NOTICE 'PASS: resource assignments from a different organization do not authorize atomic assignment.';
END
$test$;

DO $test$
DECLARE
  error_message text;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'teacher-user', 'org-test', 'class-denied', 'teacher-test', 'subject-test',
      'key-cross-class-authorization-20261027-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-27","dueDate":"2026-10-28","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":60,"endPage":65}]'::jsonb
    );
    RAISE EXCEPTION 'Expected assignment to a class outside the teacher relation to be denied.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message NOT LIKE '%TASK_ASSIGNMENT_UNAUTHORIZED%' THEN
      RAISE;
    END IF;
  END;
  RAISE NOTICE 'PASS: a valid resource assignment does not authorize an unrelated class.';
END
$test$;

DO $test$
DECLARE
  error_message text;
  row_count integer;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-cross-book', 'teacher-other-subject', 'subject-other',
      'key-resource-different-subject-20261027-test',
      '[{"subjectId":"subject-other","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-27","dueDate":"2026-10-28","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":66,"endPage":69}]'::jsonb
    );
    RAISE EXCEPTION 'Expected a resource from a different subject to be denied.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_RESOURCE_INVALID' THEN
      RAISE;
    END IF;
  END;
  SELECT count(*)::integer INTO row_count
    FROM public.tasks
   WHERE student_id IN (SELECT id FROM public.students WHERE class_id = 'class-cross-book')
     AND resource_id = 'resource-test'
     AND start_page = 66;
  IF row_count <> 0 THEN
    RAISE EXCEPTION 'Cross-subject resource request created % task rows.', row_count;
  END IF;
  RAISE NOTICE 'PASS: an active teacher cannot use a resource from a different subject.';
END
$test$;

DO $test$
DECLARE
  error_message text;
  row_count integer;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'admin-user', 'org-test', 'class-cross-book', 'missing-teacher', 'subject-test',
      'key-invalid-teacher-resource-20261027-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-27","dueDate":"2026-10-28","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":70,"endPage":75}]'::jsonb
    );
    RAISE EXCEPTION 'Expected an invalid teacher to be denied.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message NOT LIKE '%TASK_ASSIGNMENT_UNAUTHORIZED%' THEN
      RAISE;
    END IF;
  END;
  SELECT count(*)::integer INTO row_count FROM public.tasks WHERE teacher_id = 'missing-teacher';
  IF row_count <> 0 THEN
    RAISE EXCEPTION 'Invalid teacher produced % task rows.', row_count;
  END IF;
  RAISE NOTICE 'PASS: invalid teacher is rejected before task insertion.';
END
$test$;

DO $test$
DECLARE
  error_message text;
BEGIN
  BEGIN
    PERFORM public.create_class_tasks_atomic(
      'teacher-user', 'org-test', 'class-success', 'teacher-test', 'subject-test',
      'key-wrong-subject-resource-20261027-test',
      '[{"subjectId":"subject-test","resourceId":"resource-test-unassigned","resourceTopicId":"topic-test-unassigned","taskDate":"2026-10-27","dueDate":"2026-10-28","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":80,"endPage":85}]'::jsonb
    );
    RAISE EXCEPTION 'Expected direct RPC call by teacher with an unassigned resource to be denied.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
    IF error_message <> 'TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE' THEN
      RAISE;
    END IF;
  END;
  RAISE NOTICE 'PASS: direct teacher RPC calls enforce teacher-resource authorization.';
END
$test$;
