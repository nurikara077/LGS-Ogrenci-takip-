-- 195: retain membership, row locks, authorization and existing grants.
DO $migration$
DECLARE
  routine regprocedure;
  source text;
  anchor constant text := 'IF v_task_count <> cardinality(p_task_ids) THEN';
  guard constant text := $guard$
  IF EXISTS (
    SELECT 1 FROM public.tasks AS t
    WHERE t.id::text = ANY(p_task_ids) AND (
      t.status IS DISTINCT FROM 'PLANNED'
      OR t.verification_status IS DISTINCT FROM 'PENDING'
      OR t.student_completed_at IS NOT NULL
      OR t.teacher_verified_at IS NOT NULL
      OR t.verified_by IS NOT NULL
    )
  ) OR EXISTS (
    SELECT 1 FROM public.study_records AS r
    WHERE r.organization_id::text = p_organization_id
      AND r.task_id::text = ANY(p_task_ids) AND NOT r.is_deleted
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_COMPLETION_LOCKED';
  END IF;
  $guard$;
BEGIN
  FOREACH routine IN ARRAY ARRAY[
    'public.update_class_tasks_atomic(text,text,text,text[],jsonb)'::regprocedure,
    'public.delete_class_tasks_atomic(text,text,text,text[])'::regprocedure
  ] LOOP
    source := pg_get_functiondef(routine);
    IF strpos(source, guard) > 0 THEN CONTINUE; END IF;
    IF array_length(string_to_array(source, anchor),1) <> 2
       OR strpos(split_part(source, anchor, 1), 'ORDER BY tasks.id') = 0
       OR strpos(split_part(source, anchor, 1), 'FOR UPDATE') = 0 THEN
      RAISE EXCEPTION 'Unknown class task lock sequence in %', routine;
    END IF;
    EXECUTE replace(source, anchor, guard || anchor);
  END LOOP;
END;
$migration$;

-- Approval/revocation already use audit_logs. Retain superseded rejection
-- details privately, without exposing free text through the history endpoint.
CREATE TABLE IF NOT EXISTS education_private.task_rejection_archive (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id text NOT NULL,
  task_id text NOT NULL,
  reviewer_id text,
  reviewed_at timestamptz,
  note text,
  archived_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON education_private.task_rejection_archive FROM PUBLIC, anon, authenticated, service_role, lgs_education_runtime;
ALTER TABLE education_private.task_rejection_archive ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION education_private.archive_task_rejection()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
BEGIN
  INSERT INTO education_private.task_rejection_archive
    (organization_id,task_id,reviewer_id,reviewed_at,note)
  VALUES (OLD.organization_id,OLD.id,OLD.verified_by,OLD.teacher_verified_at,OLD.verification_note);
  RETURN NULL;
END;
$fn$;
REVOKE ALL ON FUNCTION education_private.archive_task_rejection() FROM PUBLIC, anon, authenticated, service_role, lgs_education_runtime;
CREATE OR REPLACE TRIGGER archive_task_rejection
AFTER UPDATE ON public.tasks FOR EACH ROW
WHEN (OLD.verification_status = 'REJECTED' AND
  (OLD.verification_status,OLD.verified_by,OLD.teacher_verified_at,OLD.verification_note)
  IS DISTINCT FROM
  (NEW.verification_status,NEW.verified_by,NEW.teacher_verified_at,NEW.verification_note))
EXECUTE FUNCTION education_private.archive_task_rejection();
