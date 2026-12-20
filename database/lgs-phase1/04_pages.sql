CREATE FUNCTION public.guard_lgs_page_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.organization_id,NEW.student_id,NEW.task_id,NEW.start_page,NEW.end_page,NEW.is_deleted)
    IS NOT DISTINCT FROM (OLD.organization_id,OLD.student_id,OLD.task_id,OLD.start_page,OLD.end_page,OLD.is_deleted) THEN
    RETURN NEW;
  END IF;
  IF NEW.task_id IS NULL OR NEW.is_deleted OR NEW.start_page IS NULL OR NEW.end_page IS NULL THEN
    RETURN NEW;
  END IF;
  PERFORM 1 FROM public.tasks t
    WHERE t.id = NEW.task_id AND t.organization_id = NEW.organization_id
      AND t.student_id = NEW.student_id AND t.education_level = 'MIDDLE_SCHOOL'
      AND t.task_type IN ('PAGE_TARGET','TOPIC_TARGET')
      AND t.verification_status IS DISTINCT FROM 'REJECTED'
      AND t.start_page IS NOT NULL AND t.end_page IS NOT NULL
    FOR UPDATE;
  IF FOUND AND EXISTS (
    SELECT 1 FROM public.study_records r
    WHERE r.organization_id = NEW.organization_id AND r.student_id = NEW.student_id
      AND r.task_id = NEW.task_id AND NOT r.is_deleted AND r.id <> NEW.id
      AND r.start_page <= NEW.end_page AND r.end_page >= NEW.start_page
  ) THEN
    RAISE EXCEPTION 'LGS_PAGE_OVERLAP' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER lgs_page_submission_guard
BEFORE INSERT OR UPDATE OF start_page,end_page,task_id,is_deleted,organization_id,student_id ON public.study_records
FOR EACH ROW EXECUTE FUNCTION public.guard_lgs_page_submission();
