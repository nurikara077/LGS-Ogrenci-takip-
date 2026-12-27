-- Disposable test database only. Staging membership trigger, 27 December 2026.
DO $guard$
BEGIN
  IF current_setting('test.disposable_143',true) IS DISTINCT FROM 'memory-only' THEN
    RAISE EXCEPTION 'Run with check-143.mjs in a disposable database only';
  END IF;
END
$guard$;
CREATE FUNCTION public.track_student_class_membership()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
DECLARE
  v_old_class_id text;
  v_new_class_id text := NEW.class_id::text;
  v_class_id text;
  v_now timestamptz := pg_catalog.clock_timestamp();
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_old_class_id := OLD.class_id::text;
    IF v_old_class_id IS NOT DISTINCT FROM v_new_class_id THEN RETURN NEW; END IF;
  END IF;

  FOR v_class_id IN
    SELECT DISTINCT candidate.class_id
    FROM pg_catalog.unnest(ARRAY[v_old_class_id, v_new_class_id]) AS candidate(class_id)
    WHERE candidate.class_id IS NOT NULL
    ORDER BY candidate.class_id
  LOOP
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.organization_id::text || ':' || v_class_id, 1));
  END LOOP;

  IF TG_OP = 'UPDATE' AND v_old_class_id IS NOT NULL THEN
    UPDATE public.student_class_memberships SET left_at = v_now
    WHERE organization_id = OLD.organization_id::text AND education_level = OLD.education_level
      AND student_id = OLD.id::text AND class_id = v_old_class_id AND left_at IS NULL;
  END IF;
  IF v_new_class_id IS NOT NULL THEN
    INSERT INTO public.student_class_memberships (
      organization_id, education_level, student_id, class_id, joined_at, left_at,
      verification_status, evidence, verified_by, verified_at
    ) VALUES (
      NEW.organization_id::text, NEW.education_level, NEW.id::text, v_new_class_id, v_now, NULL,
      'VERIFIED', CASE WHEN TG_OP = 'INSERT' THEN 'STUDENT_PROFILE_CREATED' ELSE 'STUDENT_CLASS_CHANGED' END, NULL, v_now
    );
  END IF;
  RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION public.track_student_class_membership() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER students_track_class_membership AFTER INSERT OR UPDATE OF class_id ON public.students
FOR EACH ROW EXECUTE FUNCTION public.track_student_class_membership();

-- Match the defaults used by synthetic users, assignments and exam rows.
ALTER TABLE public.notifications ALTER education_level DROP DEFAULT, ALTER education_level DROP NOT NULL;
ALTER TABLE public.student_exam_results ALTER id SET DEFAULT gen_random_uuid();
ALTER TABLE public.study_records ADD PRIMARY KEY(id);
ALTER TABLE public.student_test_progress ADD UNIQUE(organization_id,task_test_id);
ALTER TABLE public.resource_tests ADD UNIQUE(organization_id,resource_id,resource_topic_id,test_number);
CREATE UNIQUE INDEX student_resource_assignments_active_unique_idx
  ON public.student_resource_assignments(organization_id,student_id,resource_id) WHERE is_active;

DO $defaults$
DECLARE col record;
BEGIN
  FOR col IN SELECT table_name,column_name FROM information_schema.columns
    WHERE table_schema='public' AND data_type='boolean' AND column_default IS NULL
      AND column_name IN ('is_active','is_archived','is_deleted','is_completed')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT %L',
      col.table_name,col.column_name,col.column_name='is_active');
  END LOOP;
END
$defaults$;
GRANT SELECT ON public.tasks TO service_role;
