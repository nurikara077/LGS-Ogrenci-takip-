CREATE OR REPLACE FUNCTION public.update_class_tasks_atomic(
  p_actor_id text,
  p_organization_id text,
  p_assignment_id text,
  p_task_ids text[],
  p_patches jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_teacher_id text;
  v_class_id text;
  v_response jsonb;
  v_expected_ids text[];
  v_requested_ids text[];
  v_seen_ids text[] := ARRAY[]::text[];
  v_patch jsonb;
  v_patch_ids text[];
  v_updates jsonb;
  v_update_row public.tasks;
  v_current_task public.tasks;
  v_task_id text;
  v_target_subject_id text;
  v_target_resource_id text;
  v_target_resource_topic_id text;
  v_has_class_resource boolean;
  v_has_teacher_resource boolean;
  v_task_count integer;
  v_result jsonb;
BEGIN
  IF p_actor_id IS NULL OR p_organization_id IS NULL
    OR p_assignment_id IS NULL OR p_assignment_id = ''
    OR p_task_ids IS NULL OR cardinality(p_task_ids) < 1
    OR p_patches IS NULL OR jsonb_typeof(p_patches) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_patches) < 1 THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_INVALID_UPDATE';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.users
     WHERE users.id::text = p_actor_id
       AND users.organization_id::text = p_organization_id
       AND users.role = 'TEACHER'
       AND users.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  SELECT teachers.id::text INTO v_teacher_id
    FROM public.teachers
   WHERE teachers.user_id::text = p_actor_id
     AND teachers.organization_id::text = p_organization_id
     AND teachers.is_active = true;
  IF v_teacher_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  SELECT response INTO v_response
    FROM public.class_task_assignment_requests
   WHERE organization_id = p_organization_id
     AND idempotency_key = p_assignment_id
   FOR UPDATE;
  IF NOT FOUND OR jsonb_typeof(v_response->'tasks') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_NOT_FOUND';
  END IF;

  SELECT pg_catalog.array_agg(task.value->>'id' ORDER BY task.value->>'id')
    INTO v_expected_ids
    FROM pg_catalog.jsonb_array_elements(v_response->'tasks') AS task(value)
   WHERE jsonb_typeof(task.value->'id') = 'string'
     AND task.value->>'id' <> '';
  SELECT pg_catalog.array_agg(task_id ORDER BY task_id)
    INTO v_requested_ids
    FROM (SELECT DISTINCT unnest(p_task_ids) AS task_id) AS supplied;
  IF v_expected_ids IS NULL
    OR cardinality(v_expected_ids) <> jsonb_array_length(v_response->'tasks')
    OR cardinality(v_expected_ids) <> cardinality(p_task_ids)
    OR cardinality(v_requested_ids) <> cardinality(p_task_ids)
    OR v_expected_ids IS DISTINCT FROM v_requested_ids THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_INVALID_TASK_SET';
  END IF;

  PERFORM tasks.id
    FROM public.tasks AS tasks
   WHERE tasks.id::text = ANY(p_task_ids)
   ORDER BY tasks.id
   FOR UPDATE;
  SELECT pg_catalog.count(*)::integer INTO v_task_count
    FROM public.tasks AS tasks
   WHERE tasks.id::text = ANY(p_task_ids);
  IF v_task_count <> cardinality(p_task_ids) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_INVALID_TASK_SET';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.tasks AS tasks
     WHERE tasks.id::text = ANY(p_task_ids)
       AND (
         tasks.is_completed IS DISTINCT FROM false
         OR tasks.status IN ('COMPLETED', 'LATE_COMPLETED')
         OR tasks.verification_status = 'VERIFIED'
         OR tasks.student_completed_at IS NOT NULL
       )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_COMPLETION_LOCKED';
  END IF;

  SELECT students.class_id::text INTO v_class_id
    FROM public.tasks AS tasks
    JOIN public.students AS students
      ON students.id = tasks.student_id
     AND students.organization_id::text = p_organization_id
     AND students.is_active = true
   WHERE tasks.id::text = ANY(p_task_ids)
   ORDER BY students.class_id::text
   LIMIT 1;
  IF v_class_id IS NULL OR EXISTS (
    SELECT 1
      FROM public.tasks AS tasks
      LEFT JOIN public.students AS students
        ON students.id = tasks.student_id
       AND students.organization_id::text = p_organization_id
       AND students.is_active = true
     WHERE tasks.id::text = ANY(p_task_ids)
       AND (
         tasks.organization_id::text IS DISTINCT FROM p_organization_id
         OR tasks.teacher_id::text IS DISTINCT FROM v_teacher_id
         OR tasks.is_deleted IS DISTINCT FROM false
         OR students.id IS NULL
         OR students.class_id::text IS DISTINCT FROM v_class_id
         OR NOT EXISTS (
           SELECT 1
             FROM public.teacher_class_relations AS relations
            WHERE relations.organization_id::text = p_organization_id
              AND relations.teacher_id = tasks.teacher_id
              AND relations.class_id = students.class_id
              AND relations.subject_id = tasks.subject_id
              AND relations.is_active = true
         )
       )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  FOR v_patch IN SELECT value FROM pg_catalog.jsonb_array_elements(p_patches)
  LOOP
    IF jsonb_typeof(v_patch->'taskIds') IS DISTINCT FROM 'array'
      OR jsonb_array_length(v_patch->'taskIds') < 1
      OR jsonb_typeof(v_patch->'updates') IS DISTINCT FROM 'object'
      OR v_patch->'updates' = '{}'::jsonb
      OR EXISTS (
        SELECT 1
          FROM pg_catalog.jsonb_object_keys(v_patch->'updates') AS key(name)
         WHERE key.name NOT IN (
           'subject_id', 'weekly_plan_id', 'resource_id', 'resource_topic_id',
           'task_date', 'due_date', 'task_type', 'target_question_count',
           'target_duration_minutes', 'start_page', 'end_page', 'title'
         )
      ) THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_INVALID_UPDATE';
    END IF;

    v_updates := v_patch->'updates';
    v_update_row := pg_catalog.jsonb_populate_record(NULL::public.tasks, v_updates);
    SELECT pg_catalog.array_agg(task.value #>> '{}')
      INTO v_patch_ids
      FROM pg_catalog.jsonb_array_elements(v_patch->'taskIds') AS task(value)
     WHERE jsonb_typeof(task.value) = 'string'
       AND task.value #>> '{}' <> '';
    IF v_patch_ids IS NULL
      OR cardinality(v_patch_ids) <> jsonb_array_length(v_patch->'taskIds')
      OR cardinality(v_patch_ids) <> (
        SELECT pg_catalog.count(DISTINCT task_id)::integer
          FROM unnest(v_patch_ids) AS supplied(task_id)
      )
      OR EXISTS (
        SELECT 1 FROM unnest(v_patch_ids) AS supplied(task_id)
         WHERE NOT (supplied.task_id = ANY(p_task_ids))
            OR supplied.task_id = ANY(v_seen_ids)
      ) THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_INVALID_TASK_SET';
    END IF;
    v_seen_ids := v_seen_ids || v_patch_ids;

    FOREACH v_task_id IN ARRAY v_patch_ids
    LOOP
      SELECT tasks.* INTO v_current_task
        FROM public.tasks AS tasks
       WHERE tasks.id::text = v_task_id
         AND tasks.organization_id::text = p_organization_id
         AND tasks.teacher_id::text = v_teacher_id
         AND tasks.is_deleted = false
       FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_STATE_CONFLICT';
      END IF;

      v_target_subject_id := CASE
        WHEN v_updates ? 'subject_id' THEN v_update_row.subject_id::text
        ELSE v_current_task.subject_id::text
      END;
      v_target_resource_id := CASE
        WHEN v_updates ? 'resource_id' THEN v_update_row.resource_id::text
        ELSE v_current_task.resource_id::text
      END;
      v_target_resource_topic_id := CASE
        WHEN v_updates ? 'resource_topic_id' THEN v_update_row.resource_topic_id::text
        ELSE v_current_task.resource_topic_id::text
      END;

      IF NOT EXISTS (
        SELECT 1
          FROM public.subjects AS subjects
          JOIN public.teachers AS teachers
            ON teachers.id::text = v_teacher_id
           AND teachers.user_id::text = p_actor_id
           AND teachers.organization_id::text = p_organization_id
           AND teachers.branch_subject_id::text = v_target_subject_id
           AND teachers.is_active = true
          JOIN public.teacher_class_relations AS relations
            ON relations.organization_id::text = p_organization_id
           AND relations.teacher_id = teachers.id
           AND relations.class_id::text = v_class_id
           AND relations.subject_id = subjects.id
           AND relations.is_active = true
         WHERE subjects.id::text = v_target_subject_id
           AND subjects.organization_id::text = p_organization_id
           AND subjects.is_active = true
      ) THEN
        RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_UNAUTHORIZED_SUBJECT';
      END IF;

      IF v_target_resource_id IS NOT NULL THEN
        IF NOT EXISTS (
          SELECT 1
            FROM public.resources AS resources
           WHERE resources.id::text = v_target_resource_id
             AND resources.organization_id::text = p_organization_id
             AND resources.subject_id::text = v_target_subject_id
             AND resources.is_archived = false
             AND resources.is_deleted = false
        ) OR (v_target_resource_topic_id IS NOT NULL AND NOT EXISTS (
          SELECT 1
            FROM public.resource_topics AS topics
           WHERE topics.id::text = v_target_resource_topic_id
             AND topics.resource_id::text = v_target_resource_id
        )) THEN
          RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_RESOURCE_INVALID';
        END IF;

        SELECT EXISTS (
          SELECT 1
            FROM public.teacher_resource_assignments AS assignments
            JOIN public.teachers AS teachers
              ON teachers.id = assignments.teacher_id
             AND teachers.user_id::text = p_actor_id
             AND teachers.organization_id::text = p_organization_id
             AND teachers.branch_subject_id::text = v_target_subject_id
             AND teachers.is_active = true
            JOIN public.resources AS resources
              ON resources.id = assignments.resource_id
             AND resources.organization_id::text = p_organization_id
             AND resources.subject_id::text = v_target_subject_id
             AND resources.is_archived = false
             AND resources.is_deleted = false
           WHERE assignments.organization_id::text = p_organization_id
             AND assignments.teacher_id::text = v_teacher_id
             AND assignments.resource_id::text = v_target_resource_id
             AND assignments.is_active = true
        ) INTO v_has_teacher_resource;

        SELECT EXISTS (
          SELECT 1
            FROM public.class_resource_assignments AS assignments
            JOIN public.teacher_class_relations AS relations
              ON relations.organization_id::text = p_organization_id
             AND relations.teacher_id::text = v_teacher_id
             AND relations.class_id::text = v_class_id
             AND relations.subject_id::text = v_target_subject_id
             AND relations.is_active = true
            JOIN public.teachers AS teachers
              ON teachers.id = relations.teacher_id
             AND teachers.user_id::text = p_actor_id
             AND teachers.organization_id::text = p_organization_id
             AND teachers.branch_subject_id::text = v_target_subject_id
             AND teachers.is_active = true
            JOIN public.classes AS classes
              ON classes.id = assignments.class_id
             AND classes.organization_id::text = p_organization_id
             AND classes.is_active = true
            JOIN public.resources AS resources
              ON resources.id = assignments.resource_id
             AND resources.organization_id::text = p_organization_id
             AND resources.subject_id::text = v_target_subject_id
             AND resources.is_archived = false
             AND resources.is_deleted = false
           WHERE assignments.organization_id::text = p_organization_id
             AND assignments.class_id::text = v_class_id
             AND assignments.resource_id::text = v_target_resource_id
             AND assignments.is_active = true
        ) INTO v_has_class_resource;

        IF NOT v_has_teacher_resource AND NOT v_has_class_resource THEN
          RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_UNAUTHORIZED_RESOURCE';
        END IF;
        IF NOT v_has_class_resource AND EXISTS (
          SELECT 1
            FROM public.students AS students
            JOIN public.users AS users
              ON users.id = students.user_id
             AND users.organization_id::text = p_organization_id
             AND users.role = 'STUDENT'
             AND users.is_active = true
           WHERE students.organization_id::text = p_organization_id
             AND students.class_id::text = v_class_id
             AND students.is_active = true
             AND NOT EXISTS (
               SELECT 1
                 FROM public.student_resource_assignments AS student_assignments
                WHERE student_assignments.organization_id::text = p_organization_id
                  AND student_assignments.student_id = students.id
                  AND student_assignments.resource_id::text = v_target_resource_id
                  AND student_assignments.is_active = true
             )
        ) THEN
          RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_RESOURCE_INVALID';
        END IF;
      ELSIF v_target_resource_topic_id IS NOT NULL THEN
        RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_RESOURCE_INVALID';
      END IF;

      UPDATE public.tasks AS tasks
         SET subject_id = CASE WHEN v_updates ? 'subject_id' THEN v_update_row.subject_id ELSE tasks.subject_id END,
             weekly_plan_id = CASE WHEN v_updates ? 'weekly_plan_id' THEN v_update_row.weekly_plan_id ELSE tasks.weekly_plan_id END,
             resource_id = CASE WHEN v_updates ? 'resource_id' THEN v_update_row.resource_id ELSE tasks.resource_id END,
             resource_topic_id = CASE WHEN v_updates ? 'resource_topic_id' THEN v_update_row.resource_topic_id ELSE tasks.resource_topic_id END,
             task_date = CASE WHEN v_updates ? 'task_date' THEN v_update_row.task_date ELSE tasks.task_date END,
             due_date = CASE WHEN v_updates ? 'due_date' THEN v_update_row.due_date ELSE tasks.due_date END,
             task_type = CASE WHEN v_updates ? 'task_type' THEN v_update_row.task_type ELSE tasks.task_type END,
             target_question_count = CASE WHEN v_updates ? 'target_question_count' THEN v_update_row.target_question_count ELSE tasks.target_question_count END,
             target_duration_minutes = CASE WHEN v_updates ? 'target_duration_minutes' THEN v_update_row.target_duration_minutes ELSE tasks.target_duration_minutes END,
             start_page = CASE WHEN v_updates ? 'start_page' THEN v_update_row.start_page ELSE tasks.start_page END,
             end_page = CASE WHEN v_updates ? 'end_page' THEN v_update_row.end_page ELSE tasks.end_page END,
             title = CASE WHEN v_updates ? 'title' THEN v_update_row.title ELSE tasks.title END,
             updated_at = pg_catalog.now()
       WHERE tasks.id::text = v_task_id
         AND tasks.organization_id::text = p_organization_id
         AND tasks.teacher_id::text = v_teacher_id
         AND tasks.is_deleted = false;
      IF NOT FOUND THEN
        RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_STATE_CONFLICT';
      END IF;
    END LOOP;
  END LOOP;

  IF cardinality(v_seen_ids) <> cardinality(p_task_ids)
    OR (SELECT pg_catalog.count(DISTINCT task_id) FROM unnest(v_seen_ids) AS task(task_id))
      <> cardinality(p_task_ids)
    OR EXISTS (SELECT 1 FROM unnest(p_task_ids) AS supplied(task_id)
                WHERE NOT (supplied.task_id = ANY(v_seen_ids))) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_INVALID_TASK_SET';
  END IF;

  SELECT pg_catalog.jsonb_build_object(
    'tasks', coalesce(
      pg_catalog.jsonb_agg(pg_catalog.to_jsonb(tasks) ORDER BY tasks.id),
      '[]'::jsonb
    )
  )
    INTO v_result
    FROM public.tasks AS tasks
   WHERE tasks.id::text = ANY(p_task_ids)
     AND tasks.organization_id::text = p_organization_id
     AND tasks.teacher_id::text = v_teacher_id
     AND tasks.is_deleted = false;
  IF jsonb_array_length(v_result->'tasks') <> cardinality(p_task_ids) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_STATE_CONFLICT';
  END IF;
  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.update_class_tasks_atomic(text, text, text, text[], jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_class_tasks_atomic(text, text, text, text[], jsonb)
  TO service_role;

CREATE OR REPLACE FUNCTION public.delete_class_tasks_atomic(
  p_actor_id text,
  p_organization_id text,
  p_assignment_id text,
  p_task_ids text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_teacher_id text;
  v_class_id text;
  v_response jsonb;
  v_expected_ids text[];
  v_requested_ids text[];
  v_deleted_ids text[];
  v_task_count integer;
  v_deleted_count integer;
BEGIN
  IF p_actor_id IS NULL OR p_organization_id IS NULL
    OR p_assignment_id IS NULL OR p_assignment_id = ''
    OR p_task_ids IS NULL OR cardinality(p_task_ids) < 1 THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_INVALID_TASK_SET';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.users
     WHERE users.id::text = p_actor_id
       AND users.organization_id::text = p_organization_id
       AND users.role = 'TEACHER'
       AND users.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  SELECT teachers.id::text INTO v_teacher_id
    FROM public.teachers
   WHERE teachers.user_id::text = p_actor_id
     AND teachers.organization_id::text = p_organization_id
     AND teachers.is_active = true;
  IF v_teacher_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  SELECT response INTO v_response
    FROM public.class_task_assignment_requests
   WHERE organization_id = p_organization_id
     AND idempotency_key = p_assignment_id
   FOR UPDATE;
  IF NOT FOUND OR jsonb_typeof(v_response->'tasks') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_NOT_FOUND';
  END IF;
  SELECT pg_catalog.array_agg(task.value->>'id' ORDER BY task.value->>'id')
    INTO v_expected_ids
    FROM pg_catalog.jsonb_array_elements(v_response->'tasks') AS task(value)
   WHERE jsonb_typeof(task.value->'id') = 'string'
     AND task.value->>'id' <> '';
  SELECT pg_catalog.array_agg(task_id ORDER BY task_id)
    INTO v_requested_ids
    FROM (SELECT DISTINCT unnest(p_task_ids) AS task_id) AS supplied;
  IF v_expected_ids IS NULL
    OR cardinality(v_expected_ids) <> jsonb_array_length(v_response->'tasks')
    OR cardinality(v_expected_ids) <> cardinality(p_task_ids)
    OR cardinality(v_requested_ids) <> cardinality(p_task_ids)
    OR v_expected_ids IS DISTINCT FROM v_requested_ids THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_INVALID_TASK_SET';
  END IF;

  PERFORM tasks.id
    FROM public.tasks AS tasks
   WHERE tasks.id::text = ANY(p_task_ids)
   ORDER BY tasks.id
   FOR UPDATE;
  SELECT pg_catalog.count(*)::integer INTO v_task_count
    FROM public.tasks AS tasks
   WHERE tasks.id::text = ANY(p_task_ids);
  IF v_task_count <> cardinality(p_task_ids) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_INVALID_TASK_SET';
  END IF;

  SELECT students.class_id::text INTO v_class_id
    FROM public.tasks AS tasks
    JOIN public.students AS students
      ON students.id = tasks.student_id
     AND students.organization_id::text = p_organization_id
     AND students.is_active = true
   WHERE tasks.id::text = ANY(p_task_ids)
   ORDER BY students.class_id::text
   LIMIT 1;
  IF v_class_id IS NULL OR EXISTS (
    SELECT 1
      FROM public.tasks AS tasks
      LEFT JOIN public.students AS students
        ON students.id = tasks.student_id
       AND students.organization_id::text = p_organization_id
       AND students.is_active = true
     WHERE tasks.id::text = ANY(p_task_ids)
       AND (
         tasks.organization_id::text IS DISTINCT FROM p_organization_id
         OR tasks.teacher_id::text IS DISTINCT FROM v_teacher_id
         OR tasks.is_deleted IS DISTINCT FROM false
         OR tasks.is_completed IS DISTINCT FROM false
         OR tasks.status IS DISTINCT FROM 'PLANNED'
         OR tasks.verification_status = 'VERIFIED'
         OR students.id IS NULL
         OR students.class_id::text IS DISTINCT FROM v_class_id
         OR NOT EXISTS (
           SELECT 1
             FROM public.teacher_class_relations AS relations
            WHERE relations.organization_id::text = p_organization_id
              AND relations.teacher_id = tasks.teacher_id
              AND relations.class_id = students.class_id
              AND relations.subject_id = tasks.subject_id
              AND relations.is_active = true
         )
       )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.study_records AS records
     WHERE records.organization_id::text = p_organization_id
       AND records.task_id::text = ANY(p_task_ids)
       AND records.is_deleted = false
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_ACTIVE_STUDY_RECORD';
  END IF;

  UPDATE public.tasks AS tasks
     SET is_deleted = true,
         updated_at = pg_catalog.now()
   WHERE tasks.id::text = ANY(p_task_ids)
     AND tasks.organization_id::text = p_organization_id
     AND tasks.teacher_id::text = v_teacher_id
     AND tasks.is_deleted = false
     AND tasks.is_completed = false
     AND tasks.status = 'PLANNED'
     AND tasks.verification_status <> 'VERIFIED';
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  IF v_deleted_count <> cardinality(p_task_ids) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_STATE_CONFLICT';
  END IF;
  SELECT pg_catalog.array_agg(tasks.id::text ORDER BY tasks.id::text)
    INTO v_deleted_ids
    FROM public.tasks AS tasks
   WHERE tasks.id::text = ANY(p_task_ids)
     AND tasks.organization_id::text = p_organization_id
     AND tasks.teacher_id::text = v_teacher_id
     AND tasks.is_deleted = true;
  RETURN pg_catalog.jsonb_build_object('deletedTaskIds', v_deleted_ids);
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_class_tasks_atomic(text, text, text, text[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_class_tasks_atomic(text, text, text, text[])
  TO service_role;
