CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.class_task_repair_plans (
  id text PRIMARY KEY DEFAULT ('class-repair-plan-' || pg_catalog.gen_random_uuid()::text),
  organization_id text NOT NULL,
  plan_hash text NOT NULL CHECK (plan_hash ~ '^[0-9a-f]{64}$'),
  plan jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('PROPOSED', 'APPROVED', 'CONSUMED')),
  created_by text NOT NULL,
  approved_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  consumed_at timestamptz,
  CHECK (
    (status = 'PROPOSED' AND approved_by IS NULL AND approved_at IS NULL AND consumed_at IS NULL)
    OR (status = 'APPROVED' AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND consumed_at IS NULL)
    OR (status = 'CONSUMED' AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND consumed_at IS NOT NULL)
  )
);

ALTER TABLE public.class_task_repair_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_task_repair_plans FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.class_task_repair_plans FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.class_task_repair_global_lock (
  singleton_id boolean PRIMARY KEY DEFAULT true CHECK (singleton_id),
  consumed_at timestamptz,
  consumed_by text,
  consumed_plan_id text REFERENCES public.class_task_repair_plans(id),
  consumed_plan_hash text CHECK (consumed_plan_hash IS NULL OR consumed_plan_hash ~ '^[0-9a-f]{64}$'),
  CHECK (
    (consumed_at IS NULL AND consumed_by IS NULL AND consumed_plan_id IS NULL AND consumed_plan_hash IS NULL)
    OR (consumed_at IS NOT NULL AND consumed_by IS NOT NULL AND consumed_plan_id IS NOT NULL AND consumed_plan_hash IS NOT NULL)
  )
);
INSERT INTO public.class_task_repair_global_lock (singleton_id) VALUES (true);

ALTER TABLE public.class_task_repair_global_lock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_task_repair_global_lock FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.class_task_repair_global_lock FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.class_task_repair_audit_log (
  id text PRIMARY KEY DEFAULT ('class-repair-audit-' || pg_catalog.gen_random_uuid()::text),
  organization_id text NOT NULL,
  plan_id text,
  plan_hash text,
  actor_id text NOT NULL,
  event text NOT NULL CHECK (event IN ('PROPOSED', 'APPROVED', 'SUCCEEDED', 'FAILED')),
  error_code text,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (event = 'FAILED' AND error_code IS NOT NULL AND result IS NULL)
    OR (event <> 'FAILED' AND error_code IS NULL AND result IS NOT NULL)
  )
);

ALTER TABLE public.class_task_repair_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_task_repair_audit_log FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.class_task_repair_audit_log FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.preview_class_task_repair(
  p_actor_id text,
  p_organization_id text,
  p_after_task_id text DEFAULT NULL,
  p_limit integer DEFAULT 250
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
DECLARE
  v_batch_reports jsonb;
  v_unlinked_task_count bigint;
  v_unlinked_rows jsonb;
  v_has_more_unlinked boolean;
  v_next_cursor text;
BEGIN
  IF p_actor_id IS NULL OR p_organization_id IS NULL OR NOT EXISTS (
    SELECT 1
      FROM public.users AS u
     WHERE u.id::text = p_actor_id
       AND u.organization_id::text = p_organization_id
       AND u.role = 'ADMIN'
       AND u.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_FORBIDDEN';
  END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 1000
    OR pg_catalog.length(p_after_task_id) > 200 THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_INVALID_PAGE';
  END IF;

  WITH request_rows AS MATERIALIZED (
    SELECT
      r.organization_id,
      r.idempotency_key,
      r.created_at,
      r.response,
      CASE
        WHEN pg_catalog.jsonb_typeof(r.response->'tasks') = 'array'
          THEN r.response->'tasks'
        ELSE '[]'::jsonb
      END AS task_array,
      CASE
        WHEN r.response->>'studentCount' ~ '^[0-9]+$'
          THEN (r.response->>'studentCount')::integer
        ELSE NULL
      END AS reported_student_count,
      CASE
        WHEN r.response->>'createdCount' ~ '^[0-9]+$'
          THEN (r.response->>'createdCount')::integer
        ELSE NULL
      END AS reported_created_count
    FROM public.class_task_assignment_requests AS r
    WHERE r.organization_id::text = p_organization_id
  ),
  task_rows AS MATERIALIZED (
    SELECT
      r.organization_id,
      r.idempotency_key,
      r.created_at,
      r.reported_student_count,
      r.reported_created_count,
      task_row.value AS snapshot,
      NULLIF(task_row.value->>'id', '') AS task_id,
      NULLIF(task_row.value->>'student_id', '') AS student_id,
      NULLIF(task_row.value->>'resource_id', '') AS resource_id,
      NULLIF(task_row.value->>'resource_topic_id', '') AS resource_topic_id,
      NULLIF(task_row.value->>'teacher_id', '') AS teacher_id,
      NULLIF(task_row.value->>'subject_id', '') AS subject_id,
      task_row.value->>'task_date' AS task_date,
      task_row.value->>'due_date' AS due_date,
      task_row.value->>'start_page' AS start_page,
      task_row.value->>'end_page' AS end_page,
      task_row.value->>'task_type' AS task_type,
      task_row.value->>'title' AS title,
      current_task.id AS current_task_id,
      current_task.is_deleted AS current_is_deleted,
      current_task.is_completed AS current_is_completed,
      current_task.verification_status AS current_verification_status,
      (
        current_task.id IS NOT NULL
        AND current_task.student_id::text IS NOT DISTINCT FROM task_row.value->>'student_id'
        AND current_task.teacher_id::text IS NOT DISTINCT FROM task_row.value->>'teacher_id'
        AND current_task.subject_id::text IS NOT DISTINCT FROM task_row.value->>'subject_id'
        AND current_task.resource_id::text IS NOT DISTINCT FROM task_row.value->>'resource_id'
        AND current_task.resource_topic_id::text IS NOT DISTINCT FROM task_row.value->>'resource_topic_id'
        AND current_task.task_date::text IS NOT DISTINCT FROM task_row.value->>'task_date'
        AND current_task.due_date::text IS NOT DISTINCT FROM task_row.value->>'due_date'
        AND current_task.start_page::text IS NOT DISTINCT FROM task_row.value->>'start_page'
        AND current_task.end_page::text IS NOT DISTINCT FROM task_row.value->>'end_page'
        AND current_task.task_type IS NOT DISTINCT FROM task_row.value->>'task_type'
        AND current_task.title IS NOT DISTINCT FROM task_row.value->>'title'
        AND current_task.status IS NOT DISTINCT FROM task_row.value->>'status'
        AND current_task.assigned_date::text IS NOT DISTINCT FROM task_row.value->>'assigned_date'
        AND current_task.weekly_plan_id::text IS NOT DISTINCT FROM task_row.value->>'weekly_plan_id'
        AND current_task.target_question_count::text IS NOT DISTINCT FROM task_row.value->>'target_question_count'
        AND current_task.target_duration_minutes::text IS NOT DISTINCT FROM task_row.value->>'target_duration_minutes'
        AND current_task.is_completed::text IS NOT DISTINCT FROM task_row.value->>'is_completed'
        AND current_task.verification_status IS NOT DISTINCT FROM task_row.value->>'verification_status'
        AND current_task.is_deleted::text IS NOT DISTINCT FROM task_row.value->>'is_deleted'
      ) AS current_row_matches_snapshot,
      current_student.class_id::text AS current_class_id,
      resource.name AS resource_name,
      resource_topic.name AS resource_topic_name
    FROM request_rows AS r
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(r.task_array) AS task_row(value)
    LEFT JOIN public.tasks AS current_task
      ON current_task.id::text = task_row.value->>'id'
     AND current_task.organization_id::text = r.organization_id::text
    LEFT JOIN public.students AS current_student
      ON current_student.id::text = task_row.value->>'student_id'
     AND current_student.organization_id::text = r.organization_id::text
    LEFT JOIN public.resources AS resource
      ON resource.id::text = task_row.value->>'resource_id'
     AND resource.organization_id::text = r.organization_id::text
    LEFT JOIN public.resource_topics AS resource_topic
      ON resource_topic.id::text = task_row.value->>'resource_topic_id'
     AND resource_topic.resource_id::text = task_row.value->>'resource_id'
  ),
  assignment_groups AS MATERIALIZED (
    SELECT
      organization_id,
      idempotency_key,
      resource_id,
      resource_name,
      resource_topic_id,
      resource_topic_name,
      teacher_id,
      subject_id,
      task_date,
      due_date,
      start_page,
      end_page,
      task_type,
      title,
      pg_catalog.count(*)::integer AS snapshot_row_count,
      pg_catalog.count(DISTINCT student_id)::integer AS recipient_count,
      pg_catalog.count(current_task_id)::integer AS current_row_count,
      pg_catalog.count(*) FILTER (
        WHERE current_task_id IS NULL
      )::integer AS missing_row_count,
      pg_catalog.count(*) FILTER (
        WHERE current_is_deleted = true
      )::integer AS soft_deleted_row_count,
      pg_catalog.count(*) FILTER (
        WHERE current_is_completed = true OR current_verification_status = 'VERIFIED'
      )::integer AS protected_row_count,
      pg_catalog.count(*) FILTER (
        WHERE current_task_id IS NOT NULL AND current_row_matches_snapshot = false
      )::integer AS changed_row_count,
      COALESCE(
        pg_catalog.array_agg(DISTINCT student_id ORDER BY student_id)
          FILTER (WHERE student_id IS NOT NULL),
        ARRAY[]::text[]
      ) AS recipient_ids,
      COALESCE(
        pg_catalog.array_agg(task_id ORDER BY task_id)
          FILTER (WHERE current_task_id IS NULL AND task_id IS NOT NULL),
        ARRAY[]::text[]
      ) AS missing_task_ids,
      COALESCE(
        pg_catalog.array_agg(task_id ORDER BY task_id)
          FILTER (WHERE current_is_deleted = true AND task_id IS NOT NULL),
        ARRAY[]::text[]
      ) AS soft_deleted_task_ids,
      COALESCE(
        pg_catalog.array_agg(DISTINCT current_class_id ORDER BY current_class_id)
          FILTER (WHERE current_class_id IS NOT NULL),
        ARRAY[]::text[]
      ) AS current_class_ids
    FROM task_rows
    GROUP BY
      organization_id,
      idempotency_key,
      resource_id,
      resource_name,
      resource_topic_id,
      resource_topic_name,
      teacher_id,
      subject_id,
      task_date,
      due_date,
      start_page,
      end_page,
      task_type,
      title
  ),
  request_stats AS (
    SELECT
      r.organization_id,
      r.idempotency_key,
      r.created_at,
      r.reported_student_count,
      r.reported_created_count,
      pg_catalog.jsonb_array_length(r.task_array)::integer AS snapshot_task_count,
      (
        SELECT pg_catalog.count(*)::integer
        FROM assignment_groups AS ag
        WHERE ag.organization_id = r.organization_id
          AND ag.idempotency_key = r.idempotency_key
      ) AS assignment_count,
      COALESCE(
        (
          SELECT pg_catalog.array_agg(DISTINCT class_id ORDER BY class_id)
          FROM assignment_groups AS ag
          CROSS JOIN LATERAL pg_catalog.unnest(ag.current_class_ids) AS class_id
          WHERE ag.organization_id = r.organization_id
            AND ag.idempotency_key = r.idempotency_key
        ),
        ARRAY[]::text[]
      ) AS current_class_ids
    FROM request_rows AS r
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'idempotencyKey', rs.idempotency_key,
        'createdAt', rs.created_at,
        'reportedStudentCount', rs.reported_student_count,
        'reportedCreatedCount', rs.reported_created_count,
        'snapshotTaskCount', rs.snapshot_task_count,
        'expectedTaskCount',
          CASE
            WHEN rs.reported_student_count IS NOT NULL
              THEN rs.reported_student_count * rs.assignment_count
            ELSE NULL
          END,
        'currentClassIdsOnly', rs.current_class_ids,
        'assignments', COALESCE((
          SELECT pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
              'resourceId', ag.resource_id,
              'resourceName', ag.resource_name,
              'resourceTopicId', ag.resource_topic_id,
              'resourceTopicName', ag.resource_topic_name,
              'teacherId', ag.teacher_id,
              'subjectId', ag.subject_id,
              'taskDate', ag.task_date,
              'dueDate', ag.due_date,
              'startPage', ag.start_page,
              'endPage', ag.end_page,
              'taskType', ag.task_type,
              'title', ag.title,
              'recipientIds', ag.recipient_ids,
              'snapshotRowCount', ag.snapshot_row_count,
              'currentRowCount', ag.current_row_count,
              'missingTaskIds', ag.missing_task_ids,
              'softDeletedTaskIds', ag.soft_deleted_task_ids,
              'protectedRowCount', ag.protected_row_count,
              'changedRowCount', ag.changed_row_count,
              'status',
                CASE
                  WHEN ag.missing_row_count > 0 OR ag.soft_deleted_row_count > 0
                    THEN 'REVIEW_REMOVED_AFTER_SUCCESS'
                  WHEN ag.changed_row_count > 0
                    THEN 'REVIEW_TASK_CHANGED_AFTER_SUCCESS'
                  WHEN rs.reported_student_count IS NULL
                    OR ag.recipient_count <> rs.reported_student_count
                    THEN 'REVIEW_LEDGER_INCONSISTENT'
                  ELSE 'PRESENT'
                END
            )
            ORDER BY ag.resource_id, ag.task_date, ag.start_page, ag.end_page, ag.resource_topic_id
          )
          FROM assignment_groups AS ag
          WHERE ag.organization_id = rs.organization_id
            AND ag.idempotency_key = rs.idempotency_key
        ), '[]'::jsonb),
        'status',
          CASE
            WHEN rs.reported_student_count IS NULL
              OR rs.reported_created_count IS NULL
              OR rs.reported_created_count <> rs.snapshot_task_count
              OR rs.snapshot_task_count <> COALESCE(rs.reported_student_count * rs.assignment_count, -1)
              OR EXISTS (
                SELECT 1
                FROM assignment_groups AS ag
                WHERE ag.organization_id = rs.organization_id
                  AND ag.idempotency_key = rs.idempotency_key
                  AND ag.recipient_count <> rs.reported_student_count
              )
              THEN 'REVIEW_LEDGER_INCONSISTENT'
            WHEN EXISTS (
              SELECT 1
              FROM assignment_groups AS ag
              WHERE ag.organization_id = rs.organization_id
                AND ag.idempotency_key = rs.idempotency_key
                AND (
                  ag.missing_row_count > 0
                  OR ag.soft_deleted_row_count > 0
                  OR ag.changed_row_count > 0
                )
            )
              THEN 'REVIEW_REMOVED_AFTER_SUCCESS'
            ELSE 'COMPLETE_AT_CREATION'
          END
      )
      ORDER BY rs.created_at, rs.idempotency_key
    ),
    '[]'::jsonb
  )
  INTO v_batch_reports
  FROM request_stats AS rs;

  SELECT pg_catalog.count(*)::bigint
    INTO v_unlinked_task_count
    FROM public.tasks AS task
   WHERE task.organization_id::text = p_organization_id
     AND NOT EXISTS (
       SELECT 1
         FROM public.class_task_assignment_requests AS request
         CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
           CASE
             WHEN pg_catalog.jsonb_typeof(request.response->'tasks') = 'array'
               THEN request.response->'tasks'
             ELSE '[]'::jsonb
           END
         ) AS recorded(value)
        WHERE request.organization_id::text = p_organization_id
          AND recorded.value->>'id' = task.id::text
     );

  WITH unlinked_tasks AS MATERIALIZED (
    SELECT
      task.id::text AS task_id,
      task.student_id::text AS student_id,
      student.class_id::text AS current_class_id,
      task.teacher_id::text AS teacher_id,
      task.subject_id::text AS subject_id,
      task.resource_id::text AS resource_id,
      resource.name AS resource_name,
      task.resource_topic_id::text AS resource_topic_id,
      resource_topic.name AS resource_topic_name,
      task.task_date,
      task.due_date,
      task.start_page,
      task.end_page,
      task.task_type,
      task.status,
      task.is_completed,
      task.verification_status,
      task.is_deleted
    FROM public.tasks AS task
    LEFT JOIN public.students AS student
      ON student.id = task.student_id
     AND student.organization_id::text = p_organization_id
    LEFT JOIN public.resources AS resource
      ON resource.id = task.resource_id
     AND resource.organization_id::text = p_organization_id
    LEFT JOIN public.resource_topics AS resource_topic
      ON resource_topic.id = task.resource_topic_id
     AND resource_topic.resource_id = task.resource_id
     AND resource_topic.organization_id::text = p_organization_id
    WHERE task.organization_id::text = p_organization_id
      AND NOT EXISTS (
        SELECT 1
          FROM public.class_task_assignment_requests AS request
          CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
            CASE
              WHEN pg_catalog.jsonb_typeof(request.response->'tasks') = 'array'
                THEN request.response->'tasks'
              ELSE '[]'::jsonb
            END
          ) AS recorded(value)
         WHERE request.organization_id::text = p_organization_id
           AND recorded.value->>'id' = task.id::text
      )
      AND (p_after_task_id IS NULL OR task.id::text > p_after_task_id)
    ORDER BY task.id::text
    LIMIT p_limit + 1
  ),
  page_rows AS (
    SELECT *
      FROM unlinked_tasks
     ORDER BY task_id
     LIMIT p_limit
  )
  SELECT
    COALESCE(
      (
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'taskId', task_id,
            'studentId', student_id,
            'currentClassIdOnly', current_class_id,
            'teacherId', teacher_id,
            'subjectId', subject_id,
            'resourceId', resource_id,
            'resourceName', resource_name,
            'resourceTopicId', resource_topic_id,
            'resourceTopicName', resource_topic_name,
            'taskDate', task_date,
            'dueDate', due_date,
            'startPage', start_page,
            'endPage', end_page,
            'taskType', task_type,
            'status', status,
            'isCompleted', is_completed,
            'verificationStatus', verification_status,
            'isDeleted', is_deleted,
            'classification', 'REVIEW_NO_CLASS_PROVENANCE'
          )
          ORDER BY task_id
        )
        FROM page_rows
      ),
      '[]'::jsonb
    ),
    (SELECT pg_catalog.count(*) > p_limit FROM unlinked_tasks),
    CASE
      WHEN (SELECT pg_catalog.count(*) > p_limit FROM unlinked_tasks)
        THEN (SELECT pg_catalog.max(task_id) FROM page_rows)
      ELSE NULL
    END
  INTO v_unlinked_rows, v_has_more_unlinked, v_next_cursor;

  RETURN pg_catalog.jsonb_build_object(
    'organizationId', p_organization_id,
    'generatedAt', pg_catalog.clock_timestamp(),
    'batchReports', COALESCE(v_batch_reports, '[]'::jsonb),
    'unlinkedTaskRowCountNotClassEvidence', v_unlinked_task_count,
    'unlinkedTaskRows', COALESCE(v_unlinked_rows, '[]'::jsonb),
    'hasMoreUnlinkedTaskRows', COALESCE(v_has_more_unlinked, false),
    'nextCursor', v_next_cursor,
    'legacyInterpretation',
      'Unlinked task rows are not grouped into class distributions. Current class membership and matching dates/pages are not historical proof.',
    'automaticRepairCandidates', '[]'::jsonb
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.assert_class_task_repair_plan(
  p_actor_id text,
  p_organization_id text,
  p_plan jsonb,
  p_lock boolean,
  p_after_insert boolean
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
DECLARE
  v_class_id text;
  v_teacher_id text;
  v_subject_id text;
  v_expected_student_ids text[];
  v_actual_student_ids text[];
  v_student_id text;
  v_resource_id text;
  v_bad_count integer;
  v_expected_count integer;
BEGIN
  IF p_actor_id IS NULL OR NOT EXISTS (
    SELECT 1
      FROM public.users AS u
     WHERE u.id::text = p_actor_id
       AND u.organization_id::text = p_organization_id
       AND u.role = 'ADMIN'
       AND u.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_FORBIDDEN';
  END IF;

  IF p_plan IS NULL
    OR pg_catalog.jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
    OR p_plan->>'organizationId' IS DISTINCT FROM p_organization_id
    OR NULLIF(pg_catalog.btrim(p_plan->>'classId'), '') IS NULL
    OR NULLIF(pg_catalog.btrim(p_plan->>'teacherId'), '') IS NULL
    OR NULLIF(pg_catalog.btrim(p_plan->>'subjectId'), '') IS NULL
    OR pg_catalog.jsonb_typeof(p_plan->'expectedStudentIds') IS DISTINCT FROM 'array'
    OR pg_catalog.jsonb_array_length(p_plan->'expectedStudentIds') NOT BETWEEN 1 AND 500
    OR pg_catalog.jsonb_typeof(p_plan->'assignments') IS DISTINCT FROM 'array'
    OR pg_catalog.jsonb_array_length(p_plan->'assignments') NOT BETWEEN 1 AND 100
    OR pg_catalog.jsonb_typeof(p_plan->'evidence') IS DISTINCT FROM 'object'
    OR p_plan->'evidence'->>'type' NOT IN (
      'ORIGINAL_ROSTER_EXPORT',
      'ADMIN_REVIEWED_AUDIT',
      'OTHER_VERIFIED_SOURCE'
    )
    OR NULLIF(pg_catalog.btrim(p_plan->'evidence'->>'type'), '') IS NULL
    OR NULLIF(pg_catalog.btrim(p_plan->'evidence'->>'reference'), '') IS NULL
    OR pg_catalog.length(p_plan->'evidence'->>'reference') > 500
    OR p_plan->'evidence'->>'verifiedAt'
      !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[^[:space:]]+(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_INVALID_PLAN';
  END IF;
  IF p_plan->'evidence'->>'verifiedBy' IS DISTINCT FROM p_actor_id THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_EVIDENCE_NOT_ATTESTED';
  END IF;

  v_class_id := p_plan->>'classId';
  v_teacher_id := p_plan->>'teacherId';
  v_subject_id := p_plan->>'subjectId';

  SELECT COALESCE(pg_catalog.array_agg(student_id ORDER BY student_id), ARRAY[]::text[])
    INTO v_expected_student_ids
    FROM (
      SELECT value AS student_id
        FROM pg_catalog.jsonb_array_elements_text(p_plan->'expectedStudentIds') AS item(value)
    ) AS expected;
  IF pg_catalog.cardinality(v_expected_student_ids)
    <> (SELECT pg_catalog.count(DISTINCT value)::integer
          FROM pg_catalog.jsonb_array_elements_text(p_plan->'expectedStudentIds') AS item(value))
    OR EXISTS (
      SELECT 1
        FROM pg_catalog.unnest(v_expected_student_ids) AS expected(student_id)
       WHERE NULLIF(pg_catalog.btrim(expected.student_id), '') IS NULL
    ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_INVALID_PLAN';
  END IF;

  IF p_lock THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(p_organization_id || ':' || v_class_id, 1)
    );
    PERFORM 1
      FROM public.classes AS class
     WHERE class.id::text = v_class_id
       AND class.organization_id::text = p_organization_id
       AND class.is_active = true
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_CLASS_CHANGED';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1
      FROM public.classes AS class
     WHERE class.id::text = v_class_id
       AND class.organization_id::text = p_organization_id
       AND class.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_CLASS_CHANGED';
  END IF;

  IF p_lock THEN
    PERFORM 1
      FROM public.subjects AS subject
     WHERE subject.id::text = v_subject_id
       AND subject.organization_id::text = p_organization_id
     FOR SHARE;
    PERFORM 1
      FROM public.teachers AS teacher
      JOIN public.users AS teacher_user
        ON teacher_user.id = teacher.user_id
      JOIN public.teacher_class_relations AS relation
        ON relation.teacher_id = teacher.id
     WHERE teacher.id::text = v_teacher_id
       AND teacher.organization_id::text = p_organization_id
       AND relation.organization_id::text = p_organization_id
       AND relation.class_id::text = v_class_id
       AND relation.subject_id::text = v_subject_id
     FOR SHARE OF teacher, teacher_user, relation;

    FOR v_resource_id IN
      SELECT DISTINCT item."resourceId"
        FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
        CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item("resourceId" text)
       ORDER BY item."resourceId"
    LOOP
      PERFORM 1
        FROM public.resources AS resource
       WHERE resource.id::text = v_resource_id
         AND resource.organization_id::text = p_organization_id
       FOR SHARE;
      PERFORM 1
        FROM public.teacher_resource_assignments AS teacher_resource
       WHERE teacher_resource.organization_id::text = p_organization_id
         AND teacher_resource.teacher_id::text = v_teacher_id
         AND teacher_resource.resource_id::text = v_resource_id
       FOR SHARE;
      PERFORM 1
        FROM public.class_resource_assignments AS class_resource
       WHERE class_resource.organization_id::text = p_organization_id
         AND class_resource.class_id::text = v_class_id
         AND class_resource.resource_id::text = v_resource_id
       FOR SHARE;
      PERFORM 1
        FROM public.student_resource_assignments AS student_resource
       WHERE student_resource.organization_id::text = p_organization_id
         AND student_resource.resource_id::text = v_resource_id
         AND student_resource.student_id::text = ANY(v_expected_student_ids)
       FOR SHARE;
      PERFORM 1
        FROM public.resource_topics AS topic
        JOIN pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
          ON assignment.value->>'resourceTopicId' = topic.id::text
       WHERE topic.resource_id::text = v_resource_id
         AND topic.organization_id::text = p_organization_id
       FOR SHARE OF topic;
    END LOOP;
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.subjects AS subject
     WHERE subject.id::text = v_subject_id
       AND subject.organization_id::text = p_organization_id
       AND subject.is_active = true
  ) OR NOT EXISTS (
    SELECT 1
      FROM public.teachers AS teacher
      JOIN public.users AS teacher_user
        ON teacher_user.id = teacher.user_id
       AND teacher_user.organization_id::text = p_organization_id
       AND teacher_user.role = 'TEACHER'
       AND teacher_user.is_active = true
      JOIN public.teacher_class_relations AS relation
        ON relation.teacher_id = teacher.id
       AND relation.organization_id::text = p_organization_id
       AND relation.class_id::text = v_class_id
       AND relation.subject_id::text = v_subject_id
       AND relation.is_active = true
     WHERE teacher.id::text = v_teacher_id
       AND teacher.organization_id::text = p_organization_id
       AND teacher.branch_subject_id::text = v_subject_id
       AND teacher.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_AUTHORIZATION_CHANGED';
  END IF;

  IF p_lock THEN
    PERFORM 1
      FROM public.students AS student
      JOIN public.users AS student_user
        ON student_user.id = student.user_id
       AND student_user.organization_id::text = p_organization_id
       AND student_user.role = 'STUDENT'
       AND student_user.is_active = true
     WHERE student.organization_id::text = p_organization_id
       AND student.class_id::text = v_class_id
       AND student.is_active = true
     ORDER BY student.id::text
     FOR UPDATE OF student, student_user;
  END IF;

  SELECT COALESCE(pg_catalog.array_agg(student.id::text ORDER BY student.id::text), ARRAY[]::text[])
    INTO v_actual_student_ids
    FROM public.students AS student
    JOIN public.users AS student_user
      ON student_user.id = student.user_id
     AND student_user.organization_id::text = p_organization_id
     AND student_user.role = 'STUDENT'
     AND student_user.is_active = true
   WHERE student.organization_id::text = p_organization_id
     AND student.class_id::text = v_class_id
     AND student.is_active = true;
  IF v_actual_student_ids IS DISTINCT FROM v_expected_student_ids THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_ROSTER_CHANGED';
  END IF;

  IF p_lock THEN
    FOR v_student_id IN
      SELECT student_id
        FROM pg_catalog.unnest(v_expected_student_ids) AS roster(student_id)
       ORDER BY student_id
    LOOP
      FOR v_resource_id IN
        SELECT DISTINCT item."resourceId"
          FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
          CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item("resourceId" text)
         ORDER BY item."resourceId"
      LOOP
        PERFORM pg_catalog.pg_advisory_xact_lock(
          pg_catalog.hashtextextended(
            pg_catalog.jsonb_build_array(p_organization_id, v_student_id, v_resource_id)::text,
            2
          )
        );
      END LOOP;
    END LOOP;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
      LEFT JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item(
        "resourceId" text,
        "resourceTopicId" text,
        "taskDate" text,
        "dueDate" text,
        "taskType" text,
        "targetQuestionCount" integer,
        "targetDurationMinutes" integer,
        "startPage" integer,
        "endPage" integer,
        "title" text,
        "missingStudentIds" jsonb
      ) ON true
     WHERE NULLIF(pg_catalog.btrim(item."resourceId"), '') IS NULL
        OR NULLIF(pg_catalog.btrim(item."taskDate"), '') IS NULL
        OR item."taskDate" !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        OR (item."dueDate" IS NOT NULL AND item."dueDate" !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
        OR (item."dueDate" IS NOT NULL AND item."dueDate"::date < item."taskDate"::date)
        OR item."taskType" IS NULL
        OR item."taskType" NOT IN (
          'QUESTION_TARGET', 'PAGE_TARGET', 'DURATION_TARGET',
          'PERCENT_TARGET', 'TOPIC_TARGET', 'FREE_TASK'
        )
        OR pg_catalog.jsonb_typeof(item."missingStudentIds") IS DISTINCT FROM 'array'
        OR pg_catalog.jsonb_array_length(item."missingStudentIds") < 1
        OR pg_catalog.jsonb_array_length(item."missingStudentIds")
          >= pg_catalog.cardinality(v_expected_student_ids)
        OR ((item."startPage" IS NULL) <> (item."endPage" IS NULL))
        OR COALESCE(item."startPage", 0) < 0
        OR COALESCE(item."endPage", 0) < 0
        OR (item."startPage" IS NOT NULL AND item."endPage" < item."startPage")
        OR (
          COALESCE(item."targetQuestionCount", 0) <= 0
          AND COALESCE(item."targetDurationMinutes", 0) <= 0
          AND NOT (
            item."startPage" > 0
            AND item."endPage" >= item."startPage"
          )
          AND NOT (
            item."taskType" = 'FREE_TASK'
            AND NULLIF(pg_catalog.btrim(item."title"), '') IS NOT NULL
          )
        )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_INVALID_ASSIGNMENT';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
      CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item(
        "resourceId" text,
        "resourceTopicId" text,
        "startPage" integer,
        "endPage" integer
      )
      LEFT JOIN public.resources AS resource
        ON resource.id::text = item."resourceId"
       AND resource.organization_id::text = p_organization_id
       AND resource.subject_id::text = v_subject_id
       AND resource.is_archived = false
       AND resource.is_deleted = false
     WHERE resource.id IS NULL
        OR (
          item."resourceTopicId" IS NOT NULL
          AND NOT EXISTS (
            SELECT 1
              FROM public.resource_topics AS topic
             WHERE topic.id::text = item."resourceTopicId"
               AND topic.resource_id::text = item."resourceId"
               AND topic.organization_id::text = p_organization_id
               AND (
                 item."startPage" IS NULL
                 OR (
                   topic.start_page IS NOT NULL
                   AND topic.end_page IS NOT NULL
                   AND item."startPage" >= topic.start_page
                   AND item."endPage" <= topic.end_page
                 )
               )
          )
        )
        OR NOT EXISTS (
          SELECT 1
            FROM public.teacher_resource_assignments AS teacher_resource
           WHERE teacher_resource.organization_id::text = p_organization_id
             AND teacher_resource.teacher_id::text = v_teacher_id
             AND teacher_resource.resource_id::text = item."resourceId"
             AND teacher_resource.is_active = true
        )
        OR (
          NOT EXISTS (
            SELECT 1
              FROM public.class_resource_assignments AS class_resource
             WHERE class_resource.organization_id::text = p_organization_id
               AND class_resource.class_id::text = v_class_id
               AND class_resource.resource_id::text = item."resourceId"
               AND class_resource.is_active = true
          )
          AND EXISTS (
            SELECT 1
              FROM pg_catalog.unnest(v_expected_student_ids) AS expected(student_id)
             WHERE NOT EXISTS (
               SELECT 1
                 FROM public.student_resource_assignments AS student_resource
                WHERE student_resource.organization_id::text = p_organization_id
                  AND student_resource.student_id::text = expected.student_id
                  AND student_resource.resource_id::text = item."resourceId"
                  AND student_resource.is_active = true
             )
          )
        )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_RESOURCE_MAPPING_CHANGED';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
      CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item(
        "resourceId" text,
        "missingStudentIds" jsonb
      )
      CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(item."missingStudentIds") AS missing(student_id)
     WHERE NULLIF(pg_catalog.btrim(missing.student_id), '') IS NULL
        OR NOT (missing.student_id = ANY(v_expected_student_ids))
  ) OR EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_array_elements(p_plan->'assignments')
           WITH ORDINALITY AS assignment(value, position)
      CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item(
        "resourceId" text,
        "missingStudentIds" jsonb
      )
      CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(item."missingStudentIds") AS missing(student_id)
     GROUP BY assignment.position
    HAVING pg_catalog.count(*) <> pg_catalog.count(DISTINCT missing.student_id)
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_INVALID_PLAN';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') WITH ORDINALITY AS first_assignment(value, position)
      JOIN pg_catalog.jsonb_array_elements(p_plan->'assignments') WITH ORDINALITY AS second_assignment(value, position)
        ON first_assignment.position < second_assignment.position
      CROSS JOIN LATERAL pg_catalog.jsonb_to_record(first_assignment.value) AS first_item(
        "resourceId" text, "startPage" integer, "endPage" integer
      )
      CROSS JOIN LATERAL pg_catalog.jsonb_to_record(second_assignment.value) AS second_item(
        "resourceId" text, "startPage" integer, "endPage" integer
      )
     WHERE first_item."resourceId" = second_item."resourceId"
       AND first_item."startPage" IS NOT NULL
       AND second_item."startPage" IS NOT NULL
       AND first_item."startPage" <= second_item."endPage"
       AND first_item."endPage" >= second_item."startPage"
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_ASSIGNMENTS_OVERLAP';
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO v_expected_count
    FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
    CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item(
      "resourceId" text,
      "resourceTopicId" text,
      "taskDate" text,
      "dueDate" text,
      "taskType" text,
      "targetQuestionCount" integer,
      "targetDurationMinutes" integer,
      "startPage" integer,
      "endPage" integer,
      "title" text,
      "missingStudentIds" jsonb
    )
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(item."missingStudentIds") AS missing(student_id);
  IF v_expected_count < 1 THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_INVALID_ASSIGNMENT';
  END IF;

  SELECT pg_catalog.count(*)::integer
    INTO v_bad_count
    FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
    CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item(
      "resourceId" text,
      "resourceTopicId" text,
      "taskDate" text,
      "dueDate" text,
      "taskType" text,
      "targetQuestionCount" integer,
      "targetDurationMinutes" integer,
      "startPage" integer,
      "endPage" integer,
      "title" text,
      "missingStudentIds" jsonb
    )
    CROSS JOIN LATERAL pg_catalog.unnest(v_expected_student_ids) AS expected(student_id)
    LEFT JOIN LATERAL (
      SELECT
        pg_catalog.count(*) FILTER (WHERE task.is_deleted = false)::integer AS active_count,
        pg_catalog.count(*) FILTER (WHERE task.is_deleted = true)::integer AS deleted_count
      FROM public.tasks AS task
      WHERE task.organization_id::text = p_organization_id
        AND task.student_id::text = expected.student_id
        AND task.teacher_id::text = v_teacher_id
        AND task.subject_id::text = v_subject_id
        AND task.resource_id::text = item."resourceId"
        AND task.resource_topic_id::text IS NOT DISTINCT FROM item."resourceTopicId"
        AND task.task_date = item."taskDate"::date
        AND task.due_date IS NOT DISTINCT FROM item."dueDate"::date
        AND task.start_page IS NOT DISTINCT FROM item."startPage"
        AND task.end_page IS NOT DISTINCT FROM item."endPage"
        AND task.task_type = item."taskType"
        AND COALESCE(task.target_question_count, 0) = COALESCE(item."targetQuestionCount", 0)
        AND COALESCE(task.target_duration_minutes, 0) = COALESCE(item."targetDurationMinutes", 0)
        AND COALESCE(task.title, '') = COALESCE(item."title", '')
    ) AS matches ON true
   WHERE (
     expected.student_id = ANY(
       ARRAY(
         SELECT pg_catalog.jsonb_array_elements_text(item."missingStudentIds")
       )
     )
     AND (
       (p_after_insert = false AND matches.active_count <> 0)
       OR (p_after_insert = true AND matches.active_count <> 1)
       OR matches.deleted_count <> 0
     )
   ) OR (
     NOT (expected.student_id = ANY(
       ARRAY(
         SELECT pg_catalog.jsonb_array_elements_text(item."missingStudentIds")
       )
     ))
     AND matches.active_count <> 1
   );

  IF v_bad_count <> 0 THEN
    IF EXISTS (
      SELECT 1
        FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
        CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item(
          "resourceId" text,
          "resourceTopicId" text,
          "taskDate" text,
          "dueDate" text,
          "taskType" text,
          "targetQuestionCount" integer,
          "targetDurationMinutes" integer,
          "startPage" integer,
          "endPage" integer,
          "title" text,
          "missingStudentIds" jsonb
        )
        CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(item."missingStudentIds") AS missing(student_id)
        JOIN public.tasks AS deleted_task
          ON deleted_task.organization_id::text = p_organization_id
         AND deleted_task.student_id::text = missing.student_id
         AND deleted_task.resource_id::text = item."resourceId"
         AND deleted_task.task_date = item."taskDate"::date
         AND deleted_task.start_page IS NOT DISTINCT FROM item."startPage"
         AND deleted_task.end_page IS NOT DISTINCT FROM item."endPage"
         AND deleted_task.is_deleted = true
    ) THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_DELETED_TARGET';
    END IF;
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_COVERAGE_CHANGED';
  END IF;

  IF NOT p_after_insert AND EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_array_elements(p_plan->'assignments') AS assignment(value)
      CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS item(
        "resourceId" text, "startPage" integer, "endPage" integer,
        "missingStudentIds" jsonb
      )
      CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(item."missingStudentIds") AS missing(student_id)
      JOIN public.tasks AS task
        ON task.organization_id::text = p_organization_id
       AND task.student_id::text = missing.student_id
       AND task.resource_id::text = item."resourceId"
       AND task.is_deleted = false
       AND task.start_page IS NOT NULL
       AND task.end_page IS NOT NULL
       AND item."startPage" IS NOT NULL
       AND task.start_page <= item."endPage"
       AND task.end_page >= item."startPage"
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_PAGE_CONFLICT';
  END IF;

  RETURN v_expected_count;
END;
$function$;

CREATE OR REPLACE FUNCTION public.propose_class_task_repair_plan(
  p_actor_id text,
  p_organization_id text,
  p_plan jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
DECLARE
  v_global_lock public.class_task_repair_global_lock%ROWTYPE;
  v_plan_id text;
  v_plan_hash text;
  v_expected_count integer;
  v_result jsonb;
BEGIN
  IF p_actor_id IS NULL OR p_organization_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.users AS u
     WHERE u.id::text = p_actor_id
       AND u.organization_id::text = p_organization_id
       AND u.role = 'ADMIN'
       AND u.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_FORBIDDEN';
  END IF;

  SELECT * INTO v_global_lock
    FROM public.class_task_repair_global_lock
   WHERE singleton_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_GLOBAL_LOCK_UNAVAILABLE';
  END IF;
  IF v_global_lock.consumed_at IS NOT NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_ALREADY_USED';
  END IF;

  v_expected_count := public.assert_class_task_repair_plan(
    p_actor_id, p_organization_id, p_plan, false, false
  );
  v_plan_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(p_plan::text, 'UTF8'), 'sha256'),
    'hex'
  );
  INSERT INTO public.class_task_repair_plans (
    organization_id, plan_hash, plan, status, created_by
  )
  VALUES (
    p_organization_id,
    v_plan_hash,
    p_plan,
    'PROPOSED',
    p_actor_id
  )
  RETURNING id INTO v_plan_id;

  v_result := pg_catalog.jsonb_build_object(
    'planId', v_plan_id,
    'planHash', v_plan_hash,
    'status', 'PROPOSED',
    'expectedMissingCount', v_expected_count,
    'evidence', p_plan->'evidence'
  );
  INSERT INTO public.class_task_repair_audit_log (
    organization_id, plan_id, plan_hash, actor_id, event, result
  )
  VALUES (p_organization_id, v_plan_id, v_plan_hash, p_actor_id, 'PROPOSED', v_result);

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.approve_class_task_repair_plan(
  p_actor_id text,
  p_organization_id text,
  p_plan_id text,
  p_plan_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
DECLARE
  v_global_lock public.class_task_repair_global_lock%ROWTYPE;
  v_plan public.class_task_repair_plans%ROWTYPE;
  v_expected_count integer;
  v_result jsonb;
BEGIN
  IF p_actor_id IS NULL OR p_organization_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.users AS u
     WHERE u.id::text = p_actor_id
       AND u.organization_id::text = p_organization_id
       AND u.role = 'ADMIN'
       AND u.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_FORBIDDEN';
  END IF;

  SELECT * INTO v_global_lock
    FROM public.class_task_repair_global_lock
   WHERE singleton_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_GLOBAL_LOCK_UNAVAILABLE';
  END IF;
  IF v_global_lock.consumed_at IS NOT NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_ALREADY_USED';
  END IF;

  SELECT * INTO v_plan
    FROM public.class_task_repair_plans AS plan
   WHERE plan.id = p_plan_id
     AND plan.organization_id::text = p_organization_id
   FOR UPDATE;
  IF NOT FOUND OR v_plan.status <> 'PROPOSED' OR v_plan.plan_hash <> p_plan_hash THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_PLAN_STATE_OR_HASH_INVALID';
  END IF;
  IF v_plan.plan_hash <> pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_plan.plan::text, 'UTF8'), 'sha256'),
    'hex'
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_PLAN_INTEGRITY_FAILED';
  END IF;

  v_expected_count := public.assert_class_task_repair_plan(
    p_actor_id, p_organization_id, v_plan.plan, false, false
  );
  UPDATE public.class_task_repair_plans
     SET status = 'APPROVED',
         approved_by = p_actor_id,
         approved_at = pg_catalog.clock_timestamp()
   WHERE id = p_plan_id
     AND organization_id::text = p_organization_id
     AND status = 'PROPOSED';

  v_result := pg_catalog.jsonb_build_object(
    'planId', p_plan_id,
    'planHash', p_plan_hash,
    'status', 'APPROVED',
    'expectedMissingCount', v_expected_count,
    'approvedBy', p_actor_id
  );
  INSERT INTO public.class_task_repair_audit_log (
    organization_id, plan_id, plan_hash, actor_id, event, result
  )
  VALUES (p_organization_id, p_plan_id, p_plan_hash, p_actor_id, 'APPROVED', v_result);
  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.execute_class_task_repair_plan(
  p_actor_id text,
  p_organization_id text,
  p_plan_id text,
  p_plan_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
DECLARE
  v_global_lock public.class_task_repair_global_lock%ROWTYPE;
  v_plan public.class_task_repair_plans%ROWTYPE;
  v_expected_count integer;
  v_inserted_count integer;
  v_inserted_tasks jsonb;
  v_result jsonb;
  v_class_id text;
  v_resource_id text;
  v_student_id text;
BEGIN
  IF p_actor_id IS NULL OR p_organization_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.users AS u
     WHERE u.id::text = p_actor_id
       AND u.organization_id::text = p_organization_id
       AND u.role = 'ADMIN'
       AND u.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_FORBIDDEN';
  END IF;

  SELECT * INTO v_global_lock
    FROM public.class_task_repair_global_lock
   WHERE singleton_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_GLOBAL_LOCK_UNAVAILABLE';
  END IF;
  IF v_global_lock.consumed_at IS NOT NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_ALREADY_USED';
  END IF;

  SELECT * INTO v_plan
    FROM public.class_task_repair_plans AS plan
   WHERE plan.id = p_plan_id
     AND plan.organization_id::text = p_organization_id
   FOR UPDATE;
  IF NOT FOUND OR v_plan.status <> 'APPROVED' OR v_plan.plan_hash <> p_plan_hash THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_PLAN_STATE_OR_HASH_INVALID';
  END IF;
  IF v_plan.plan_hash <> pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(v_plan.plan::text, 'UTF8'), 'sha256'),
    'hex'
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_PLAN_INTEGRITY_FAILED';
  END IF;

  v_expected_count := public.assert_class_task_repair_plan(
    p_actor_id, p_organization_id, v_plan.plan, true, false
  );
  v_class_id := v_plan.plan->>'classId';

  WITH missing_rows AS MATERIALIZED (
    SELECT
      assignment_rows.*,
      missing.student_id
    FROM pg_catalog.jsonb_array_elements(v_plan.plan->'assignments') AS assignment(value)
    CROSS JOIN LATERAL pg_catalog.jsonb_to_record(assignment.value) AS assignment_rows(
      "resourceId" text,
      "resourceTopicId" text,
      "taskDate" text,
      "dueDate" text,
      "taskType" text,
      "targetQuestionCount" integer,
      "targetDurationMinutes" integer,
      "startPage" integer,
      "endPage" integer,
      "title" text,
      "missingStudentIds" jsonb
    )
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements_text(assignment_rows."missingStudentIds")
      AS missing(student_id)
  ),
  inserted AS (
    INSERT INTO public.tasks (
      id,
      organization_id,
      student_id,
      teacher_id,
      subject_id,
      resource_id,
      resource_topic_id,
      task_date,
      start_page,
      end_page,
      due_date,
      status,
      task_type,
      target_question_count,
      target_duration_minutes,
      title,
      is_completed,
      verification_status,
      is_deleted
    )
    SELECT
      'task-' || pg_catalog.gen_random_uuid()::text,
      p_organization_id,
      missing_rows.student_id,
      v_plan.plan->>'teacherId',
      v_plan.plan->>'subjectId',
      missing_rows."resourceId",
      missing_rows."resourceTopicId",
      missing_rows."taskDate"::date,
      missing_rows."startPage",
      missing_rows."endPage",
      missing_rows."dueDate"::date,
      'PLANNED',
      missing_rows."taskType",
      COALESCE(missing_rows."targetQuestionCount", 0),
      COALESCE(missing_rows."targetDurationMinutes", 0),
      missing_rows."title",
      false,
      'PENDING',
      false
    FROM missing_rows
    RETURNING *
  )
  SELECT
    pg_catalog.count(*)::integer,
    COALESCE(
      pg_catalog.jsonb_agg(pg_catalog.to_jsonb(inserted) ORDER BY inserted.student_id, inserted.id),
      '[]'::jsonb
    )
  INTO v_inserted_count, v_inserted_tasks
  FROM inserted;

  IF v_inserted_count <> v_expected_count THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_INSERT_COUNT_MISMATCH';
  END IF;

  PERFORM public.assert_class_task_repair_plan(
    p_actor_id, p_organization_id, v_plan.plan, false, true
  );

  UPDATE public.class_task_repair_global_lock
     SET consumed_at = pg_catalog.clock_timestamp(),
         consumed_by = p_actor_id,
         consumed_plan_id = p_plan_id,
         consumed_plan_hash = p_plan_hash
   WHERE singleton_id
     AND consumed_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_ALREADY_USED';
  END IF;

  UPDATE public.class_task_repair_plans
     SET status = 'CONSUMED',
         consumed_at = pg_catalog.clock_timestamp()
   WHERE id = p_plan_id
     AND organization_id::text = p_organization_id
     AND status = 'APPROVED';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_PLAN_STATE_OR_HASH_INVALID';
  END IF;

  v_result := pg_catalog.jsonb_build_object(
    'planId', p_plan_id,
    'planHash', p_plan_hash,
    'status', 'CONSUMED',
    'expectedMissingCount', v_expected_count,
    'insertedCount', v_inserted_count,
    'insertedTasks', v_inserted_tasks,
    'coverageVerified', true
  );
  INSERT INTO public.class_task_repair_audit_log (
    organization_id, plan_id, plan_hash, actor_id, event, result
  )
  VALUES (p_organization_id, p_plan_id, p_plan_hash, p_actor_id, 'SUCCEEDED', v_result);
  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_class_task_repair_failure(
  p_actor_id text,
  p_organization_id text,
  p_plan_id text,
  p_plan_hash text,
  p_error_code text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
BEGIN
  IF p_actor_id IS NULL OR p_organization_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.users AS u
     WHERE u.id::text = p_actor_id
       AND u.organization_id::text = p_organization_id
       AND u.role = 'ADMIN'
       AND u.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_FORBIDDEN';
  END IF;
  IF p_error_code IS NULL OR p_error_code !~ '^TASK_REPAIR_[A-Z0-9_]+$' THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_REPAIR_INVALID_AUDIT_CODE';
  END IF;

  INSERT INTO public.class_task_repair_audit_log (
    organization_id, plan_id, plan_hash, actor_id, event, error_code
  )
  VALUES (
    p_organization_id,
    p_plan_id,
    p_plan_hash,
    p_actor_id,
    'FAILED',
    p_error_code
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.preview_class_task_repair(text, text, text, integer)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_class_task_repair_plan(text, text, jsonb, boolean, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.propose_class_task_repair_plan(text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_class_task_repair_plan(text, text, text, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.execute_class_task_repair_plan(text, text, text, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_class_task_repair_failure(text, text, text, text, text)
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.class_task_repair_plans, public.class_task_repair_audit_log TO service_role;
GRANT EXECUTE ON FUNCTION public.preview_class_task_repair(text, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.propose_class_task_repair_plan(text, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_class_task_repair_plan(text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.execute_class_task_repair_plan(text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_class_task_repair_failure(text, text, text, text, text)
  TO service_role;

DO $legacy_repair_rpc$
BEGIN
  IF pg_catalog.to_regprocedure('public.repair_fenomen8b_missing_tasks_atomic(text)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.repair_fenomen8b_missing_tasks_atomic(text) FROM PUBLIC, anon, authenticated, service_role';
  END IF;
END
$legacy_repair_rpc$;
