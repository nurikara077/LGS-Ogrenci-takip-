CREATE TABLE IF NOT EXISTS public.class_task_assignment_requests (
  organization_id text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, idempotency_key)
);

ALTER TABLE public.class_task_assignment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_task_assignment_requests FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.class_task_assignment_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.class_task_assignment_requests TO service_role;

CREATE INDEX IF NOT EXISTS tasks_active_page_assignment_lookup_idx
  ON public.tasks (
    organization_id,
    student_id,
    resource_id,
    start_page,
    end_page
  )
  WHERE is_deleted = false
    AND resource_id IS NOT NULL
    AND start_page IS NOT NULL
    AND end_page IS NOT NULL;

CREATE OR REPLACE FUNCTION public.guard_task_page_assignment_overlap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
DECLARE
  v_excluded_task_id text;
BEGIN
  IF NEW.is_deleted IS DISTINCT FROM false
    OR NEW.resource_id IS NULL
    OR NEW.start_page IS NULL
    OR NEW.end_page IS NULL THEN
    RETURN NEW;
  END IF;

  v_excluded_task_id := CASE WHEN TG_OP = 'UPDATE' THEN OLD.id ELSE NEW.id END;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      pg_catalog.jsonb_build_array(
        NEW.organization_id::text,
        NEW.student_id::text,
        NEW.resource_id::text
      )::text,
      2
    )
  );

  IF EXISTS (
    SELECT 1
      FROM public.tasks
     WHERE tasks.organization_id::text = NEW.organization_id::text
       AND tasks.student_id::text = NEW.student_id::text
       AND tasks.resource_id::text = NEW.resource_id::text
       AND tasks.is_deleted = false
       AND tasks.start_page IS NOT NULL
       AND tasks.end_page IS NOT NULL
       AND tasks.id IS DISTINCT FROM v_excluded_task_id
       AND tasks.start_page <= NEW.end_page
       AND tasks.end_page >= NEW.start_page
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_DUPLICATE';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS tasks_guard_page_assignment_overlap ON public.tasks;
CREATE TRIGGER tasks_guard_page_assignment_overlap
BEFORE INSERT OR UPDATE OF
  organization_id,
  student_id,
  resource_id,
  start_page,
  end_page,
  is_deleted
ON public.tasks
FOR EACH ROW
EXECUTE FUNCTION public.guard_task_page_assignment_overlap();

REVOKE ALL ON FUNCTION public.guard_task_page_assignment_overlap() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_task_page_assignment_overlap() TO service_role;

CREATE OR REPLACE FUNCTION public.create_class_tasks_atomic(
  p_actor_id text,
  p_organization_id text,
  p_class_id text,
  p_teacher_id text,
  p_subject_id text,
  p_idempotency_key text,
  p_assignments jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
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
$function$;

REVOKE ALL ON FUNCTION public.create_class_tasks_atomic(text, text, text, text, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_class_tasks_atomic(text, text, text, text, text, text, jsonb)
  TO service_role;
