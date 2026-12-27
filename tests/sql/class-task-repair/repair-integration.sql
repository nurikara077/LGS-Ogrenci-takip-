CREATE FUNCTION public.test_class_task_repair_global_lock_state()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT pg_catalog.to_jsonb(lock_row)
    FROM public.class_task_repair_global_lock AS lock_row
   WHERE singleton_id
$function$;
REVOKE ALL ON FUNCTION public.test_class_task_repair_global_lock_state() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.test_class_task_repair_global_lock_state() TO service_role;

SET ROLE service_role;

DO $test$
DECLARE
  preview jsonb;
  batch_status text;
  plan jsonb;
  other_plan jsonb;
  deleted_plan jsonb;
  proposed jsonb;
  approved jsonb;
  other_proposed jsonb;
  other_approved jsonb;
  result jsonb;
  batch_result jsonb;
  replay_message text;
  rollback_message text;
  v_plan_id text;
  other_plan_id text;
  plan_hash text;
  other_plan_hash text;
  row_count integer;
  preserved_count integer;
  success_audit_count integer;
  failure_audit_count integer;
  deleted_error text;
  constraint_name text;
  gate_state jsonb;
BEGIN
  IF pg_catalog.to_regprocedure('public.repair_fenomen8b_missing_tasks_atomic(text)') IS NOT NULL THEN
    IF pg_catalog.has_function_privilege(
      'service_role',
      'public.repair_fenomen8b_missing_tasks_atomic(text)',
      'EXECUTE'
    ) THEN
      RAISE EXCEPTION 'The superseded Fenomen-only repair RPC remains executable.';
    END IF;
  END IF;

  PERFORM public.create_class_tasks_atomic(
    'admin-user',
    'org-test',
    'repair-class-general',
    'teacher-test',
    'subject-test',
    'repair-request-general-0001',
    '[{
      "subjectId":"subject-test",
      "resourceId":"resource-test",
      "resourceTopicId":"topic-test",
      "taskDate":"2026-10-25",
      "dueDate":"2026-10-26",
      "taskType":"TOPIC_TARGET",
      "targetQuestionCount":0,
      "targetDurationMinutes":0,
      "startPage":4,
      "endPage":4,
      "description":"Synthetic complete class request"
    }]'::jsonb
  );

  batch_result := public.create_class_tasks_atomic(
    'admin-user',
    'org-test',
    'repair-class-general',
    'teacher-test',
    'subject-test',
    'repair-request-general-0002',
    '[{
      "subjectId":"subject-test",
      "resourceId":"resource-test",
      "resourceTopicId":"topic-test",
      "taskDate":"2026-10-25",
      "dueDate":"2026-10-26",
      "taskType":"TOPIC_TARGET",
      "targetQuestionCount":0,
      "targetDurationMinutes":0,
      "startPage":5,
      "endPage":5,
      "description":"Synthetic subsequently deleted row"
    }]'::jsonb
  );
  UPDATE public.tasks
     SET is_deleted = true
   WHERE id = batch_result #>> '{tasks,0,id}';

  preview := public.preview_class_task_repair('admin-user', 'org-test');
  IF pg_catalog.jsonb_array_length(preview->'batchReports') <> 2
    OR pg_catalog.jsonb_array_length(preview->'automaticRepairCandidates') <> 0
    OR (preview->>'unlinkedTaskRowCountNotClassEvidence')::integer < 1 THEN
    RAISE EXCEPTION 'The read-only preview returned unexpected summary data: %', preview;
  END IF;
  SELECT request_row->>'status'
    INTO batch_status
    FROM pg_catalog.jsonb_array_elements(preview->'batchReports') AS request_row
   WHERE request_row->>'idempotencyKey' = 'repair-request-general-0001';
  IF batch_status <> 'COMPLETE_AT_CREATION' THEN
    RAISE EXCEPTION 'Expected the synthetic atomic request to be complete: %', preview;
  END IF;
  SELECT request_row->>'status'
    INTO batch_status
    FROM pg_catalog.jsonb_array_elements(preview->'batchReports') AS request_row
   WHERE request_row->>'idempotencyKey' = 'repair-request-general-0002';
  IF batch_status <> 'REVIEW_REMOVED_AFTER_SUCCESS' THEN
    RAISE EXCEPTION 'A subsequently deleted batch row must require review: %', preview;
  END IF;
  IF preview #>> '{batchReports,0,assignments,0,recipientIds,0}' IS NULL
    AND preview #>> '{batchReports,1,assignments,0,recipientIds,0}' IS NULL THEN
    RAISE EXCEPTION 'The preview did not include recipient IDs for its request evidence.';
  END IF;
  gate_state := public.test_class_task_repair_global_lock_state();
  IF gate_state->>'consumed_at' IS NOT NULL THEN
    RAISE EXCEPTION 'Read-only preview consumed the global repair lock.';
  END IF;

  plan := pg_catalog.jsonb_build_object(
    'organizationId', 'org-test',
    'classId', 'repair-class-general',
    'teacherId', 'teacher-test',
    'subjectId', 'subject-test',
    'evidence', pg_catalog.jsonb_build_object(
      'type', 'ORIGINAL_ROSTER_EXPORT',
      'reference', 'synthetic://roster-export/general-class',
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
  plan_hash := proposed->>'planHash';
  IF proposed->>'status' <> 'PROPOSED'
    OR proposed->>'expectedMissingCount' <> '1'
    OR pg_catalog.length(plan_hash) <> 64 THEN
    RAISE EXCEPTION 'Plan proposal returned an unexpected result: %', proposed;
  END IF;

  approved := public.approve_class_task_repair_plan(
    'admin-user', 'org-test', v_plan_id, plan_hash
  );
  IF approved->>'status' <> 'APPROVED' THEN
    RAISE EXCEPTION 'Plan approval returned an unexpected result: %', approved;
  END IF;

  other_plan := pg_catalog.jsonb_build_object(
    'organizationId', 'org-test',
    'classId', 'repair-class-general',
    'teacherId', 'teacher-test',
    'subjectId', 'subject-test',
    'evidence', pg_catalog.jsonb_build_object(
      'type', 'ORIGINAL_ROSTER_EXPORT',
      'reference', 'synthetic://roster-export/general-class-second-plan',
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
      'startPage', 8,
      'endPage', 8,
      'title', NULL,
      'missingStudentIds', '["repair-student-3"]'::jsonb
    ))
  );
  other_proposed := public.propose_class_task_repair_plan(
    'admin-user', 'org-test', other_plan
  );
  other_plan_id := other_proposed->>'planId';
  other_plan_hash := other_proposed->>'planHash';
  other_approved := public.approve_class_task_repair_plan(
    'admin-user', 'org-test', other_plan_id, other_plan_hash
  );
  IF other_approved->>'status' <> 'APPROVED' THEN
    RAISE EXCEPTION 'Second synthetic plan approval returned an unexpected result: %', other_approved;
  END IF;

  deleted_plan := pg_catalog.jsonb_set(plan, '{assignments,0,startPage}', '9'::jsonb, true);
  deleted_plan := pg_catalog.jsonb_set(deleted_plan, '{assignments,0,endPage}', '9'::jsonb, true);
  BEGIN
    PERFORM public.propose_class_task_repair_plan('admin-user', 'org-test', deleted_plan);
    RAISE EXCEPTION 'Expected a deleted target assignment to be rejected.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS deleted_error = MESSAGE_TEXT;
    IF deleted_error NOT LIKE '%TASK_REPAIR_DELETED_TARGET%' THEN
      RAISE;
    END IF;
  END;

  PERFORM pg_catalog.set_config('app.class_task_repair_test_fail', 'on', true);
  BEGIN
    BEGIN
      PERFORM public.execute_class_task_repair_plan(
        'admin-user', 'org-test', v_plan_id, plan_hash
      );
      RAISE EXCEPTION 'Expected the synthetic constraint to reject the repair insert.';
    EXCEPTION WHEN check_violation THEN
      GET STACKED DIAGNOSTICS constraint_name = CONSTRAINT_NAME;
      IF constraint_name <> 'test_class_repair_force_rollback' THEN
        RAISE;
      END IF;
    END;

    SELECT pg_catalog.count(*)::integer
      INTO row_count
      FROM public.tasks
     WHERE organization_id = 'org-test'
       AND student_id = 'repair-student-3'
       AND resource_id = 'resource-test'
       AND start_page = 1
       AND end_page = 3
       AND is_deleted = false;
    IF row_count <> 0 THEN
      RAISE EXCEPTION 'Failed execution left % target task rows.', row_count;
    END IF;

    IF NOT EXISTS (
      SELECT 1
        FROM public.class_task_repair_plans
       WHERE id = v_plan_id
         AND status = 'APPROVED'
    ) THEN
      RAISE EXCEPTION 'Failed execution consumed or changed the approved plan.';
    END IF;
    gate_state := public.test_class_task_repair_global_lock_state();
    IF gate_state->>'consumed_at' IS NOT NULL THEN
      RAISE EXCEPTION 'Failed execution consumed the global repair lock.';
    END IF;
  END;

  PERFORM public.record_class_task_repair_failure(
    'admin-user',
    'org-test',
    v_plan_id,
    plan_hash,
    'TASK_REPAIR_INSERT_CONSTRAINT_FAILED'
  );
  PERFORM pg_catalog.set_config('app.class_task_repair_test_fail', 'off', true);

  BEGIN
    BEGIN
      result := public.execute_class_task_repair_plan(
        'admin-user', 'org-test', v_plan_id, plan_hash
      );
      IF result->>'status' <> 'CONSUMED' THEN
        RAISE EXCEPTION 'Execution did not report a consumed plan before rollback.';
      END IF;
      RAISE EXCEPTION USING
        ERRCODE = 'P0001',
        MESSAGE = 'TEST_ROLLBACK_AFTER_SUCCESSFUL_REPAIR';
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
      GET STACKED DIAGNOSTICS rollback_message = MESSAGE_TEXT;
      IF rollback_message <> 'TEST_ROLLBACK_AFTER_SUCCESSFUL_REPAIR' THEN
        RAISE;
      END IF;
    END;

    gate_state := public.test_class_task_repair_global_lock_state();
    IF gate_state->>'consumed_at' IS NOT NULL THEN
      RAISE EXCEPTION 'A rolled-back repair consumed the global one-time lock.';
    END IF;
    IF EXISTS (
      SELECT 1
        FROM public.tasks
       WHERE student_id = 'repair-student-3'
         AND resource_id = 'resource-test'
         AND start_page = 1
         AND end_page = 3
         AND is_deleted = false
    ) THEN
      RAISE EXCEPTION 'A rolled-back repair left a task row.';
    END IF;
    IF NOT EXISTS (
      SELECT 1
        FROM public.class_task_repair_plans
       WHERE id = v_plan_id
         AND status = 'APPROVED'
    ) THEN
      RAISE EXCEPTION 'A rolled-back repair consumed the approved plan.';
    END IF;
  END;

  result := public.execute_class_task_repair_plan(
    'admin-user', 'org-test', v_plan_id, plan_hash
  );
  IF result->>'status' <> 'CONSUMED'
    OR result->>'expectedMissingCount' <> '1'
    OR result->>'insertedCount' <> '1'
    OR result->>'coverageVerified' <> 'true'
    OR pg_catalog.jsonb_array_length(result->'insertedTasks') <> 1 THEN
    RAISE EXCEPTION 'Execution returned an unexpected result: %', result;
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO row_count
    FROM public.students AS student
    CROSS JOIN (VALUES (1, 3)) AS expected(start_page, end_page)
    LEFT JOIN public.tasks AS task
      ON task.organization_id = 'org-test'
     AND task.student_id = student.id
     AND task.teacher_id = 'teacher-test'
     AND task.subject_id = 'subject-test'
     AND task.resource_id = 'resource-test'
     AND task.resource_topic_id = 'topic-test'
     AND task.task_date = DATE '2026-10-25'
     AND task.due_date = DATE '2026-10-26'
     AND task.start_page = expected.start_page
     AND task.end_page = expected.end_page
     AND task.task_type = 'TOPIC_TARGET'
     AND task.is_deleted = false
   WHERE student.class_id = 'repair-class-general'
     AND student.is_active = true
     AND task.id IS NOT NULL;
  IF row_count <> 3 THEN
    RAISE EXCEPTION 'Expected complete post-repair roster coverage, found % of 3.', row_count;
  END IF;

  gate_state := public.test_class_task_repair_global_lock_state();
  IF gate_state->>'consumed_at' IS NULL
    OR gate_state->>'consumed_by' <> 'admin-user'
    OR gate_state->>'consumed_plan_id' <> v_plan_id
    OR gate_state->>'consumed_plan_hash' <> plan_hash THEN
    RAISE EXCEPTION 'Successful repair did not consume the global lock for the verified plan.';
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO preserved_count
    FROM public.class_repair_protected_before AS snapshot
    JOIN public.tasks AS task ON task.id = snapshot.id
   -- The compatibility setup drops only the synthetic assigned_date column.
   WHERE pg_catalog.to_jsonb(task) = CASE
     WHEN pg_catalog.to_jsonb(task) ? 'assigned_date' THEN snapshot.row_data
     ELSE snapshot.row_data - 'assigned_date'
   END;
  IF preserved_count <> 8 THEN
    RAISE EXCEPTION 'Expected all eight pre-existing task rows to remain byte-for-byte unchanged.';
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO success_audit_count
    FROM public.class_task_repair_audit_log AS audit
   WHERE audit.plan_id = v_plan_id
     AND audit.event = 'SUCCEEDED';
  SELECT pg_catalog.count(*)::integer
    INTO failure_audit_count
    FROM public.class_task_repair_audit_log AS audit
   WHERE audit.plan_id = v_plan_id
     AND audit.event = 'FAILED';
  IF success_audit_count <> 1 OR failure_audit_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one success and one failed-attempt audit entry.';
  END IF;

  BEGIN
    PERFORM public.execute_class_task_repair_plan(
      'admin-user', 'org-test', v_plan_id, plan_hash
    );
    RAISE EXCEPTION 'Expected a consumed repair plan to reject a second execution.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS replay_message = MESSAGE_TEXT;
    IF replay_message NOT LIKE '%TASK_REPAIR_ALREADY_USED%' THEN
      RAISE;
    END IF;
  END;

  BEGIN
    PERFORM public.execute_class_task_repair_plan(
      'admin-user', 'org-test', other_plan_id, other_plan_hash
    );
    RAISE EXCEPTION 'Expected a different approved plan to be rejected after global use.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS replay_message = MESSAGE_TEXT;
    IF replay_message NOT LIKE '%TASK_REPAIR_ALREADY_USED%' THEN
      RAISE;
    END IF;
  END;

  BEGIN
    PERFORM public.propose_class_task_repair_plan('admin-user', 'org-test', other_plan);
    RAISE EXCEPTION 'Expected new plan proposals to be rejected after global use.';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS replay_message = MESSAGE_TEXT;
    IF replay_message NOT LIKE '%TASK_REPAIR_ALREADY_USED%' THEN
      RAISE;
    END IF;
  END;

  SELECT pg_catalog.count(*)::integer
    INTO row_count
    FROM public.tasks
   WHERE organization_id = 'org-test'
     AND student_id = 'repair-student-3'
     AND resource_id = 'resource-test'
     AND start_page = 1
     AND end_page = 3
     AND is_deleted = false;
  IF row_count <> 1 THEN
    RAISE EXCEPTION 'A second execution created a duplicate target task.';
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO row_count
    FROM public.tasks
   WHERE organization_id = 'org-test'
     AND resource_id = 'resource-test'
     AND student_id = 'repair-student-3'
     AND start_page = 8
     AND end_page = 8
     AND is_deleted = false;
  IF row_count <> 0 THEN
    RAISE EXCEPTION 'A second plan ran after the global repair lock was consumed.';
  END IF;
END
$test$;

RESET ROLE;
DROP FUNCTION public.test_class_task_repair_global_lock_state();
