-- Only for a disposable clone of the staging schema, inside a transaction.
DO $$
BEGIN
  IF current_setting('lgs.rehearsal',true) IS DISTINCT FROM 'isolated' THEN
    RAISE EXCEPTION 'ISOLATED_REHEARSAL_ONLY';
  END IF;
  PERFORM organization_id, user_id, education_level, revoked_at
    FROM public.user_education_level_access LIMIT 0;
  PERFORM session_id, user_id, expires_at, revoked_at FROM public.auth_sessions LIMIT 0;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.auth_sessions'::regclass)
     OR has_table_privilege('anon','public.auth_sessions','SELECT, INSERT, UPDATE, DELETE')
     OR has_table_privilege('authenticated','public.auth_sessions','SELECT, INSERT, UPDATE, DELETE')
     OR NOT has_table_privilege('service_role','public.auth_sessions','INSERT')
     OR NOT has_table_privilege('service_role','public.auth_sessions','SELECT')
     OR NOT has_table_privilege('service_role','public.auth_sessions','UPDATE') THEN
    RAISE EXCEPTION 'SESSION_ACCESS_MISMATCH';
  END IF;
END $$;

-- Keep staging names used by the API. The original assignment date is independent
-- of the scheduled date. Never infer historical dates from task_date.
ALTER TABLE public.tasks ADD COLUMN assigned_date date, ADD COLUMN control_date date;
ALTER TABLE public.tasks ALTER COLUMN assigned_date SET DEFAULT CURRENT_DATE;
ALTER TABLE public.weekly_plans ADD COLUMN status text;
ALTER TABLE public.weekly_plans ALTER COLUMN status SET DEFAULT 'ACTIVE';
ALTER TABLE public.weekly_plans ADD CONSTRAINT common_plan_dates CHECK (start_date <= end_date);

-- Composite keys make tenant, student and level checks atomic on both sides.
ALTER TABLE public.students ADD CONSTRAINT common_student_key UNIQUE (organization_id,education_level,id);
ALTER TABLE public.teachers ADD CONSTRAINT common_teacher_key UNIQUE (organization_id,education_level,id);
ALTER TABLE public.weekly_plans
  ADD CONSTRAINT common_plan_student FOREIGN KEY (organization_id,education_level,student_id)
    REFERENCES public.students(organization_id,education_level,id),
  ADD CONSTRAINT common_plan_teacher FOREIGN KEY (organization_id,education_level,created_by_teacher_id)
    REFERENCES public.teachers(organization_id,education_level,id),
  ADD CONSTRAINT common_plan_key UNIQUE (organization_id,education_level,student_id,id);
ALTER TABLE public.tasks
  ADD CONSTRAINT common_task_student FOREIGN KEY (organization_id,education_level,student_id)
    REFERENCES public.students(organization_id,education_level,id),
  ADD CONSTRAINT common_task_plan FOREIGN KEY (organization_id,education_level,student_id,weekly_plan_id)
    REFERENCES public.weekly_plans(organization_id,education_level,student_id,id);

-- Explicit mapping for the old plan format. No inferred teacher or end date.
CREATE FUNCTION pg_temp.import_plan(p_id text,p_org text,p_student text,p_teacher text,
  p_start date,p_end date,p_status text,p_created timestamptz,p_updated timestamptz,
  p_level public.education_level) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF p_teacher IS NULL OR p_end IS NULL OR p_level IS NULL OR p_status IS NULL THEN
    RAISE EXCEPTION 'PLAN_REQUIRES_REVIEW';
  END IF;
  IF NOT EXISTS (SELECT FROM public.students WHERE id=p_student AND organization_id=p_org
     AND education_level=p_level) THEN RAISE EXCEPTION 'PLAN_SCOPE_MISMATCH'; END IF;
  INSERT INTO public.weekly_plans(id,organization_id,student_id,created_by_teacher_id,
     start_date,end_date,status,title,created_at,updated_at,education_level)
  VALUES(p_id,p_org,p_student,p_teacher,p_start,p_end,p_status,'',p_created,p_updated,p_level);
END $$;

-- The production fingerprint algorithm is supplied by the rehearsal runner.
ALTER TABLE public.exam_result_imports ADD COLUMN content_fingerprint text;
CREATE UNIQUE INDEX common_exam_content ON public.exam_result_imports
  (organization_id,education_level,content_fingerprint);

CREATE FUNCTION education_private.common_exam_digest(p_id uuid,p_org text,p_level public.education_level)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT public.exam_result_content_fingerprint(jsonb_agg(jsonb_build_object(
    'student_number',r.student_number,'student_label',r.student_label,'subject_scores',r.subject_scores
  ) ORDER BY r.row_number))
  FROM public.exam_result_import_rows r
  WHERE r.import_id=p_id AND r.organization_id=p_org AND r.education_level=p_level
$$;
REVOKE ALL ON FUNCTION education_private.common_exam_digest FROM PUBLIC,anon,authenticated;

UPDATE public.exam_result_imports SET content_fingerprint =
  education_private.common_exam_digest(id,organization_id,education_level);
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.exam_result_imports WHERE content_fingerprint IS NULL)
    THEN RAISE EXCEPTION 'IMPORT_WITHOUT_ROWS'; END IF;
END $$;

-- The import RPC writes the header before the rows. Seal once at transaction end.
CREATE FUNCTION education_private.seal_common_exam() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE digest_value text;
BEGIN
  IF TG_RELID <> 'public.exam_result_imports'::regclass THEN RAISE EXCEPTION 'BAD_TARGET'; END IF;
  digest_value := education_private.common_exam_digest(NEW.id,NEW.organization_id,NEW.education_level);
  IF digest_value IS NULL THEN RAISE EXCEPTION 'IMPORT_WITHOUT_ROWS'; END IF;
  UPDATE public.exam_result_imports SET content_fingerprint=digest_value
    WHERE id=NEW.id AND organization_id=NEW.organization_id AND education_level=NEW.education_level;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION education_private.seal_common_exam FROM PUBLIC,anon,authenticated;
CREATE CONSTRAINT TRIGGER common_exam_seal AFTER INSERT ON public.exam_result_imports
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION education_private.seal_common_exam();
