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
