SET LOCAL lock_timeout='3s';
DO $$ BEGIN
 IF to_regprocedure('public.education_assessment_rpc(text,text,public.education_level,text,jsonb)') IS NULL OR to_regclass('public.user_education_level_access') IS NULL THEN RAISE EXCEPTION 'Requires staging education schema'; END IF;
END $$;
ALTER TABLE public.tasks ADD COLUMN assigned_date date, ADD COLUMN control_date date;
ALTER TABLE public.tasks ALTER COLUMN assigned_date SET DEFAULT CURRENT_DATE;
ALTER TABLE public.weekly_plans ADD COLUMN status text DEFAULT 'ACTIVE' NOT NULL,
 ADD COLUMN teacher_id text GENERATED ALWAYS AS (created_by_teacher_id) STORED,
 ADD COLUMN week_start_date date GENERATED ALWAYS AS (start_date) STORED,
 ADD COLUMN week_end_date date GENERATED ALWAYS AS (end_date) STORED;
CREATE INDEX weekly_plans_student_week_idx ON public.weekly_plans(organization_id,student_id,week_start_date);
ALTER TABLE public.completed_pages ADD COLUMN created_at timestamptz;
ALTER TABLE public.completed_pages ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE public.auth_credentials ADD COLUMN created_at timestamptz, ADD COLUMN updated_at timestamptz, ADD COLUMN password_updated_at timestamptz;
ALTER TABLE public.auth_credentials ALTER COLUMN created_at SET DEFAULT now(), ALTER COLUMN updated_at SET DEFAULT now(), ALTER COLUMN password_updated_at SET DEFAULT now();
CREATE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER weekly_plans_set_updated_at BEFORE UPDATE ON public.weekly_plans FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER auth_credentials_set_updated_at BEFORE UPDATE ON public.auth_credentials FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE FUNCTION education_private.stamp_password_change() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN NEW.password_updated_at=now(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION education_private.stamp_password_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER auth_credentials_stamp_change BEFORE UPDATE OF password_hash ON public.auth_credentials FOR EACH ROW EXECUTE FUNCTION education_private.stamp_password_change();
