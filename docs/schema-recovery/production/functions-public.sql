-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

CREATE OR REPLACE FUNCTION public.create_class_tasks_atomic_for_students(p_actor_id text, p_organization_id text, p_class_id text, p_teacher_id text, p_subject_id text, p_idempotency_key text, p_assignments jsonb, p_student_ids text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_result jsonb;
  v_response jsonb;
  v_roster_snapshot jsonb;
  v_task_rows jsonb;
  v_batch_id uuid;
  v_assigned_at timestamptz := pg_catalog.clock_timestamp();
  v_request_hash text;
  v_task_ids text[];
  v_updated_count integer;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_organization_id || ':' || p_class_id, 1)
  );

  v_result := public.create_class_tasks_atomic_for_students_legacy(
    p_actor_id,
    p_organization_id,
    p_class_id,
    p_teacher_id,
    p_subject_id,
    p_idempotency_key,
    p_assignments,
    p_student_ids
  );

  IF v_result->>'replayed' = 'true' THEN
    RETURN v_result;
  END IF;

  SELECT pg_catalog.array_agg(DISTINCT task.value->>'id')
    INTO v_task_ids
    FROM pg_catalog.jsonb_array_elements(v_result->'tasks') AS task(value);

  IF COALESCE(pg_catalog.cardinality(v_task_ids), 0) <> COALESCE(
    NULLIF(v_result->>'createdCount', '')::integer,
    -1
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INCOMPLETE_RESULT';
  END IF;

  SELECT pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object(
      'studentId', recipient.student_id,
      'membershipId', membership.id,
      'joinedAt', membership.joined_at,
      'membershipVerificationStatus', COALESCE(membership.verification_status, 'NEEDS_REVIEW')
    )
    ORDER BY recipient.student_id
  )
    INTO v_roster_snapshot
    FROM (
      SELECT DISTINCT task.value->>'student_id' AS student_id
      FROM pg_catalog.jsonb_array_elements(v_result->'tasks') AS task(value)
    ) AS recipient
    LEFT JOIN public.student_class_memberships AS membership
      ON membership.organization_id = p_organization_id
     AND membership.student_id = recipient.student_id
     AND membership.class_id = p_class_id
     AND membership.left_at IS NULL;

  SELECT request.request_hash, request.response
    INTO v_request_hash, v_response
    FROM public.class_task_assignment_requests AS request
   WHERE request.organization_id = p_organization_id
     AND request.idempotency_key = p_idempotency_key
   FOR UPDATE;
  IF NOT FOUND OR v_request_hash IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INCOMPLETE_RESULT';
  END IF;

  v_batch_id := pg_catalog.gen_random_uuid();
  INSERT INTO public.class_task_assignment_batches (
    id,
    organization_id,
    idempotency_key,
    request_hash,
    class_id,
    teacher_id,
    subject_id,
    assigned_at,
    roster_snapshot,
    assignment_snapshot
  )
  VALUES (
    v_batch_id,
    p_organization_id,
    p_idempotency_key,
    v_request_hash,
    p_class_id,
    p_teacher_id,
    p_subject_id,
    v_assigned_at,
    COALESCE(v_roster_snapshot, '[]'::jsonb),
    p_assignments
  );

  UPDATE public.tasks
     SET class_assignment_batch_id = v_batch_id,
         assignment_kind = 'CLASS'
   WHERE organization_id::text = p_organization_id
     AND id::text = ANY(v_task_ids);
  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  IF v_updated_count <> COALESCE((v_result->>'createdCount')::integer, -1) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INCOMPLETE_RESULT';
  END IF;

  SELECT pg_catalog.jsonb_agg(
    task.value || pg_catalog.jsonb_build_object(
      'class_assignment_batch_id', v_batch_id,
      'assignment_kind', 'CLASS'
    )
    ORDER BY task.ordinality
  )
    INTO v_task_rows
    FROM pg_catalog.jsonb_array_elements(v_response->'tasks')
      WITH ORDINALITY AS task(value, ordinality);

  v_result := v_response || pg_catalog.jsonb_build_object(
    'classId', p_class_id,
    'classAssignmentBatchId', v_batch_id,
    'assignedAt', v_assigned_at,
    'rosterSnapshot', v_roster_snapshot,
    'assignmentSnapshot', p_assignments,
    'tasks', COALESCE(v_task_rows, '[]'::jsonb)
  );

  UPDATE public.class_task_assignment_requests
     SET response = v_result
   WHERE organization_id = p_organization_id
     AND idempotency_key = p_idempotency_key;

  RETURN v_result;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.create_class_tasks_atomic_for_students_legacy(p_actor_id text, p_organization_id text, p_class_id text, p_teacher_id text, p_subject_id text, p_idempotency_key text, p_assignments jsonb, p_student_ids text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_role text;
  v_request_hash text;
  v_existing_hash text;
  v_existing_response jsonb;
  v_student_count integer;
  v_task_count integer;
  v_task_rows jsonb;
  v_resource_id text;
  v_resource_assignment_id text;
  v_student_id text;
  v_sorted_student_ids text[];
BEGIN
  IF p_student_ids IS NULL
    OR pg_catalog.cardinality(p_student_ids) NOT BETWEEN 1 AND 100
    OR pg_catalog.array_position(p_student_ids, NULL) IS NOT NULL
    OR EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(p_student_ids) AS recipient(student_id)
      WHERE NULLIF(pg_catalog.btrim(recipient.student_id), '') IS NULL
    )
    OR (
      SELECT pg_catalog.count(DISTINCT recipient.student_id)
      FROM pg_catalog.unnest(p_student_ids) AS recipient(student_id)
    ) <> pg_catalog.cardinality(p_student_ids) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INVALID_REQUEST';
  END IF;

  SELECT pg_catalog.array_agg(recipient.student_id ORDER BY recipient.student_id)
    INTO v_sorted_student_ids
    FROM pg_catalog.unnest(p_student_ids) AS recipient(student_id);
  IF p_actor_id IS NULL OR p_organization_id IS NULL OR p_class_id IS NULL
    OR p_teacher_id IS NULL OR p_subject_id IS NULL
    OR p_idempotency_key IS NULL OR length(p_idempotency_key) < 16
    OR length(p_idempotency_key) > 128
    OR p_assignments IS NULL
    OR jsonb_typeof(p_assignments) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_assignments) NOT BETWEEN 1 AND 2 THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INVALID_REQUEST';
  END IF;

  SELECT users.role
    INTO v_actor_role
    FROM public.users
   WHERE users.id::text = p_actor_id
     AND users.organization_id::text = p_organization_id
     AND users.is_active = true
     AND users.role IN ('ADMIN', 'TEACHER');
  IF v_actor_role IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.classes
     WHERE classes.id::text = p_class_id
       AND classes.organization_id::text = p_organization_id
       AND classes.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_CLASS_NOT_FOUND';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.subjects
     WHERE subjects.id::text = p_subject_id
       AND subjects.organization_id::text = p_organization_id
       AND subjects.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_SUBJECT_INVALID';
  END IF;

  IF v_actor_role = 'TEACHER' AND NOT EXISTS (
    SELECT 1
      FROM public.teachers
      JOIN public.teacher_class_relations
        ON teacher_class_relations.teacher_id = teachers.id
       AND teacher_class_relations.organization_id::text = p_organization_id
       AND teacher_class_relations.class_id::text = p_class_id
       AND teacher_class_relations.subject_id::text = p_subject_id
       AND teacher_class_relations.is_active = true
      JOIN public.classes
        ON classes.id = teacher_class_relations.class_id
       AND classes.organization_id::text = p_organization_id
       AND classes.is_active = true
     WHERE teachers.id::text = p_teacher_id
       AND teachers.user_id::text = p_actor_id
       AND teachers.organization_id::text = p_organization_id
       AND teachers.branch_subject_id::text = p_subject_id
       AND teachers.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  IF v_actor_role = 'ADMIN' AND NOT EXISTS (
    SELECT 1
      FROM public.teachers
      JOIN public.users
        ON users.id = teachers.user_id
       AND users.organization_id::text = p_organization_id
       AND users.role = 'TEACHER'
       AND users.is_active = true
     WHERE teachers.id::text = p_teacher_id
       AND teachers.organization_id::text = p_organization_id
       AND teachers.is_active = true
       AND teachers.branch_subject_id::text = p_subject_id
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "subjectId" text,
        "resourceId" text,
        "resourceTopicId" text,
        "taskDate" text,
        "dueDate" text,
        "taskType" text,
        "targetQuestionCount" integer,
        "targetDurationMinutes" integer,
        "startPage" integer,
        "endPage" integer,
        "description" text
      )
     WHERE assignment."subjectId" IS DISTINCT FROM p_subject_id
        OR assignment."taskDate" !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        OR (assignment."dueDate" IS NOT NULL AND assignment."dueDate" !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
        OR assignment."taskType" NOT IN (
          'QUESTION_TARGET', 'PAGE_TARGET', 'DURATION_TARGET',
          'PERCENT_TARGET', 'TOPIC_TARGET', 'FREE_TASK'
        )
        OR COALESCE(assignment."targetQuestionCount", 0) < 0
        OR COALESCE(assignment."targetDurationMinutes", 0) < 0
        OR COALESCE(assignment."startPage", 0) < 0
        OR COALESCE(assignment."endPage", 0) < 0
        OR (assignment."dueDate" IS NOT NULL AND assignment."dueDate"::date < assignment."taskDate"::date)
        OR ((assignment."startPage" IS NULL) <> (assignment."endPage" IS NULL))
        OR (assignment."startPage" IS NOT NULL AND assignment."endPage" < assignment."startPage")
        OR (
          COALESCE(assignment."targetQuestionCount", 0) <= 0
          AND COALESCE(assignment."targetDurationMinutes", 0) <= 0
          AND NOT (
            assignment."resourceId" IS NOT NULL
            AND assignment."startPage" > 0
            AND assignment."endPage" >= assignment."startPage"
          )
          AND NOT (
            assignment."taskType" = 'FREE_TASK'
            AND NULLIF(pg_catalog.btrim(assignment."description"), '') IS NOT NULL
          )
        )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INVALID_REQUEST';
  END IF;

  IF (
    SELECT count(DISTINCT COALESCE(assignment."resourceId", ''))
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment("resourceId" text)
  ) <> 1 THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INVALID_REQUEST';
  END IF;
  SELECT assignment."resourceId"
    INTO v_resource_id
    FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment("resourceId" text)
   LIMIT 1;

  IF v_resource_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
      FROM public.resources
     WHERE resources.id::text = v_resource_id
       AND resources.organization_id::text = p_organization_id
       AND resources.subject_id::text = p_subject_id
       AND resources.is_archived = false
       AND resources.is_deleted = false
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_RESOURCE_INVALID';
  END IF;

  IF v_resource_id IS NOT NULL THEN
    SELECT teacher_resource_assignments.id
      INTO v_resource_assignment_id
      FROM public.teacher_resource_assignments
      JOIN public.teachers
        ON teachers.id = teacher_resource_assignments.teacher_id
       AND teachers.organization_id::text = p_organization_id
       AND teachers.is_active = true
       AND teachers.branch_subject_id::text = p_subject_id
      JOIN public.resources
        ON resources.id = teacher_resource_assignments.resource_id
       AND resources.organization_id::text = p_organization_id
       AND resources.subject_id::text = p_subject_id
       AND resources.is_archived = false
       AND resources.is_deleted = false
     WHERE teacher_resource_assignments.organization_id::text = p_organization_id
       AND teacher_resource_assignments.teacher_id::text = p_teacher_id
       AND teacher_resource_assignments.resource_id::text = v_resource_id
       AND teacher_resource_assignments.is_active = true
     FOR SHARE OF teacher_resource_assignments, teachers, resources;

    IF v_resource_assignment_id IS NULL AND v_actor_role = 'TEACHER' THEN
      SELECT class_resource_assignments.id
        INTO v_resource_assignment_id
        FROM public.class_resource_assignments
        JOIN public.teacher_class_relations
          ON teacher_class_relations.organization_id::text = p_organization_id
         AND teacher_class_relations.teacher_id::text = p_teacher_id
         AND teacher_class_relations.class_id::text = p_class_id
         AND teacher_class_relations.subject_id::text = p_subject_id
         AND teacher_class_relations.is_active = true
        JOIN public.teachers
          ON teachers.id = teacher_class_relations.teacher_id
         AND teachers.user_id::text = p_actor_id
         AND teachers.organization_id::text = p_organization_id
         AND teachers.branch_subject_id::text = p_subject_id
         AND teachers.is_active = true
        JOIN public.classes
          ON classes.id = class_resource_assignments.class_id
         AND classes.organization_id::text = p_organization_id
         AND classes.is_active = true
        JOIN public.resources
          ON resources.id = class_resource_assignments.resource_id
         AND resources.organization_id::text = p_organization_id
         AND resources.subject_id::text = p_subject_id
         AND resources.is_archived = false
         AND resources.is_deleted = false
       WHERE class_resource_assignments.organization_id::text = p_organization_id
         AND class_resource_assignments.class_id::text = p_class_id
         AND class_resource_assignments.resource_id::text = v_resource_id
         AND class_resource_assignments.is_active = true
       FOR SHARE OF class_resource_assignments, teacher_class_relations, teachers, classes, resources;
    END IF;

    IF v_resource_assignment_id IS NULL THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE';
    END IF;
  END IF;

  v_request_hash := pg_catalog.md5(
    pg_catalog.jsonb_build_object(
      'classId', p_class_id,
      'actorId', p_actor_id,
      'teacherId', p_teacher_id,
      'subjectId', p_subject_id,
      'assignments', p_assignments,
      'studentIds', pg_catalog.to_jsonb(v_sorted_student_ids)
    )::text
  );

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_organization_id || ':' || p_idempotency_key, 0)
  );
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_organization_id || ':' || p_class_id, 1)
  );

  SELECT request_hash, response
    INTO v_existing_hash, v_existing_response
    FROM public.class_task_assignment_requests
   WHERE organization_id = p_organization_id
     AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing_hash <> v_request_hash THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN pg_catalog.jsonb_set(v_existing_response, '{replayed}', 'true'::jsonb, true);
  END IF;

  IF v_resource_id IS NOT NULL AND EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "resourceTopicId" text,
        "startPage" integer,
        "endPage" integer
      )
     WHERE assignment."resourceTopicId" IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
           FROM public.resource_topics
          WHERE resource_topics.id::text = assignment."resourceTopicId"
            AND resource_topics.resource_id::text = v_resource_id
       )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_TOPIC_INVALID';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_array_elements(p_assignments) WITH ORDINALITY AS first_assignment(value, position)
      JOIN pg_catalog.jsonb_array_elements(p_assignments) WITH ORDINALITY AS second_assignment(value, position)
        ON first_assignment.position < second_assignment.position
     WHERE first_assignment.value->>'resourceId' IS NOT NULL
       AND first_assignment.value->>'resourceId' = second_assignment.value->>'resourceId'
       AND first_assignment.value->>'startPage' IS NOT NULL
       AND first_assignment.value->>'endPage' IS NOT NULL
       AND second_assignment.value->>'startPage' IS NOT NULL
       AND second_assignment.value->>'endPage' IS NOT NULL
       AND (first_assignment.value->>'startPage')::integer <= (second_assignment.value->>'endPage')::integer
       AND (first_assignment.value->>'endPage')::integer >= (second_assignment.value->>'startPage')::integer
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_DUPLICATE';
  END IF;

  SELECT count(*)::integer
    INTO v_student_count
    FROM public.students
    JOIN public.users
      ON users.id = students.user_id
     AND users.organization_id::text = p_organization_id
     AND users.role = 'STUDENT'
     AND users.is_active = true
   WHERE students.organization_id::text = p_organization_id
     AND students.class_id::text = p_class_id
     AND students.is_active = true
       AND students.id::text = ANY(v_sorted_student_ids);
  IF v_student_count <> pg_catalog.cardinality(v_sorted_student_ids) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_RECIPIENT_INVALID';
  END IF;

  IF v_resource_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
        FROM public.class_resource_assignments
       WHERE class_resource_assignments.organization_id::text = p_organization_id
         AND class_resource_assignments.class_id::text = p_class_id
         AND class_resource_assignments.resource_id::text = v_resource_id
         AND class_resource_assignments.is_active = true
    )
    AND EXISTS (
      SELECT 1
        FROM public.students
        JOIN public.users
          ON users.id = students.user_id
         AND users.organization_id::text = p_organization_id
         AND users.role = 'STUDENT'
         AND users.is_active = true
       WHERE students.organization_id::text = p_organization_id
         AND students.class_id::text = p_class_id
         AND students.is_active = true
       AND students.id::text = ANY(v_sorted_student_ids)
         AND NOT EXISTS (
           SELECT 1
             FROM public.student_resource_assignments
            WHERE student_resource_assignments.organization_id::text = p_organization_id
              AND student_resource_assignments.student_id = students.id
              AND student_resource_assignments.resource_id::text = v_resource_id
              AND student_resource_assignments.is_active = true
         )
    )
  THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_RESOURCE_INVALID';
  END IF;

  IF v_resource_id IS NOT NULL AND EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "startPage" integer,
        "endPage" integer
      )
     WHERE assignment."startPage" IS NOT NULL
       AND assignment."endPage" IS NOT NULL
  ) THEN
    FOR v_student_id IN
      SELECT students.id::text
        FROM public.students
        JOIN public.users
          ON users.id = students.user_id
         AND users.organization_id::text = p_organization_id
         AND users.role = 'STUDENT'
         AND users.is_active = true
       WHERE students.organization_id::text = p_organization_id
         AND students.class_id::text = p_class_id
         AND students.is_active = true
       AND students.id::text = ANY(v_sorted_student_ids)
       ORDER BY students.id::text
    LOOP
      PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
          pg_catalog.jsonb_build_array(p_organization_id, v_student_id, v_resource_id)::text,
          2
        )
      );
    END LOOP;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.students
      JOIN public.users
        ON users.id = students.user_id
       AND users.organization_id::text = p_organization_id
       AND users.role = 'STUDENT'
       AND users.is_active = true
      CROSS JOIN LATERAL pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "resourceId" text,
        "taskDate" text,
        "taskType" text,
        "targetQuestionCount" integer,
        "targetDurationMinutes" integer,
        "startPage" integer,
        "endPage" integer,
        "description" text
      )
      JOIN public.tasks
        ON tasks.organization_id::text = p_organization_id
       AND tasks.student_id = students.id
       AND tasks.is_deleted = false
       AND (
         (
           assignment."resourceId" IS NOT NULL
           AND tasks.resource_id::text = assignment."resourceId"
           AND tasks.start_page IS NOT NULL
           AND tasks.end_page IS NOT NULL
           AND assignment."startPage" IS NOT NULL
           AND assignment."endPage" IS NOT NULL
           AND tasks.start_page <= assignment."endPage"
           AND tasks.end_page >= assignment."startPage"
         )
         OR (
           assignment."resourceId" IS NULL
           AND tasks.resource_id IS NULL
           AND tasks.task_date = assignment."taskDate"::date
           AND tasks.task_type = assignment."taskType"
           AND COALESCE(tasks.target_question_count, 0) = COALESCE(assignment."targetQuestionCount", 0)
           AND COALESCE(tasks.target_duration_minutes, 0) = COALESCE(assignment."targetDurationMinutes", 0)
           AND COALESCE(tasks.title, '') = COALESCE(assignment."description", '')
         )
       )
     WHERE students.organization_id::text = p_organization_id
       AND students.class_id::text = p_class_id
       AND students.is_active = true
       AND students.id::text = ANY(v_sorted_student_ids)
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_DUPLICATE';
  END IF;

  WITH roster AS MATERIALIZED (
    SELECT students.id
      FROM public.students
      JOIN public.users
        ON users.id = students.user_id
       AND users.organization_id::text = p_organization_id
       AND users.role = 'STUDENT'
       AND users.is_active = true
     WHERE students.organization_id::text = p_organization_id
       AND students.class_id::text = p_class_id
       AND students.is_active = true
       AND students.id::text = ANY(v_sorted_student_ids)
  ),
  assignment_rows AS MATERIALIZED (
    SELECT *
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "resourceId" text,
        "resourceTopicId" text,
        "taskDate" text,
        "dueDate" text,
        "taskType" text,
        "targetQuestionCount" integer,
        "targetDurationMinutes" integer,
        "startPage" integer,
        "endPage" integer,
        "description" text
      )
  ),
  typed_rows AS MATERIALIZED (
    SELECT
      pg_catalog.jsonb_build_object(
        'id', 'task-' || pg_catalog.gen_random_uuid()::text,
        'organization_id', p_organization_id,
        'student_id', roster.id,
        'teacher_id', p_teacher_id,
        'subject_id', p_subject_id,
        'resource_id', assignment_rows."resourceId",
        'resource_topic_id', assignment_rows."resourceTopicId",
        'task_date', assignment_rows."taskDate",
        'start_page', assignment_rows."startPage",
        'end_page', assignment_rows."endPage",
        'due_date', assignment_rows."dueDate",
        'status', 'PLANNED',
        'task_type', assignment_rows."taskType",
        'target_question_count', COALESCE(assignment_rows."targetQuestionCount", 0),
        'target_duration_minutes', COALESCE(assignment_rows."targetDurationMinutes", 0),
        'title', assignment_rows."description",
        'is_completed', false,
        'verification_status', 'PENDING',
        'is_deleted', false
      ) AS row_data
    FROM roster
    CROSS JOIN assignment_rows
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
      task_row.id,
      task_row.organization_id,
      task_row.student_id,
      task_row.teacher_id,
      task_row.subject_id,
      task_row.resource_id,
      task_row.resource_topic_id,
      task_row.task_date,
      task_row.start_page,
      task_row.end_page,
      task_row.due_date,
      task_row.status,
      task_row.task_type,
      task_row.target_question_count,
      task_row.target_duration_minutes,
      task_row.title,
      task_row.is_completed,
      task_row.verification_status,
      task_row.is_deleted
    FROM typed_rows
    CROSS JOIN LATERAL pg_catalog.jsonb_populate_record(
      NULL::public.tasks,
      typed_rows.row_data
    ) AS task_row
    RETURNING *
  )
  SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(inserted) ORDER BY inserted.student_id, inserted.id)
    INTO v_task_rows
    FROM inserted;

  v_task_count := pg_catalog.jsonb_array_length(v_task_rows);
  IF v_task_count <> v_student_count * pg_catalog.jsonb_array_length(p_assignments) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INCOMPLETE_RESULT';
  END IF;

  v_existing_response := pg_catalog.jsonb_build_object(
    'tasks', v_task_rows,
    'studentCount', v_student_count,
    'createdCount', v_task_count,
    'replayed', false
  );
  INSERT INTO public.class_task_assignment_requests (
    organization_id,
    idempotency_key,
    request_hash,
    response
  )
  VALUES (
    p_organization_id,
    p_idempotency_key,
    v_request_hash,
    v_existing_response
  );

  RETURN v_existing_response;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.create_class_tasks_atomic_legacy(p_actor_id text, p_organization_id text, p_class_id text, p_teacher_id text, p_subject_id text, p_idempotency_key text, p_assignments jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_role text;
  v_request_hash text;
  v_existing_hash text;
  v_existing_response jsonb;
  v_student_count integer;
  v_task_count integer;
  v_task_rows jsonb;
  v_resource_id text;
  v_resource_assignment_id text;
  v_student_id text;
BEGIN
  IF p_actor_id IS NULL OR p_organization_id IS NULL OR p_class_id IS NULL
    OR p_teacher_id IS NULL OR p_subject_id IS NULL
    OR p_idempotency_key IS NULL OR length(p_idempotency_key) < 16
    OR length(p_idempotency_key) > 128
    OR p_assignments IS NULL
    OR jsonb_typeof(p_assignments) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_assignments) NOT BETWEEN 1 AND 2 THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INVALID_REQUEST';
  END IF;

  SELECT users.role
    INTO v_actor_role
    FROM public.users
   WHERE users.id::text = p_actor_id
     AND users.organization_id::text = p_organization_id
     AND users.is_active = true
     AND users.role IN ('ADMIN', 'TEACHER');
  IF v_actor_role IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.classes
     WHERE classes.id::text = p_class_id
       AND classes.organization_id::text = p_organization_id
       AND classes.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_CLASS_NOT_FOUND';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.subjects
     WHERE subjects.id::text = p_subject_id
       AND subjects.organization_id::text = p_organization_id
       AND subjects.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_SUBJECT_INVALID';
  END IF;

  IF v_actor_role = 'TEACHER' AND NOT EXISTS (
    SELECT 1
      FROM public.teachers
      JOIN public.teacher_class_relations
        ON teacher_class_relations.teacher_id = teachers.id
       AND teacher_class_relations.organization_id::text = p_organization_id
       AND teacher_class_relations.class_id::text = p_class_id
       AND teacher_class_relations.subject_id::text = p_subject_id
       AND teacher_class_relations.is_active = true
      JOIN public.classes
        ON classes.id = teacher_class_relations.class_id
       AND classes.organization_id::text = p_organization_id
       AND classes.is_active = true
     WHERE teachers.id::text = p_teacher_id
       AND teachers.user_id::text = p_actor_id
       AND teachers.organization_id::text = p_organization_id
       AND teachers.branch_subject_id::text = p_subject_id
       AND teachers.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  IF v_actor_role = 'ADMIN' AND NOT EXISTS (
    SELECT 1
      FROM public.teachers
      JOIN public.users
        ON users.id = teachers.user_id
       AND users.organization_id::text = p_organization_id
       AND users.role = 'TEACHER'
       AND users.is_active = true
     WHERE teachers.id::text = p_teacher_id
       AND teachers.organization_id::text = p_organization_id
       AND teachers.is_active = true
       AND teachers.branch_subject_id::text = p_subject_id
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "subjectId" text,
        "resourceId" text,
        "resourceTopicId" text,
        "taskDate" text,
        "dueDate" text,
        "taskType" text,
        "targetQuestionCount" integer,
        "targetDurationMinutes" integer,
        "startPage" integer,
        "endPage" integer,
        "description" text
      )
     WHERE assignment."subjectId" IS DISTINCT FROM p_subject_id
        OR assignment."taskDate" !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        OR (assignment."dueDate" IS NOT NULL AND assignment."dueDate" !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
        OR assignment."taskType" NOT IN (
          'QUESTION_TARGET', 'PAGE_TARGET', 'DURATION_TARGET',
          'PERCENT_TARGET', 'TOPIC_TARGET', 'FREE_TASK'
        )
        OR COALESCE(assignment."targetQuestionCount", 0) < 0
        OR COALESCE(assignment."targetDurationMinutes", 0) < 0
        OR COALESCE(assignment."startPage", 0) < 0
        OR COALESCE(assignment."endPage", 0) < 0
        OR (assignment."dueDate" IS NOT NULL AND assignment."dueDate"::date < assignment."taskDate"::date)
        OR ((assignment."startPage" IS NULL) <> (assignment."endPage" IS NULL))
        OR (assignment."startPage" IS NOT NULL AND assignment."endPage" < assignment."startPage")
        OR (
          COALESCE(assignment."targetQuestionCount", 0) <= 0
          AND COALESCE(assignment."targetDurationMinutes", 0) <= 0
          AND NOT (
            assignment."resourceId" IS NOT NULL
            AND assignment."startPage" > 0
            AND assignment."endPage" >= assignment."startPage"
          )
          AND NOT (
            assignment."taskType" = 'FREE_TASK'
            AND NULLIF(pg_catalog.btrim(assignment."description"), '') IS NOT NULL
          )
        )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INVALID_REQUEST';
  END IF;

  IF (
    SELECT count(DISTINCT COALESCE(assignment."resourceId", ''))
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment("resourceId" text)
  ) <> 1 THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INVALID_REQUEST';
  END IF;
  SELECT assignment."resourceId"
    INTO v_resource_id
    FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment("resourceId" text)
   LIMIT 1;

  IF v_resource_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
      FROM public.resources
     WHERE resources.id::text = v_resource_id
       AND resources.organization_id::text = p_organization_id
       AND resources.subject_id::text = p_subject_id
       AND resources.is_archived = false
       AND resources.is_deleted = false
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_RESOURCE_INVALID';
  END IF;

  IF v_resource_id IS NOT NULL THEN
    SELECT teacher_resource_assignments.id
      INTO v_resource_assignment_id
      FROM public.teacher_resource_assignments
      JOIN public.teachers
        ON teachers.id = teacher_resource_assignments.teacher_id
       AND teachers.organization_id::text = p_organization_id
       AND teachers.is_active = true
       AND teachers.branch_subject_id::text = p_subject_id
      JOIN public.resources
        ON resources.id = teacher_resource_assignments.resource_id
       AND resources.organization_id::text = p_organization_id
       AND resources.subject_id::text = p_subject_id
       AND resources.is_archived = false
       AND resources.is_deleted = false
     WHERE teacher_resource_assignments.organization_id::text = p_organization_id
       AND teacher_resource_assignments.teacher_id::text = p_teacher_id
       AND teacher_resource_assignments.resource_id::text = v_resource_id
       AND teacher_resource_assignments.is_active = true
     FOR SHARE OF teacher_resource_assignments, teachers, resources;

    IF v_resource_assignment_id IS NULL AND v_actor_role = 'TEACHER' THEN
      SELECT class_resource_assignments.id
        INTO v_resource_assignment_id
        FROM public.class_resource_assignments
        JOIN public.teacher_class_relations
          ON teacher_class_relations.organization_id::text = p_organization_id
         AND teacher_class_relations.teacher_id::text = p_teacher_id
         AND teacher_class_relations.class_id::text = p_class_id
         AND teacher_class_relations.subject_id::text = p_subject_id
         AND teacher_class_relations.is_active = true
        JOIN public.teachers
          ON teachers.id = teacher_class_relations.teacher_id
         AND teachers.user_id::text = p_actor_id
         AND teachers.organization_id::text = p_organization_id
         AND teachers.branch_subject_id::text = p_subject_id
         AND teachers.is_active = true
        JOIN public.classes
          ON classes.id = class_resource_assignments.class_id
         AND classes.organization_id::text = p_organization_id
         AND classes.is_active = true
        JOIN public.resources
          ON resources.id = class_resource_assignments.resource_id
         AND resources.organization_id::text = p_organization_id
         AND resources.subject_id::text = p_subject_id
         AND resources.is_archived = false
         AND resources.is_deleted = false
       WHERE class_resource_assignments.organization_id::text = p_organization_id
         AND class_resource_assignments.class_id::text = p_class_id
         AND class_resource_assignments.resource_id::text = v_resource_id
         AND class_resource_assignments.is_active = true
       FOR SHARE OF class_resource_assignments, teacher_class_relations, teachers, classes, resources;
    END IF;

    IF v_resource_assignment_id IS NULL THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE';
    END IF;
  END IF;

  v_request_hash := pg_catalog.md5(
    pg_catalog.jsonb_build_object(
      'classId', p_class_id,
      'actorId', p_actor_id,
      'teacherId', p_teacher_id,
      'subjectId', p_subject_id,
      'assignments', p_assignments
    )::text
  );

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_organization_id || ':' || p_idempotency_key, 0)
  );
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_organization_id || ':' || p_class_id, 1)
  );

  SELECT request_hash, response
    INTO v_existing_hash, v_existing_response
    FROM public.class_task_assignment_requests
   WHERE organization_id = p_organization_id
     AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_existing_hash <> v_request_hash THEN
      RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN pg_catalog.jsonb_set(v_existing_response, '{replayed}', 'true'::jsonb, true);
  END IF;

  IF v_resource_id IS NOT NULL AND EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "resourceTopicId" text,
        "startPage" integer,
        "endPage" integer
      )
     WHERE assignment."resourceTopicId" IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
           FROM public.resource_topics
          WHERE resource_topics.id::text = assignment."resourceTopicId"
            AND resource_topics.resource_id::text = v_resource_id
       )
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_TOPIC_INVALID';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_array_elements(p_assignments) WITH ORDINALITY AS first_assignment(value, position)
      JOIN pg_catalog.jsonb_array_elements(p_assignments) WITH ORDINALITY AS second_assignment(value, position)
        ON first_assignment.position < second_assignment.position
     WHERE first_assignment.value->>'resourceId' IS NOT NULL
       AND first_assignment.value->>'resourceId' = second_assignment.value->>'resourceId'
       AND first_assignment.value->>'startPage' IS NOT NULL
       AND first_assignment.value->>'endPage' IS NOT NULL
       AND second_assignment.value->>'startPage' IS NOT NULL
       AND second_assignment.value->>'endPage' IS NOT NULL
       AND (first_assignment.value->>'startPage')::integer <= (second_assignment.value->>'endPage')::integer
       AND (first_assignment.value->>'endPage')::integer >= (second_assignment.value->>'startPage')::integer
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_DUPLICATE';
  END IF;

  SELECT count(*)::integer
    INTO v_student_count
    FROM public.students
    JOIN public.users
      ON users.id = students.user_id
     AND users.organization_id::text = p_organization_id
     AND users.role = 'STUDENT'
     AND users.is_active = true
   WHERE students.organization_id::text = p_organization_id
     AND students.class_id::text = p_class_id
     AND students.is_active = true;
  IF v_student_count = 0 THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_NO_ACTIVE_STUDENTS';
  END IF;

  IF v_resource_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1
        FROM public.class_resource_assignments
       WHERE class_resource_assignments.organization_id::text = p_organization_id
         AND class_resource_assignments.class_id::text = p_class_id
         AND class_resource_assignments.resource_id::text = v_resource_id
         AND class_resource_assignments.is_active = true
    )
    AND EXISTS (
      SELECT 1
        FROM public.students
        JOIN public.users
          ON users.id = students.user_id
         AND users.organization_id::text = p_organization_id
         AND users.role = 'STUDENT'
         AND users.is_active = true
       WHERE students.organization_id::text = p_organization_id
         AND students.class_id::text = p_class_id
         AND students.is_active = true
         AND NOT EXISTS (
           SELECT 1
             FROM public.student_resource_assignments
            WHERE student_resource_assignments.organization_id::text = p_organization_id
              AND student_resource_assignments.student_id = students.id
              AND student_resource_assignments.resource_id::text = v_resource_id
              AND student_resource_assignments.is_active = true
         )
    )
  THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_RESOURCE_INVALID';
  END IF;

  IF v_resource_id IS NOT NULL AND EXISTS (
    SELECT 1
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "startPage" integer,
        "endPage" integer
      )
     WHERE assignment."startPage" IS NOT NULL
       AND assignment."endPage" IS NOT NULL
  ) THEN
    FOR v_student_id IN
      SELECT students.id::text
        FROM public.students
        JOIN public.users
          ON users.id = students.user_id
         AND users.organization_id::text = p_organization_id
         AND users.role = 'STUDENT'
         AND users.is_active = true
       WHERE students.organization_id::text = p_organization_id
         AND students.class_id::text = p_class_id
         AND students.is_active = true
       ORDER BY students.id::text
    LOOP
      PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
          pg_catalog.jsonb_build_array(p_organization_id, v_student_id, v_resource_id)::text,
          2
        )
      );
    END LOOP;
  END IF;

  IF EXISTS (
    SELECT 1
      FROM public.students
      JOIN public.users
        ON users.id = students.user_id
       AND users.organization_id::text = p_organization_id
       AND users.role = 'STUDENT'
       AND users.is_active = true
      CROSS JOIN LATERAL pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "resourceId" text,
        "taskDate" text,
        "taskType" text,
        "targetQuestionCount" integer,
        "targetDurationMinutes" integer,
        "startPage" integer,
        "endPage" integer,
        "description" text
      )
      JOIN public.tasks
        ON tasks.organization_id::text = p_organization_id
       AND tasks.student_id = students.id
       AND tasks.is_deleted = false
       AND (
         (
           assignment."resourceId" IS NOT NULL
           AND tasks.resource_id::text = assignment."resourceId"
           AND tasks.start_page IS NOT NULL
           AND tasks.end_page IS NOT NULL
           AND assignment."startPage" IS NOT NULL
           AND assignment."endPage" IS NOT NULL
           AND tasks.start_page <= assignment."endPage"
           AND tasks.end_page >= assignment."startPage"
         )
         OR (
           assignment."resourceId" IS NULL
           AND tasks.resource_id IS NULL
           AND tasks.task_date = assignment."taskDate"::date
           AND tasks.task_type = assignment."taskType"
           AND COALESCE(tasks.target_question_count, 0) = COALESCE(assignment."targetQuestionCount", 0)
           AND COALESCE(tasks.target_duration_minutes, 0) = COALESCE(assignment."targetDurationMinutes", 0)
           AND COALESCE(tasks.title, '') = COALESCE(assignment."description", '')
         )
       )
     WHERE students.organization_id::text = p_organization_id
       AND students.class_id::text = p_class_id
       AND students.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_DUPLICATE';
  END IF;

  WITH roster AS MATERIALIZED (
    SELECT students.id
      FROM public.students
      JOIN public.users
        ON users.id = students.user_id
       AND users.organization_id::text = p_organization_id
       AND users.role = 'STUDENT'
       AND users.is_active = true
     WHERE students.organization_id::text = p_organization_id
       AND students.class_id::text = p_class_id
       AND students.is_active = true
  ),
  assignment_rows AS MATERIALIZED (
    SELECT *
      FROM pg_catalog.jsonb_to_recordset(p_assignments) AS assignment(
        "resourceId" text,
        "resourceTopicId" text,
        "taskDate" text,
        "dueDate" text,
        "taskType" text,
        "targetQuestionCount" integer,
        "targetDurationMinutes" integer,
        "startPage" integer,
        "endPage" integer,
        "description" text
      )
  ),
  typed_rows AS MATERIALIZED (
    SELECT
      pg_catalog.jsonb_build_object(
        'id', 'task-' || pg_catalog.gen_random_uuid()::text,
        'organization_id', p_organization_id,
        'student_id', roster.id,
        'teacher_id', p_teacher_id,
        'subject_id', p_subject_id,
        'resource_id', assignment_rows."resourceId",
        'resource_topic_id', assignment_rows."resourceTopicId",
        'task_date', assignment_rows."taskDate",
        'start_page', assignment_rows."startPage",
        'end_page', assignment_rows."endPage",
        'due_date', assignment_rows."dueDate",
        'status', 'PLANNED',
        'task_type', assignment_rows."taskType",
        'target_question_count', COALESCE(assignment_rows."targetQuestionCount", 0),
        'target_duration_minutes', COALESCE(assignment_rows."targetDurationMinutes", 0),
        'title', assignment_rows."description",
        'is_completed', false,
        'verification_status', 'PENDING',
        'is_deleted', false
      ) AS row_data
    FROM roster
    CROSS JOIN assignment_rows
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
      task_row.id,
      task_row.organization_id,
      task_row.student_id,
      task_row.teacher_id,
      task_row.subject_id,
      task_row.resource_id,
      task_row.resource_topic_id,
      task_row.task_date,
      task_row.start_page,
      task_row.end_page,
      task_row.due_date,
      task_row.status,
      task_row.task_type,
      task_row.target_question_count,
      task_row.target_duration_minutes,
      task_row.title,
      task_row.is_completed,
      task_row.verification_status,
      task_row.is_deleted
    FROM typed_rows
    CROSS JOIN LATERAL pg_catalog.jsonb_populate_record(
      NULL::public.tasks,
      typed_rows.row_data
    ) AS task_row
    RETURNING *
  )
  SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(inserted) ORDER BY inserted.student_id, inserted.id)
    INTO v_task_rows
    FROM inserted;

  v_task_count := pg_catalog.jsonb_array_length(v_task_rows);
  IF v_task_count <> v_student_count * pg_catalog.jsonb_array_length(p_assignments) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_INCOMPLETE_RESULT';
  END IF;

  v_existing_response := pg_catalog.jsonb_build_object(
    'tasks', v_task_rows,
    'studentCount', v_student_count,
    'createdCount', v_task_count,
    'replayed', false
  );
  INSERT INTO public.class_task_assignment_requests (
    organization_id,
    idempotency_key,
    request_hash,
    response
  )
  VALUES (
    p_organization_id,
    p_idempotency_key,
    v_request_hash,
    v_existing_response
  );

  RETURN v_existing_response;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.exam_result_content_fingerprint(p_rows jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE STRICT
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
  WITH normalized_rows AS (
    SELECT
      coalesce(
        nullif(
          regexp_replace(
            lower(translate(btrim(row_data.value ->> 'student_number'), 'ÇĞİÖŞÜçğıöşü', 'CGIOSUcgiosu')),
            '[^a-z0-9]+',
            '',
            'g'
          ),
          ''
        ),
        nullif(
          regexp_replace(
            lower(translate(btrim(row_data.value ->> 'student_label'), 'ÇĞİÖŞÜçğıöşü', 'CGIOSUcgiosu')),
            '[^a-z0-9]+',
            '',
            'g'
          ),
          ''
        ),
        'row' || row_data.ordinality::text
      ) AS student_key,
      coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'subject', subject_data.subject_key,
            'correct', coalesce(subject_data.score ->> 'correct', ''),
            'incorrect', coalesce(subject_data.score ->> 'incorrect', ''),
            'question_count', coalesce(subject_data.score ->> 'question_count', '')
          )
          ORDER BY
            subject_data.subject_key,
            coalesce(subject_data.score ->> 'correct', ''),
            coalesce(subject_data.score ->> 'incorrect', ''),
            coalesce(subject_data.score ->> 'question_count', '')
        )
        FROM (
          SELECT
            score,
            coalesce(
              nullif(
                regexp_replace(
                  lower(translate(btrim(score ->> 'subject_id'), 'ÇĞİÖŞÜçğıöşü', 'CGIOSUcgiosu')),
                  '[^a-z0-9]+',
                  '',
                  'g'
                ),
                ''
              ),
              nullif(
                regexp_replace(
                  lower(translate(btrim(score ->> 'subject_name'), 'ÇĞİÖŞÜçğıöşü', 'CGIOSUcgiosu')),
                  '[^a-z0-9]+',
                  '',
                  'g'
                ),
                ''
              ),
              'unknown'
            ) AS subject_key
          FROM jsonb_array_elements(
            CASE
              WHEN jsonb_typeof(row_data.value -> 'subject_scores') = 'array'
                THEN row_data.value -> 'subject_scores'
              ELSE '[]'::jsonb
            END
          ) AS score
        ) AS subject_data
      ), '[]'::jsonb) AS subjects
    FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS row_data(value, ordinality)
  )
  SELECT encode(
    extensions.digest(
      coalesce(
        jsonb_agg(
          jsonb_build_object('student', student_key, 'subjects', subjects)
          ORDER BY student_key, subjects::text
        ),
        '[]'::jsonb
      )::text,
      'sha256'
    ),
    'hex'
  )
  FROM normalized_rows;
$function$
;

CREATE OR REPLACE FUNCTION public.limit_8a_homework_approval(org text, actor text, task_id text, approved boolean, expected text)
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

CREATE OR REPLACE FUNCTION public.limit_8a_homework_closed_topics(org text, target_class text, book text)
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

CREATE OR REPLACE FUNCTION public.limit_8a_homework_create(org text, actor text, key text, input jsonb)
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

CREATE OR REPLACE FUNCTION public.limit_8a_homework_details(org text, ids text[])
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

CREATE OR REPLACE FUNCTION public.limit_8a_homework_submit(org text, actor text, key text, input jsonb)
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

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
    new.updated_at = now();
    return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_actor_role(org text, actor text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT role::text FROM public.users WHERE organization_id = org AND id = actor AND is_active
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_approval(org text, actor text, task_id text, approved boolean, expected text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  task public.tasks;
  role text := public.test_homework_actor_role(org, actor);
BEGIN
  SELECT * INTO task FROM public.tasks t WHERE t.organization_id = org AND t.id = task_id
    AND t.task_type::text = 'TEST_TARGET' AND NOT t.is_deleted FOR UPDATE;
  IF NOT FOUND OR approved IS NULL OR role IS NULL OR role NOT IN ('ADMIN','TEACHER') OR (role = 'TEACHER' AND NOT
      public.test_homework_teacher_scope(org, actor, task.teacher_id, task.student_id, task.subject_id)) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF NOT task.is_completed OR task.verification_status::text IS DISTINCT FROM expected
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

CREATE OR REPLACE FUNCTION public.test_homework_catalog_save(org text, actor text, input jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  book public.resources;
  topic public.resource_topics;
  test public.resource_tests;
  unit uuid;
  page_first integer := (input->>'startPage')::integer;
  page_last integer := (input->>'endPage')::integer;
  unit_name text := nullif(trim(input->>'unitName'), '');
BEGIN
  IF public.test_homework_actor_role(org, actor) IS DISTINCT FROM 'ADMIN' THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO book FROM public.resources WHERE organization_id = org AND id = input->>'resourceId'
    AND NOT is_deleted AND NOT is_archived FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TEST_HOMEWORK_RESOURCE_UNAVAILABLE' USING ERRCODE = 'PT404'; END IF;
  SELECT * INTO topic FROM public.resource_topics WHERE organization_id = org AND resource_id = book.id
    AND id = input->>'topicId' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TEST_HOMEWORK_TOPIC_UNAVAILABLE' USING ERRCODE = 'PT404'; END IF;
  IF num_nonnulls(page_first,page_last) <> 0 AND (num_nonnulls(page_first,page_last) <> 2
    OR page_first < greatest(book.start_page, topic.start_page, 1)
    OR page_last > least(book.end_page, topic.end_page) OR page_last < page_first) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_PAGE_RANGE' USING ERRCODE = '22023';
  END IF;
  IF unit_name IS NOT NULL THEN
    INSERT INTO public.resource_units (organization_id, resource_id, code, name)
      VALUES (org, book.id, lower(unit_name), unit_name)
      ON CONFLICT (organization_id, resource_id, code) DO NOTHING;
    SELECT id INTO unit FROM public.resource_units WHERE organization_id = org AND resource_id = book.id
      AND code = lower(unit_name) AND archived_at IS NULL;
    IF unit IS NULL OR (topic.resource_unit_id IS NOT NULL AND topic.resource_unit_id <> unit) THEN
      RAISE EXCEPTION 'TEST_HOMEWORK_UNIT_CHANGED' USING ERRCODE = 'PT409';
    END IF;
    UPDATE public.resource_topics SET resource_unit_id = unit WHERE organization_id = org AND id = topic.id
      AND resource_unit_id IS NULL;
  END IF;
  IF input->>'id' IS NULL THEN
    INSERT INTO public.resource_tests (organization_id, resource_id, resource_topic_id, test_number,
      question_count, start_page, end_page, state, evidence_ref)
    VALUES (org, book.id, topic.id, (input->>'testNumber')::int, (input->>'questionCount')::int,
      page_first, page_last, input->>'state', input->>'evidenceRef') RETURNING * INTO test;
  ELSE
    UPDATE public.resource_tests SET question_count = (input->>'questionCount')::int, start_page = page_first,
      end_page = page_last, state = input->>'state', evidence_ref = input->>'evidenceRef', revision = revision + 1
    WHERE organization_id = org AND resource_id = book.id AND resource_topic_id = topic.id
      AND id::text = input->>'id' AND revision = (input->>'expectedRevision')::int
      AND test_number = (input->>'testNumber')::int RETURNING * INTO test;
    IF NOT FOUND THEN RAISE EXCEPTION 'TEST_HOMEWORK_STALE_CATALOG' USING ERRCODE = 'PT409'; END IF;
  END IF;
  RETURN test.id;
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_catalog_snapshot(org text, book text, selections jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  snapshot jsonb;
BEGIN
  IF jsonb_typeof(selections) IS DISTINCT FROM 'array'
      OR jsonb_array_length(selections) NOT BETWEEN 1 AND 100
      OR (SELECT count(DISTINCT v->>'resourceTestId') FROM jsonb_array_elements(selections) v)
         <> jsonb_array_length(selections) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_SELECTION' USING ERRCODE = '22023';
  END IF;
  PERFORM t.id
  FROM public.resource_tests t JOIN public.resource_topics q
    ON q.organization_id = t.organization_id AND q.id = t.resource_topic_id AND q.resource_id = book
  LEFT JOIN public.resource_units u
    ON u.organization_id = q.organization_id AND u.id = q.resource_unit_id
  WHERE t.organization_id = org AND t.resource_id = book AND t.state = 'PUBLISHED'
    AND (u.id IS NULL OR u.archived_at IS NULL)
    AND EXISTS (SELECT 1 FROM jsonb_array_elements(selections) v
      WHERE v->>'resourceTestId' = t.id::text AND v->>'expectedRevision' = t.revision::text)
  ORDER BY t.id FOR SHARE OF t, q;
  SELECT jsonb_agg(jsonb_build_object(
    'resourceTestId', t.id, 'resourceTopicId', q.id, 'topicName', q.name,
    'unitId', u.id, 'unitName', u.name, 'testNumber', t.test_number,
    'questionCount', t.question_count, 'startPage', t.start_page, 'endPage', t.end_page,
    'catalogRevision', t.revision) ORDER BY u.sort_order NULLS LAST, q.sort_order, q.id, t.test_number, t.id)
  INTO snapshot
  FROM public.resource_tests t JOIN public.resource_topics q
    ON q.organization_id = t.organization_id AND q.id = t.resource_topic_id AND q.resource_id = book
  LEFT JOIN public.resource_units u ON u.organization_id = q.organization_id AND u.id = q.resource_unit_id
  WHERE t.organization_id = org AND t.resource_id = book AND t.state = 'PUBLISHED'
    AND (u.id IS NULL OR u.archived_at IS NULL)
    AND EXISTS (SELECT 1 FROM jsonb_array_elements(selections) v
      WHERE v->>'resourceTestId' = t.id::text AND v->>'expectedRevision' = t.revision::text);
  IF coalesce(jsonb_array_length(snapshot), 0) <> jsonb_array_length(selections) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_STALE_CATALOG' USING ERRCODE = 'PT409';
  END IF;
  RETURN snapshot;
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_catalog_visible(org text, actor text, book text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.teachers t
    JOIN public.resources r ON r.id = book AND r.organization_id = t.organization_id AND NOT r.is_deleted
    WHERE t.organization_id = org AND t.user_id = actor AND t.is_active
      AND public.test_homework_actor_role(org, actor) = 'TEACHER'
      AND (EXISTS (SELECT 1 FROM public.teacher_resource_assignments a WHERE a.organization_id = org
        AND a.teacher_id = t.id AND a.resource_id = book AND a.is_active)
        OR EXISTS (SELECT 1 FROM public.students s WHERE s.organization_id = org AND s.is_active
          AND public.test_homework_teacher_scope(org, actor, t.id, s.id, r.subject_id)
          AND (EXISTS (SELECT 1 FROM public.student_resource_assignments a WHERE a.organization_id = org
            AND a.student_id = s.id AND a.resource_id = book AND a.is_active)
            OR EXISTS (SELECT 1 FROM public.class_resource_assignments a WHERE a.organization_id = org
              AND a.class_id = s.class_id AND a.resource_id = book AND a.is_active)))))
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_create(org text, actor text, key text, input jsonb)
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
  IF actor_role IS NULL OR actor_role NOT IN ('ADMIN','TEACHER') THEN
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

CREATE OR REPLACE FUNCTION public.test_homework_details(org text, ids text[])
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
      'blank', p.blank_count, 'source', p.source) END)
    ORDER BY t.task_id, t.sort_order), '[]'::jsonb)
  FROM public.task_tests t
  LEFT JOIN public.student_test_progress p ON p.organization_id = t.organization_id AND p.task_test_id = t.id
  WHERE t.organization_id = org AND t.task_id = ANY(ids) AND t.inactive_at IS NULL
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_guard_study_records()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF current_setting('app.test_homework_task_write', true) IS DISTINCT FROM 'on'
    AND EXISTS (SELECT 1 FROM public.tasks t WHERE t.organization_id = NEW.organization_id
      AND t.id = NEW.task_id AND t.task_type::text = 'TEST_TARGET') THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_USE_TRANSACTION' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_guard_tasks()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF current_setting('app.test_homework_task_write', true) IS DISTINCT FROM 'on' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.task_type::text = 'TEST_TARGET' THEN
        RAISE EXCEPTION 'TEST_HOMEWORK_USE_TRANSACTION' USING ERRCODE = '42501';
      END IF;
    ELSIF (OLD.task_type::text = 'TEST_TARGET' OR NEW.task_type::text = 'TEST_TARGET') THEN
      RAISE EXCEPTION 'TEST_HOMEWORK_USE_TRANSACTION' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_legacy_apply(org text, actor text, key text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  task public.tasks;
  plan jsonb;
  response jsonb;
  conversion uuid;
  role text := public.test_homework_actor_role(org, actor);
  mode text;
BEGIN
  SELECT * INTO task FROM public.tasks WHERE organization_id = org AND id = input->>'taskId' AND NOT is_deleted FOR UPDATE;
  IF NOT FOUND OR role IS NULL OR role NOT IN ('ADMIN','TEACHER') OR (role = 'TEACHER' AND NOT
      public.test_homework_teacher_scope(org, actor, task.teacher_id, task.student_id, task.subject_id)) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  response := public.test_homework_request(org, actor, 'conversion', key, input);
  IF response IS NOT NULL THEN RETURN response || '{"replayed":true}'::jsonb; END IF;
  SELECT id INTO conversion FROM public.legacy_task_test_conversions l WHERE l.organization_id = org
    AND l.task_id = task.id AND l.plan_hash = input->>'fingerprint' AND l.approved_by = actor AND l.reverted_at IS NULL;
  IF conversion IS NOT NULL THEN
    response := jsonb_build_object('conversionId',conversion,'taskId',task.id,'replayed',true);
  ELSE
    plan := public.test_homework_legacy_preview(org, actor, input);
    mode := plan->>'mode';
    IF mode NOT IN ('CONVERT','HISTORICAL') OR plan->>'fingerprint' IS DISTINCT FROM input->>'fingerprint'
        OR input->>'evidenceRef' IS NULL THEN
      RAISE EXCEPTION 'TEST_HOMEWORK_STALE_CONVERSION' USING ERRCODE = 'PT409';
    END IF;
    INSERT INTO public.legacy_task_test_conversions (organization_id, task_id, plan_hash, approved_by,
      before_state, evidence_ref, mode) VALUES (org, task.id, plan->>'fingerprint', actor,
      to_jsonb(task), input->>'evidenceRef', mode) RETURNING id INTO conversion;
    PERFORM set_config('app.test_homework_task_write','on',true);
    IF mode = 'CONVERT' THEN
      UPDATE public.tasks SET task_type = 'TEST_TARGET', start_page = NULL, end_page = NULL,
        target_question_count = (SELECT sum((v->>'questionCount')::integer) FROM jsonb_array_elements(plan->'tests') v),
        updated_at = now() WHERE organization_id = org AND id = task.id;
    END IF;
    INSERT INTO public.task_tests (organization_id, task_id, student_id, resource_id, resource_test_id,
      snapshot, question_count, sort_order, origin, conversion_id)
      SELECT org, task.id, task.student_id, task.resource_id, (v->>'resourceTestId')::uuid, v,
        (v->>'questionCount')::integer, ordinality, CASE WHEN mode='CONVERT' THEN 'ASSIGNED' ELSE 'LEGACY_REVIEWED' END, conversion
      FROM jsonb_array_elements(plan->'tests') WITH ORDINALITY a(v, ordinality);
    PERFORM set_config('app.test_homework_task_write','off',true);
    response := jsonb_build_object('conversionId',conversion,'taskId',task.id,'mode',mode,'replayed',false);
  END IF;
  UPDATE public.homework_write_requests SET result = response WHERE organization_id = org AND actor_id = actor
    AND operation = 'conversion' AND request_key = key;
  RETURN response;
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_legacy_preview(org text, actor text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  task public.tasks;
  role text := public.test_homework_actor_role(org, actor);
  snapshots jsonb;
  records jsonb;
  mode text;
  book public.resources;
  fingerprint text;
BEGIN
  SELECT * INTO task FROM public.tasks WHERE organization_id = org AND id = input->>'taskId' AND NOT is_deleted;
  IF NOT FOUND OR role IS NULL OR role NOT IN ('ADMIN','TEACHER') OR (role = 'TEACHER' AND NOT
      public.test_homework_teacher_scope(org, actor, task.teacher_id, task.student_id, task.subject_id)) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.legacy_task_test_conversions l
    WHERE l.organization_id = org AND l.task_id = task.id AND l.reverted_at IS NULL) THEN
    RETURN jsonb_build_object('mode','APPLIED','taskId',task.id);
  END IF;
  IF task.task_type::text = 'TEST_TARGET' OR task.resource_id IS NULL OR task.start_page IS NULL OR task.end_page IS NULL THEN
    RETURN jsonb_build_object('mode','REVIEW','reason','Ödevde doğrulanabilir kitap ve sayfa aralığı gerekli.');
  END IF;
  SELECT * INTO book FROM public.resources WHERE id = task.resource_id AND organization_id = org;
  IF NOT FOUND OR book.subject_id IS DISTINCT FROM task.subject_id THEN
    RETURN jsonb_build_object('mode','REVIEW','reason','Kitap ve ders ilişkisi doğrulanamadı.');
  END IF;
  snapshots := public.test_homework_catalog_snapshot(org, task.resource_id, input->'testSelections');
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(snapshots) v WHERE v->>'startPage' IS NULL OR v->>'endPage' IS NULL
    OR (v->>'startPage')::int < task.start_page OR (v->>'endPage')::int > task.end_page)
    OR (SELECT range_agg(int8range((v->>'startPage')::bigint, (v->>'endPage')::bigint + 1, '[)'))
      FROM jsonb_array_elements(snapshots) v) IS DISTINCT FROM int8multirange(int8range(task.start_page, task.end_page::bigint + 1, '[)'))
  THEN
    RETURN jsonb_build_object('mode','REVIEW','reason','Seçili testlerin sayfa kapsamı eski ödevle tam eşleşmiyor.', 'tests',snapshots);
  END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.id),'[]'::jsonb) INTO records FROM public.study_records s
    WHERE s.organization_id = org AND s.task_id = task.id;
  mode := CASE WHEN task.status::text = 'PLANNED' AND NOT task.is_completed AND task.verification_status = 'PENDING'
    AND task.class_assignment_batch_id IS NULL AND coalesce(task.assignment_kind,'INDIVIDUAL') IN ('INDIVIDUAL','MAKEUP')
    AND NOT book.is_archived AND NOT book.is_deleted AND jsonb_array_length(records) = 0 THEN 'CONVERT'
    ELSE 'HISTORICAL' END;
  fingerprint := encode(sha256(convert_to(jsonb_build_array(org,actor,to_jsonb(task),snapshots,records,
    input->>'evidenceRef',mode)::text,'UTF8')),'hex');
  RETURN jsonb_build_object('mode',mode,'taskId',task.id,'fingerprint',fingerprint,'tests',snapshots,
    'taskStatus',task.status,'verificationStatus',task.verification_status,'startPage',task.start_page,'endPage',task.end_page);
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_legacy_revert(org text, actor text, task_id text, conversion_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  task public.tasks;
  original public.tasks;
  item public.legacy_task_test_conversions;
  role text := public.test_homework_actor_role(org, actor);
BEGIN
  SELECT * INTO task FROM public.tasks t WHERE t.organization_id = org AND t.id = task_id FOR UPDATE;
  IF NOT FOUND OR role IS NULL OR role NOT IN ('ADMIN','TEACHER') OR (role = 'TEACHER' AND NOT
      public.test_homework_teacher_scope(org, actor, task.teacher_id, task.student_id, task.subject_id)) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO item FROM public.legacy_task_test_conversions l WHERE l.organization_id = org
    AND l.task_id = task.id AND l.id = conversion_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'TEST_HOMEWORK_CONVERSION_UNAVAILABLE' USING ERRCODE = 'PT404'; END IF;
  IF item.reverted_at IS NOT NULL THEN RETURN jsonb_build_object('replayed',true); END IF;
  IF item.mode = 'CONVERT' AND (task.is_completed OR task.verification_status <> 'PENDING'
    OR EXISTS (SELECT 1 FROM public.student_test_progress p WHERE p.organization_id = org AND p.task_id = task.id)) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_LOCKED' USING ERRCODE = 'PT409';
  END IF;
  PERFORM set_config('app.test_homework_task_write','on',true);
  IF item.mode = 'CONVERT' THEN
    original := jsonb_populate_record(NULL::public.tasks, item.before_state);
    UPDATE public.tasks SET task_type = original.task_type, start_page = original.start_page, end_page = original.end_page,
      target_question_count = original.target_question_count, updated_at = now()
      WHERE organization_id = org AND id = task.id;
  END IF;
  UPDATE public.task_tests tt SET inactive_at = now()
    WHERE tt.organization_id = org AND tt.task_id = task.id AND tt.conversion_id = item.id;
  UPDATE public.legacy_task_test_conversions SET reverted_at = now(), reverted_by = actor
    WHERE organization_id = org AND id = item.id;
  PERFORM set_config('app.test_homework_task_write','off',true);
  RETURN jsonb_build_object('replayed',false);
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_legacy_submit(org text, actor text, key text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  task public.tasks;
  work public.study_records;
  response jsonb;
  page_first integer := (input->>'completedStartPage')::integer;
  page_last integer := (input->>'completedEndPage')::integer;
  questions integer := (input->>'actualQuestionCount')::integer;
  minutes integer := (input->>'actualDurationMinutes')::integer;
  is_done boolean;
  next_status public.tasks.status%TYPE;
  now_at timestamptz := statement_timestamp();
  today date := (now_at AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
  SELECT t.* INTO task FROM public.tasks t
    JOIN public.students s ON s.id = t.student_id AND s.organization_id = org AND s.user_id = actor AND s.is_active
    WHERE t.organization_id = org AND t.id = input->>'dailyTaskId' AND NOT t.is_deleted
      AND t.task_type::text <> 'TEST_TARGET' FOR UPDATE OF t;
  IF NOT FOUND OR public.test_homework_actor_role(org, actor) IS DISTINCT FROM 'STUDENT'
    OR EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id = org AND e.task_id = task.id) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  response := public.test_homework_request(org, actor, 'legacy-submit', key, input);
  IF response IS NOT NULL THEN RETURN response || '{"replayed":true,"newlyCompleted":false}'::jsonb; END IF;
  IF task.verification_status = 'VERIFIED' THEN RAISE EXCEPTION 'TEST_HOMEWORK_LOCKED' USING ERRCODE = 'PT409'; END IF;
  IF questions IS NULL OR questions < 0 OR minutes IS NULL OR minutes NOT BETWEEN 0 AND 1440
    OR num_nonnulls(page_first,page_last) = 1
    OR (page_first IS NOT NULL AND (page_first < 1 OR page_last < page_first OR
      (task.start_page IS NOT NULL AND task.end_page IS NOT NULL AND (page_first < task.start_page OR page_last > task.end_page)))) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_SUBMISSION' USING ERRCODE = '22023';
  END IF;
  IF task.resource_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.resources r WHERE r.organization_id = org
    AND r.id = task.resource_id AND (page_first IS NULL OR
      (page_first >= coalesce(nullif(r.start_page,0),1) AND page_last <= coalesce(nullif(r.end_page,0),page_last)))) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.study_records (id, organization_id, student_id, resource_id, subject_id, task_id, studied_on,
    start_page, end_page, actual_question_count, duration_minutes, notes, is_deleted)
    VALUES ('supabase-study-record-' || gen_random_uuid(), org, task.student_id, task.resource_id, task.subject_id,
      task.id, today, page_first, page_last, questions, minutes, input->>'studentNotes', false)
    RETURNING * INTO work;
  IF task.start_page IS NOT NULL AND task.end_page IS NOT NULL AND task.start_page <= task.end_page THEN
    SELECT coalesce(range_agg(int8range(s.start_page, s.end_page::bigint + 1,'[)'))
      @> int8range(task.start_page,task.end_page::bigint + 1,'[)'), false) INTO is_done
      FROM public.study_records s WHERE s.organization_id = org AND s.task_id = task.id AND s.student_id = task.student_id
        AND NOT s.is_deleted AND s.start_page > 0 AND s.end_page >= s.start_page;
  ELSIF task.target_question_count > 0 THEN
    SELECT coalesce(sum(s.actual_question_count),0) >= task.target_question_count INTO is_done
      FROM public.study_records s WHERE s.organization_id = org AND s.task_id = task.id AND s.student_id = task.student_id AND NOT s.is_deleted;
  ELSE
    is_done := task.is_completed OR coalesce((input->>'completeTask')::boolean,false);
  END IF;
  next_status := CASE WHEN is_done THEN CASE WHEN task.is_completed THEN task.status::text
      WHEN today > coalesce(task.due_date,task.task_date) THEN 'LATE_COMPLETED' ELSE 'COMPLETED' END
    ELSE 'IN_PROGRESS' END;
  response := jsonb_build_object('newlyCompleted',is_done AND NOT task.is_completed,'replayed',false);
  UPDATE public.tasks SET is_completed = is_done, status = next_status,
    student_completed_at = CASE WHEN is_done THEN coalesce(task.student_completed_at,now_at) ELSE NULL END,
    original_task_date = CASE WHEN is_done THEN coalesce(task.original_task_date,task.task_date) ELSE task.original_task_date END,
    verification_status = 'PENDING', updated_at = now_at
    WHERE organization_id = org AND id = task.id RETURNING * INTO task;
  response := response || jsonb_build_object('task',to_jsonb(task),'record',to_jsonb(work));
  UPDATE public.homework_write_requests SET result = response
    WHERE organization_id = org AND actor_id = actor AND operation = 'legacy-submit' AND request_key = key;
  RETURN response;
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_manage(org text, actor text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  role text := public.test_homework_actor_role(org, actor);
  task public.tasks;
  first_task public.tasks;
  targets text[];
  target text;
  batch_id uuid;
  change_tests boolean := coalesce(jsonb_array_length(input->'testSelections'), 0) > 0;
  deleting boolean := coalesce((input->>'delete')::boolean, false);
  snapshots jsonb;
  start_day date := (input->>'taskDate')::date;
  due_day date := (input->>'dueDate')::date;
BEGIN
  IF role IS NULL OR role NOT IN ('ADMIN','TEACHER') THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF nullif(input->>'assignmentId','') IS NOT NULL THEN
    SELECT b.id INTO batch_id FROM public.class_task_assignment_batches b WHERE b.organization_id = org
      AND b.idempotency_key = input->>'assignmentId';
    IF NOT FOUND THEN RAISE EXCEPTION 'TEST_HOMEWORK_NOT_FOUND' USING ERRCODE = 'PT404'; END IF;
    SELECT array_agg(t.id ORDER BY t.id) INTO targets FROM public.tasks t WHERE t.organization_id = org
      AND t.class_assignment_batch_id = batch_id AND NOT t.is_deleted;
  ELSE
    targets := ARRAY[nullif(input->>'taskId','')];
  END IF;
  IF coalesce(cardinality(targets), 0) = 0 OR targets[1] IS NULL THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_NOT_FOUND' USING ERRCODE = 'PT404';
  END IF;
  FOREACH target IN ARRAY targets LOOP
    SELECT * INTO task FROM public.tasks t WHERE t.organization_id = org AND t.id = target
      AND NOT t.is_deleted AND t.task_type::text = 'TEST_TARGET' FOR UPDATE;
    IF NOT FOUND OR task.class_assignment_batch_id IS DISTINCT FROM batch_id
      OR (role = 'TEACHER' AND NOT public.test_homework_teacher_scope(org,actor,task.teacher_id,task.student_id,task.subject_id)) THEN
      RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
    END IF;
    IF task.status::text <> 'PLANNED' OR task.is_completed OR task.verification_status <> 'PENDING'
      OR EXISTS (SELECT 1 FROM public.student_test_progress p WHERE p.organization_id = org AND p.task_id = task.id) THEN
      RAISE EXCEPTION 'TEST_HOMEWORK_LOCKED' USING ERRCODE = 'PT409';
    END IF;
    IF first_task.id IS NULL THEN first_task := task; END IF;
    IF task.resource_id IS DISTINCT FROM first_task.resource_id THEN
      RAISE EXCEPTION 'TEST_HOMEWORK_INCONSISTENT_BATCH' USING ERRCODE = 'PT409';
    END IF;
  END LOOP;
  IF NOT deleting AND (start_day IS NULL OR due_day IS NULL OR due_day < start_day
    OR input->>'resourceId' IS DISTINCT FROM first_task.resource_id) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_EDIT' USING ERRCODE = '22023';
  END IF;
  IF change_tests AND NOT deleting THEN
    snapshots := public.test_homework_catalog_snapshot(org, first_task.resource_id, input->'testSelections');
  END IF;

  PERFORM set_config('app.test_homework_task_write', 'on', true);
  IF deleting THEN
    UPDATE public.tasks SET is_deleted = true, updated_at = now() WHERE organization_id = org AND id = ANY(targets);
  ELSE
    UPDATE public.tasks SET task_date = start_day, due_date = due_day, title = input->>'description', updated_at = now(),
      target_question_count = CASE WHEN change_tests THEN
        (SELECT sum((v->>'questionCount')::int) FROM jsonb_array_elements(snapshots) v) ELSE target_question_count END
      WHERE organization_id = org AND id = ANY(targets);
    IF change_tests THEN
      UPDATE public.task_tests SET inactive_at = now() WHERE organization_id = org AND task_id = ANY(targets)
        AND origin = 'ASSIGNED' AND inactive_at IS NULL;
      INSERT INTO public.task_tests (organization_id, task_id, student_id, resource_id,
        resource_test_id, snapshot, question_count, sort_order, conversion_id)
      SELECT org, t.id, t.student_id, t.resource_id, (v->>'resourceTestId')::uuid, v, (v->>'questionCount')::int, ordinality,
        l.id
        FROM public.tasks t CROSS JOIN jsonb_array_elements(snapshots) WITH ORDINALITY a(v, ordinality)
        LEFT JOIN public.legacy_task_test_conversions l ON l.organization_id = t.organization_id AND l.task_id = t.id
          AND l.mode = 'CONVERT' AND l.reverted_at IS NULL
        WHERE t.organization_id = org AND t.id = ANY(targets);
    END IF;
  END IF;
  PERFORM set_config('app.test_homework_task_write', 'off', true);
  RETURN jsonb_build_object('taskIds',targets);
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_request(org text, actor text, op text, key text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE entry public.homework_write_requests;
BEGIN
  INSERT INTO public.homework_write_requests (organization_id, actor_id, operation, request_key, request_body)
    VALUES (org, actor, op, key, payload) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT entry FROM public.homework_write_requests r
    WHERE r.organization_id = org AND r.actor_id = actor AND r.operation = op AND r.request_key = key
    FOR UPDATE;
  IF entry.request_body IS DISTINCT FROM payload THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_IDEMPOTENCY_CONFLICT' USING ERRCODE = 'PT409';
  END IF;
  RETURN entry.result;
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_submit(org text, actor text, key text, input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  task public.tasks;
  item public.task_tests;
  progress public.student_test_progress;
  submission jsonb;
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
    WHERE t.organization_id = org AND t.id = input->>'taskId' AND NOT t.is_deleted AND t.task_type::text = 'TEST_TARGET'
    FOR UPDATE OF t;
  IF NOT FOUND OR public.test_homework_actor_role(org, actor) IS DISTINCT FROM 'STUDENT'
      OR EXISTS (SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id = org AND e.task_id = task.id) THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(input->'entries') IS DISTINCT FROM 'array' OR jsonb_array_length(input->'entries') NOT BETWEEN 1 AND 100
      OR (SELECT count(DISTINCT v->>'taskTestId') FROM jsonb_array_elements(input->'entries') v) <> jsonb_array_length(input->'entries') THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_INVALID_SUBMISSION' USING ERRCODE = '22023';
  END IF;
  input := input || jsonb_build_object('entries', (
    SELECT jsonb_agg(v ORDER BY v->>'taskTestId') FROM jsonb_array_elements(input->'entries') v));
  output := public.test_homework_request(org, actor, 'submit', key, input);
  IF output IS NOT NULL THEN RETURN output || '{"replayed":true,"newlyCompleted":false}'::jsonb; END IF;
  IF task.verification_status = 'VERIFIED' THEN
    RAISE EXCEPTION 'TEST_HOMEWORK_LOCKED' USING ERRCODE = 'PT409';
  END IF;
  PERFORM set_config('app.test_homework_task_write', 'on', true);
  FOR submission IN SELECT v FROM jsonb_array_elements(input->'entries') v LOOP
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
        coalesce(c+w,0), minutes, submission->>'notes', false)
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
  did_complete := NOT task.is_completed AND assigned_count > 0 AND assigned_count = submitted_count;
  next_status := CASE WHEN assigned_count = submitted_count AND assigned_count > 0 THEN
      CASE WHEN task.is_completed THEN task.status::text WHEN today > coalesce(task.due_date, task.task_date)
        THEN 'LATE_COMPLETED' ELSE 'COMPLETED' END
      WHEN submitted_count > 0 THEN 'IN_PROGRESS' ELSE 'PLANNED' END;
  UPDATE public.tasks SET is_completed = assigned_count > 0 AND assigned_count = submitted_count,
    status = next_status,
    student_completed_at = CASE WHEN assigned_count > 0 AND assigned_count = submitted_count
      THEN coalesce(task.student_completed_at, now_at) ELSE NULL END,
    verification_status = 'PENDING', updated_at = now_at
    WHERE organization_id = org AND id = task.id RETURNING * INTO task;
  PERFORM set_config('app.test_homework_task_write', 'off', true);
  output := jsonb_build_object('task', to_jsonb(task), 'tests', public.test_homework_details(org, ARRAY[task.id]),
    'newlyCompleted', did_complete, 'replayed', false);
  UPDATE public.homework_write_requests SET result = output
    WHERE organization_id = org AND actor_id = actor AND operation = 'submit' AND request_key = key;
  RETURN output;
END
$function$
;

CREATE OR REPLACE FUNCTION public.test_homework_teacher_scope(org text, actor text, teacher text, student text, subject text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.teachers t
    JOIN public.students s ON s.organization_id = t.organization_id AND s.id = student AND s.is_active
    JOIN public.users u ON u.organization_id = s.organization_id AND u.id = s.user_id AND u.is_active AND u.role = 'STUDENT'
    WHERE t.organization_id = org AND t.id = teacher AND t.user_id = actor AND t.is_active
      AND (
        EXISTS (SELECT 1 FROM public.teacher_student_relations l
          WHERE l.organization_id = org AND l.teacher_id = teacher AND l.student_id = student AND l.is_active
            AND (l.relation_type = 'PRIVATE_TUTOR' OR t.branch_subject_id = subject))
        OR (t.branch_subject_id = subject AND EXISTS (SELECT 1 FROM public.teacher_class_relations l
          JOIN public.classes c ON c.id = l.class_id AND c.organization_id = l.organization_id AND c.is_active
          WHERE l.organization_id = org AND l.teacher_id = teacher AND l.class_id = s.class_id
            AND l.subject_id = subject AND l.is_active))
      )
  )
$function$
;

ROLLBACK;
