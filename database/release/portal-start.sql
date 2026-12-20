SET LOCAL search_path=pg_catalog,public;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='120s';
SET LOCAL row_security=off;
DO $gate$
BEGIN
 IF current_setting('lgs.portal_approved',true) IS DISTINCT FROM 'confirmed'
 OR current_setting('lgs.restore_verified',true) IS DISTINCT FROM 'confirmed'
 OR to_regprocedure('public.sync_lgs_plan()') IS NULL
 OR to_regclass('education_private.yks_import_receipts') IS NULL
 OR EXISTS(SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname LIKE 'education\_%')
 THEN RAISE EXCEPTION 'PORTAL_TARGET_OR_APPROVAL'; END IF;
END $gate$;
CREATE ROLE lgs_education_runtime NOLOGIN NOBYPASSRLS NOINHERIT;
GRANT lgs_education_runtime TO CURRENT_USER;
GRANT USAGE ON SCHEMA education_private TO service_role,lgs_education_runtime;
ALTER TABLE public.tasks ADD deleted_at timestamptz,
 ADD UNIQUE(organization_id,education_level,id), ADD UNIQUE(organization_id,id,student_id);
ALTER TABLE public.resources ADD deleted_at timestamptz;
ALTER TABLE public.notifications ADD related_student_id text, ADD related_task_id text;
-- Remove only constraints introduced by the first release. No CASCADE.
DO $levels$
DECLARE t text; n int:=0; c record;
BEGIN
 FOR c IN SELECT conrelid::regclass AS rel,conname FROM pg_constraint
 WHERE connamespace='public'::regnamespace AND contype='c'
 AND conname=(conrelid::regclass::text||'_education_level_check')
 AND pg_get_expr(conbin,conrelid)='(education_level = ''MIDDLE_SCHOOL''::education_level)'
 AND conrelid IN (SELECT attrelid FROM pg_attribute WHERE attname='education_level'
                  AND atttypid='public.education_level'::regtype AND NOT attisdropped)
 LOOP
   EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',c.rel,c.conname);
   n:=n+1;
 END LOOP;
 IF n<>30 THEN RAISE EXCEPTION 'Unexpected level checks %',n; END IF;
END $levels$;
ALTER TABLE public.students DROP CONSTRAINT IF EXISTS students_user_id_key;
ALTER TABLE public.teachers DROP CONSTRAINT IF EXISTS teachers_user_id_key;
CREATE UNIQUE INDEX students_active_level_number_unique_idx ON public.students
 (organization_id,education_level,lower(btrim(student_number)))
 WHERE is_active AND student_number IS NOT NULL AND btrim(student_number)<>'';
DROP INDEX IF EXISTS public.students_active_org_student_number_unique;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ADD UNIQUE(organization_id,education_level,id);
ALTER TABLE public.subjects ADD UNIQUE(organization_id,education_level,id);
ALTER TABLE public.resources ADD UNIQUE(organization_id,education_level,id);
ALTER TABLE public.weekly_plans ADD UNIQUE(organization_id,education_level,id,student_id);
ALTER TABLE public.students ADD FOREIGN KEY(organization_id,education_level,class_id) REFERENCES public.classes(organization_id,education_level,id);
ALTER TABLE public.teachers ADD FOREIGN KEY(organization_id,education_level,branch_subject_id) REFERENCES public.subjects(organization_id,education_level,id);
ALTER TABLE public.weekly_plans ADD FOREIGN KEY(organization_id,education_level,student_id) REFERENCES public.students(organization_id,education_level,id),
 ADD FOREIGN KEY(organization_id,education_level,teacher_id) REFERENCES public.teachers(organization_id,education_level,id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.tasks ADD FOREIGN KEY(organization_id,education_level,student_id) REFERENCES public.students(organization_id,education_level,id),
 ADD FOREIGN KEY(organization_id,education_level,teacher_id) REFERENCES public.teachers(organization_id,education_level,id) DEFERRABLE INITIALLY DEFERRED,
 ADD FOREIGN KEY(organization_id,education_level,resource_id) REFERENCES public.resources(organization_id,education_level,id) DEFERRABLE INITIALLY DEFERRED,
 ADD FOREIGN KEY(organization_id,education_level,weekly_plan_id,student_id) REFERENCES public.weekly_plans(organization_id,education_level,id,student_id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.student_exam_results ADD FOREIGN KEY(organization_id,education_level,student_id) REFERENCES public.students(organization_id,education_level,id);
ALTER TABLE public.study_records ADD FOREIGN KEY(organization_id,education_level,student_id) REFERENCES public.students(organization_id,education_level,id),
 ADD FOREIGN KEY(organization_id,education_level,task_id) REFERENCES public.tasks(organization_id,education_level,id) DEFERRABLE INITIALLY DEFERRED;
