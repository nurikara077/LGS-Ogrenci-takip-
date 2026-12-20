ALTER TABLE public.weekly_plans
 ALTER id SET DEFAULT gen_random_uuid()::text,
 ADD start_date date, ADD end_date date, ADD created_by_teacher_id text,
 ADD title text NOT NULL DEFAULT '';
ALTER TABLE public.weekly_plans DISABLE TRIGGER weekly_plans_set_updated_at;
UPDATE public.weekly_plans SET start_date=week_start_date,end_date=week_end_date,created_by_teacher_id=teacher_id;
ALTER TABLE public.weekly_plans ENABLE TRIGGER weekly_plans_set_updated_at;
ALTER TABLE public.weekly_plans ALTER start_date SET NOT NULL, ALTER end_date SET NOT NULL,
 ALTER created_by_teacher_id SET NOT NULL, ADD CHECK (end_date>=start_date);
CREATE FUNCTION public.sync_lgs_plan() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE org text;
BEGIN
 SELECT organization_id INTO STRICT org FROM public.students WHERE id=NEW.student_id;
 NEW.organization_id:=coalesce(NEW.organization_id,org);
 IF TG_OP='INSERT' THEN
   NEW.start_date:=coalesce(NEW.start_date,NEW.week_start_date);
   NEW.week_start_date:=coalesce(NEW.week_start_date,NEW.start_date);
 ELSIF NEW.start_date IS NOT DISTINCT FROM OLD.start_date THEN
   NEW.start_date:=NEW.week_start_date;
 ELSIF NEW.week_start_date IS NOT DISTINCT FROM OLD.week_start_date THEN
   NEW.week_start_date:=NEW.start_date;
 END IF;
 IF NEW.start_date IS DISTINCT FROM NEW.week_start_date THEN RAISE EXCEPTION 'PLAN_CONFLICT_start_date'; END IF;
 IF TG_OP='INSERT' THEN
   NEW.end_date:=coalesce(NEW.end_date,NEW.week_end_date);
   NEW.week_end_date:=coalesce(NEW.week_end_date,NEW.end_date);
 ELSIF NEW.end_date IS NOT DISTINCT FROM OLD.end_date THEN
   NEW.end_date:=NEW.week_end_date;
 ELSIF NEW.week_end_date IS NOT DISTINCT FROM OLD.week_end_date THEN
   NEW.week_end_date:=NEW.end_date;
 END IF;
 IF NEW.end_date IS DISTINCT FROM NEW.week_end_date THEN RAISE EXCEPTION 'PLAN_CONFLICT_end_date'; END IF;
 IF TG_OP='INSERT' THEN
   NEW.created_by_teacher_id:=coalesce(NEW.created_by_teacher_id,NEW.teacher_id);
   NEW.teacher_id:=coalesce(NEW.teacher_id,NEW.created_by_teacher_id);
 ELSIF NEW.created_by_teacher_id IS NOT DISTINCT FROM OLD.created_by_teacher_id THEN
   NEW.created_by_teacher_id:=NEW.teacher_id;
 ELSIF NEW.teacher_id IS NOT DISTINCT FROM OLD.teacher_id THEN
   NEW.teacher_id:=NEW.created_by_teacher_id;
 END IF;
 IF NEW.created_by_teacher_id IS DISTINCT FROM NEW.teacher_id THEN RAISE EXCEPTION 'PLAN_CONFLICT_created_by_teacher_id'; END IF;
 IF NEW.organization_id IS DISTINCT FROM org OR NOT EXISTS
 (SELECT FROM public.teachers WHERE id=NEW.teacher_id AND organization_id=org)
 OR EXISTS (SELECT FROM public.tasks WHERE weekly_plan_id=NEW.id AND
 (student_id IS DISTINCT FROM NEW.student_id OR organization_id IS DISTINCT FROM org))
 THEN RAISE EXCEPTION 'PLAN_SCOPE_INVALID'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER sync_lgs_plan BEFORE INSERT OR UPDATE ON public.weekly_plans
FOR EACH ROW EXECUTE FUNCTION public.sync_lgs_plan();
