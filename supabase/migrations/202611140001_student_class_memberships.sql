CREATE TABLE public.student_class_memberships (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  organization_id text NOT NULL,
  student_id text NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  class_id text NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  joined_at timestamptz,
  left_at timestamptz,
  verification_status text NOT NULL CHECK (
    verification_status IN ('VERIFIED', 'NEEDS_REVIEW')
  ),
  evidence text,
  verified_by text REFERENCES public.users(id) ON DELETE RESTRICT,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CHECK (joined_at IS NULL OR left_at IS NULL OR left_at >= joined_at),
  CHECK (
    (verification_status = 'VERIFIED' AND joined_at IS NOT NULL
      AND evidence IS NOT NULL AND verified_at IS NOT NULL)
    OR
    (verification_status = 'NEEDS_REVIEW' AND joined_at IS NULL)
  )
);

CREATE UNIQUE INDEX student_class_memberships_one_open_episode_idx
  ON public.student_class_memberships (organization_id, student_id)
  WHERE left_at IS NULL;

CREATE INDEX student_class_memberships_history_lookup_idx
  ON public.student_class_memberships (organization_id, student_id, class_id, joined_at);

ALTER TABLE public.student_class_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_class_memberships FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.student_class_memberships FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.student_class_memberships TO service_role;

INSERT INTO public.student_class_memberships (
  organization_id,
  student_id,
  class_id,
  joined_at,
  verification_status,
  evidence
)
SELECT
  student.organization_id::text,
  student.id::text,
  student.class_id::text,
  NULL,
  'NEEDS_REVIEW',
  'LEGACY_JOIN_DATE_UNKNOWN'
FROM public.students AS student
WHERE student.class_id IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE TABLE public.student_class_membership_audit (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  organization_id text NOT NULL,
  student_id text NOT NULL REFERENCES public.students(id) ON DELETE RESTRICT,
  membership_id uuid NOT NULL REFERENCES public.student_class_memberships(id) ON DELETE RESTRICT,
  actor_id text NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('JOIN_DATE_VERIFIED')),
  previous_value jsonb NOT NULL,
  new_value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

ALTER TABLE public.student_class_membership_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_class_membership_audit FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.student_class_membership_audit FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.student_class_membership_audit TO service_role;

CREATE OR REPLACE FUNCTION public.track_student_class_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET row_security = off
AS $function$
DECLARE
  v_old_class_id text;
  v_new_class_id text;
  v_class_id text;
  v_now timestamptz := pg_catalog.clock_timestamp();
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_old_class_id := OLD.class_id::text;
  END IF;
  v_new_class_id := NEW.class_id::text;

  IF TG_OP = 'UPDATE' AND v_old_class_id IS NOT DISTINCT FROM v_new_class_id THEN
    RETURN NEW;
  END IF;

  FOR v_class_id IN
    SELECT DISTINCT candidate.class_id
    FROM pg_catalog.unnest(ARRAY[v_old_class_id, v_new_class_id]) AS candidate(class_id)
    WHERE candidate.class_id IS NOT NULL
    ORDER BY candidate.class_id
  LOOP
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(
        NEW.organization_id::text || ':' || v_class_id,
        1
      )
    );
  END LOOP;

  IF TG_OP = 'UPDATE' AND v_old_class_id IS NOT NULL THEN
    UPDATE public.student_class_memberships
       SET left_at = v_now
     WHERE organization_id = OLD.organization_id::text
       AND student_id = OLD.id::text
       AND class_id = v_old_class_id
       AND left_at IS NULL;
  END IF;

  IF v_new_class_id IS NOT NULL THEN
    INSERT INTO public.student_class_memberships (
      organization_id,
      student_id,
      class_id,
      joined_at,
      left_at,
      verification_status,
      evidence,
      verified_by,
      verified_at
    )
    VALUES (
      NEW.organization_id::text,
      NEW.id::text,
      v_new_class_id,
      v_now,
      NULL,
      'VERIFIED',
      CASE WHEN TG_OP = 'INSERT'
        THEN 'STUDENT_PROFILE_CREATED'
        ELSE 'STUDENT_CLASS_CHANGED'
      END,
      NULL,
        v_now
    );
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.track_student_class_membership() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_student_class_membership() TO service_role;

CREATE TRIGGER students_track_class_membership
AFTER INSERT OR UPDATE OF class_id ON public.students
FOR EACH ROW
EXECUTE FUNCTION public.track_student_class_membership();

CREATE TABLE public.class_task_assignment_batches (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  organization_id text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  class_id text NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  teacher_id text NOT NULL REFERENCES public.teachers(id) ON DELETE RESTRICT,
  subject_id text NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL,
  roster_snapshot jsonb NOT NULL CHECK (pg_catalog.jsonb_typeof(roster_snapshot) = 'array'),
  assignment_snapshot jsonb NOT NULL CHECK (pg_catalog.jsonb_typeof(assignment_snapshot) = 'array'),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (organization_id, idempotency_key)
    REFERENCES public.class_task_assignment_requests (organization_id, idempotency_key)
    ON DELETE RESTRICT,
  UNIQUE (organization_id, idempotency_key),
  UNIQUE (id, organization_id)
);

ALTER TABLE public.class_task_assignment_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_task_assignment_batches FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.class_task_assignment_batches FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.class_task_assignment_batches TO service_role;

ALTER TABLE public.tasks
  ADD COLUMN class_assignment_batch_id uuid,
  ADD COLUMN assignment_kind text;

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_assignment_kind_check
  CHECK (assignment_kind IS NULL OR assignment_kind IN ('CLASS', 'INDIVIDUAL', 'MAKEUP'));

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_class_assignment_batch_fk
  FOREIGN KEY (class_assignment_batch_id, organization_id)
  REFERENCES public.class_task_assignment_batches (id, organization_id)
  DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_assignment_batch_kind_check
  CHECK (
    (class_assignment_batch_id IS NULL OR assignment_kind = 'CLASS')
    AND (assignment_kind IS DISTINCT FROM 'CLASS' OR class_assignment_batch_id IS NOT NULL)
    AND (assignment_kind IS DISTINCT FROM 'MAKEUP' OR class_assignment_batch_id IS NULL)
  );

CREATE INDEX tasks_class_assignment_batch_lookup_idx
  ON public.tasks (organization_id, class_assignment_batch_id)
  WHERE class_assignment_batch_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.reject_class_task_assignment_batch_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  RAISE EXCEPTION USING MESSAGE = 'CLASS_TASK_BATCH_IMMUTABLE';
END;
$function$;

CREATE TRIGGER class_task_assignment_batches_immutable
BEFORE UPDATE OR DELETE ON public.class_task_assignment_batches
FOR EACH ROW
EXECUTE FUNCTION public.reject_class_task_assignment_batch_mutation();

ALTER FUNCTION public.create_class_tasks_atomic(
  text, text, text, text, text, text, jsonb
) RENAME TO create_class_tasks_atomic_legacy;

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

  v_result := public.create_class_tasks_atomic_legacy(
    p_actor_id,
    p_organization_id,
    p_class_id,
    p_teacher_id,
    p_subject_id,
    p_idempotency_key,
    p_assignments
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
$function$;

REVOKE ALL ON FUNCTION public.create_class_tasks_atomic_legacy(
  text, text, text, text, text, text, jsonb
) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_class_tasks_atomic(
  text, text, text, text, text, text, jsonb
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_class_tasks_atomic(
  text, text, text, text, text, text, jsonb
) TO service_role;

CREATE OR REPLACE FUNCTION public.verify_student_class_membership(
  p_actor_id text,
  p_organization_id text,
  p_membership_id uuid,
  p_joined_at timestamptz,
  p_evidence text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_membership public.student_class_memberships%ROWTYPE;
  v_previous jsonb;
  v_new jsonb;
BEGIN
  IF p_actor_id IS NULL OR p_organization_id IS NULL OR p_membership_id IS NULL
    OR p_joined_at IS NULL OR p_joined_at > pg_catalog.clock_timestamp()
    OR NULLIF(pg_catalog.btrim(p_evidence), '') IS NULL
    OR pg_catalog.length(p_evidence) > 500 THEN
    RAISE EXCEPTION USING MESSAGE = 'STUDENT_MEMBERSHIP_INVALID';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.users AS actor
    WHERE actor.id::text = p_actor_id
      AND actor.organization_id::text = p_organization_id
      AND actor.role = 'ADMIN'
      AND actor.is_active = true
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'STUDENT_MEMBERSHIP_FORBIDDEN';
  END IF;

  SELECT membership.*
    INTO v_membership
    FROM public.student_class_memberships AS membership
    JOIN public.students AS student
      ON student.id::text = membership.student_id
     AND student.organization_id::text = p_organization_id
   WHERE membership.id = p_membership_id
     AND membership.organization_id = p_organization_id
     AND membership.verification_status = 'NEEDS_REVIEW'
     AND membership.joined_at IS NULL
   FOR UPDATE OF membership;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'STUDENT_MEMBERSHIP_NOT_REVIEWABLE';
  END IF;
  IF v_membership.left_at IS NOT NULL AND p_joined_at >= v_membership.left_at THEN
    RAISE EXCEPTION USING MESSAGE = 'STUDENT_MEMBERSHIP_DATE_CONFLICT';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.student_class_memberships AS other
    WHERE other.organization_id = p_organization_id
      AND other.student_id = v_membership.student_id
      AND other.id <> v_membership.id
      AND other.joined_at IS NOT NULL
      AND p_joined_at < COALESCE(other.left_at, 'infinity'::timestamptz)
      AND (v_membership.left_at IS NULL OR other.joined_at < v_membership.left_at)
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'STUDENT_MEMBERSHIP_DATE_CONFLICT';
  END IF;

  v_previous := pg_catalog.to_jsonb(v_membership);
  UPDATE public.student_class_memberships AS membership
     SET joined_at = p_joined_at,
         verification_status = 'VERIFIED',
         evidence = pg_catalog.btrim(p_evidence),
         verified_by = p_actor_id,
         verified_at = pg_catalog.clock_timestamp()
   WHERE membership.id = p_membership_id
  RETURNING pg_catalog.to_jsonb(membership) INTO v_new;

  INSERT INTO public.student_class_membership_audit (
    organization_id,
    student_id,
    membership_id,
    actor_id,
    action,
    previous_value,
    new_value
  )
  VALUES (
    p_organization_id,
    v_membership.student_id,
    p_membership_id,
    p_actor_id,
    'JOIN_DATE_VERIFIED',
    v_previous,
    v_new
  );

  RETURN v_new;
END;
$function$;

REVOKE ALL ON FUNCTION public.verify_student_class_membership(text, text, uuid, timestamptz, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_student_class_membership(text, text, uuid, timestamptz, text)
  TO service_role;

CREATE VIEW public.class_task_prejoin_exemptions
WITH (security_invoker = true)
AS
SELECT DISTINCT ON (membership.organization_id, membership.student_id, batch.id, assignment.ordinality)
  membership.organization_id,
  membership.student_id,
  membership.class_id,
  batch.id AS class_assignment_batch_id,
  batch.teacher_id,
  batch.subject_id,
  batch.assigned_at,
  membership.joined_at,
  assignment.ordinality::integer AS assignment_index,
  assignment.value->>'resourceId' AS resource_id,
  assignment.value->>'resourceTopicId' AS resource_topic_id,
  assignment.value->>'taskDate' AS task_date,
  assignment.value->>'dueDate' AS due_date,
  assignment.value->>'taskType' AS task_type,
  assignment.value->>'description' AS title,
  NULLIF(assignment.value->>'startPage', '')::integer AS start_page,
  NULLIF(assignment.value->>'endPage', '')::integer AS end_page
FROM public.student_class_memberships AS membership
JOIN public.class_task_assignment_batches AS batch
  ON batch.organization_id = membership.organization_id
 AND batch.class_id = membership.class_id
CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(batch.assignment_snapshot)
  WITH ORDINALITY AS assignment(value, ordinality)
WHERE membership.verification_status = 'VERIFIED'
  AND membership.joined_at > batch.assigned_at
  AND NOT EXISTS (
    SELECT 1
    FROM pg_catalog.jsonb_array_elements(batch.roster_snapshot) AS recipient(value)
    WHERE recipient.value->>'studentId' = membership.student_id
  )
ORDER BY membership.organization_id, membership.student_id, batch.id, assignment.ordinality,
  membership.joined_at;

REVOKE ALL ON TABLE public.class_task_prejoin_exemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.class_task_prejoin_exemptions TO service_role;

CREATE VIEW public.class_task_prejoin_task_evaluations
WITH (security_invoker = true)
AS
SELECT DISTINCT ON (task.id)
  task.organization_id,
  task.id AS task_id,
  task.student_id,
  task.class_assignment_batch_id,
  batch.class_id,
  batch.assigned_at,
  membership.joined_at,
  'PRE_JOIN_EXEMPT'::text AS status
FROM public.tasks AS task
JOIN public.class_task_assignment_batches AS batch
  ON batch.id = task.class_assignment_batch_id
 AND batch.organization_id = task.organization_id::text
JOIN public.student_class_memberships AS membership
  ON membership.organization_id = task.organization_id::text
 AND membership.student_id = task.student_id::text
 AND membership.class_id = batch.class_id
 AND membership.verification_status = 'VERIFIED'
 AND membership.joined_at > batch.assigned_at
WHERE task.assignment_kind = 'CLASS'
  AND NOT EXISTS (
    SELECT 1
    FROM public.student_class_memberships AS active_episode
    WHERE active_episode.organization_id = task.organization_id::text
      AND active_episode.student_id = task.student_id::text
      AND active_episode.class_id = batch.class_id
      AND (active_episode.joined_at IS NULL OR active_episode.joined_at <= batch.assigned_at)
      AND (active_episode.left_at IS NULL OR active_episode.left_at >= batch.assigned_at)
  )
ORDER BY task.id, membership.joined_at;

REVOKE ALL ON TABLE public.class_task_prejoin_task_evaluations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.class_task_prejoin_task_evaluations TO service_role;
