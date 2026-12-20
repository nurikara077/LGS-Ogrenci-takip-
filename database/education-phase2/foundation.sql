-- After phase 1 only. No access grants or high-school activation.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
SET LOCAL search_path=pg_catalog,public;
DO $$
BEGIN
 IF current_setting('lgs.middle_only',true) IS DISTINCT FROM 'confirmed'
 OR to_regprocedure('public.sync_lgs_plan()') IS NULL
 OR EXISTS (SELECT FROM public.students WHERE education_level IS DISTINCT FROM 'MIDDLE_SCHOOL')
 THEN RAISE EXCEPTION 'PHASE_ONE_REQUIRED'; END IF;
END $$;

ALTER TABLE public.class_resource_assignments ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.class_task_assignment_batches ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.class_task_assignment_requests ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.classes ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.completed_pages ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.exam_result_import_rows ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.exam_result_imports ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.exam_result_preview_token_uses ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.homework_write_requests ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.legacy_task_test_conversions ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.notifications ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.resource_tests ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.resource_topics ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.resource_units ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.resources ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.student_class_memberships ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.student_exam_results ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.student_resource_assignments ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.student_test_progress ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.study_records ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.task_tests ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.teacher_class_relations ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.teacher_resource_assignments ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.teacher_student_relations ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.teachers ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.weekly_plans ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');

ALTER TABLE public.users ADD CONSTRAINT users_phase2_org_id UNIQUE(organization_id,id);
CREATE TABLE public.user_education_level_access (
 organization_id text NOT NULL, user_id text NOT NULL,
 education_level public.education_level NOT NULL CHECK (education_level='MIDDLE_SCHOOL'),
 granted_by text, granted_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
 PRIMARY KEY(organization_id,user_id,education_level),
 FOREIGN KEY(organization_id,user_id) REFERENCES public.users(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,granted_by) REFERENCES public.users(organization_id,id)
);
ALTER TABLE public.user_education_level_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_education_level_access FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_education_level_access FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.user_education_level_access TO service_role;
COMMIT;
