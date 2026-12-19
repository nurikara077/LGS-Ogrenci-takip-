-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

CREATE TABLE public.auth_credentials (user_id text NOT NULL, password_hash text NOT NULL, must_change_password boolean DEFAULT true NOT NULL);
ALTER TABLE public.auth_credentials ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.class_resource_assignments (id text NOT NULL, organization_id text NOT NULL, class_id text NOT NULL, resource_id text NOT NULL, assigned_by text, is_active boolean DEFAULT true NOT NULL, assigned_at timestamp with time zone DEFAULT now() NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.class_resource_assignments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.completed_pages (id text NOT NULL, organization_id text NOT NULL, student_id text NOT NULL, resource_id text NOT NULL, assignment_id text NOT NULL, task_id text, page_number integer NOT NULL, completed_at timestamp with time zone DEFAULT now() NOT NULL, education_level education_level DEFAULT 'MIDDLE_SCHOOL'::education_level NOT NULL);
ALTER TABLE public.completed_pages ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.exam_results (organization_id text NOT NULL, student_id text NOT NULL, date date NOT NULL, title text NOT NULL, subjects jsonb NOT NULL, education_level education_level DEFAULT 'MIDDLE_SCHOOL'::education_level NOT NULL);
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.homework_write_requests (organization_id text NOT NULL, actor_id text NOT NULL, operation text NOT NULL, request_key text NOT NULL, request_body jsonb NOT NULL, result jsonb, created_at timestamp with time zone DEFAULT now() NOT NULL, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.homework_write_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework_write_requests FORCE ROW LEVEL SECURITY;

CREATE TABLE public.legacy_task_test_conversions (id uuid DEFAULT gen_random_uuid() NOT NULL, organization_id text NOT NULL, task_id text NOT NULL, plan_hash text NOT NULL, approved_by text NOT NULL, approved_at timestamp with time zone DEFAULT now() NOT NULL, reverted_by text, reverted_at timestamp with time zone, before_state jsonb NOT NULL, evidence_ref text NOT NULL, mode text NOT NULL, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.legacy_task_test_conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legacy_task_test_conversions FORCE ROW LEVEL SECURITY;

CREATE TABLE public.notifications (id text NOT NULL, organization_id text NOT NULL, user_id text NOT NULL, type text NOT NULL, title text NOT NULL, message text, is_read boolean DEFAULT false NOT NULL, read_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL, education_level education_level, related_student_id text, related_task_id text);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.organizations (id text DEFAULT (gen_random_uuid())::text NOT NULL, name text NOT NULL, code text DEFAULT ''::text NOT NULL, logo_url text, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.resource_tests (id uuid DEFAULT gen_random_uuid() NOT NULL, organization_id text NOT NULL, resource_id text NOT NULL, resource_topic_id text NOT NULL, test_number integer NOT NULL, question_count integer NOT NULL, start_page integer, end_page integer, revision integer DEFAULT 1 NOT NULL, state text DEFAULT 'DRAFT'::text NOT NULL, evidence_ref text, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.resource_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_tests FORCE ROW LEVEL SECURITY;

CREATE TABLE public.resource_units (id uuid DEFAULT gen_random_uuid() NOT NULL, organization_id text NOT NULL, resource_id text NOT NULL, code text NOT NULL, name text NOT NULL, sort_order integer DEFAULT 0 NOT NULL, archived_at timestamp with time zone, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.resource_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_units FORCE ROW LEVEL SECURITY;

CREATE TABLE public.student_resource_assignments (id text NOT NULL, organization_id text NOT NULL, student_id text NOT NULL, resource_id text NOT NULL, teacher_id text, assigned_by text, is_active boolean DEFAULT true NOT NULL, assigned_start_page integer, assigned_end_page integer, target_date date, daily_question_target integer, description text, status text DEFAULT 'ACTIVE'::text NOT NULL, assigned_at timestamp with time zone DEFAULT now() NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, education_level education_level DEFAULT 'MIDDLE_SCHOOL'::education_level NOT NULL);
ALTER TABLE public.student_resource_assignments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.student_test_progress (organization_id text NOT NULL, task_id text NOT NULL, student_id text NOT NULL, task_test_id uuid NOT NULL, study_record_id text NOT NULL, completed_at timestamp with time zone DEFAULT now() NOT NULL, withdrawn_at timestamp with time zone, revision integer DEFAULT 1 NOT NULL, correct_count integer, incorrect_count integer, blank_count integer, source text DEFAULT 'STUDENT_SUBMISSION'::text NOT NULL, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.student_test_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_test_progress FORCE ROW LEVEL SECURITY;

CREATE TABLE public.students (id text NOT NULL, organization_id text NOT NULL, user_id text NOT NULL, class_id text, student_number text, phone text, parent_phone text, notes text, is_active boolean DEFAULT true NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, education_level education_level DEFAULT 'MIDDLE_SCHOOL'::education_level NOT NULL);
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.study_records (id text NOT NULL, organization_id text NOT NULL, student_id text NOT NULL, resource_id text, task_id text, studied_on date NOT NULL, start_page integer, end_page integer, duration_minutes integer, actual_question_count integer DEFAULT 0 NOT NULL, notes text, is_deleted boolean DEFAULT false NOT NULL, deleted_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, subject_id text, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.study_records ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.task_tests (id uuid DEFAULT gen_random_uuid() NOT NULL, organization_id text NOT NULL, task_id text NOT NULL, student_id text NOT NULL, resource_id text NOT NULL, resource_test_id uuid NOT NULL, snapshot jsonb NOT NULL, question_count integer NOT NULL, sort_order integer NOT NULL, origin text DEFAULT 'ASSIGNED'::text NOT NULL, conversion_id uuid, inactive_at timestamp with time zone, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.task_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_tests FORCE ROW LEVEL SECURITY;

CREATE TABLE public.tasks (id text NOT NULL, organization_id text NOT NULL, student_id text NOT NULL, teacher_id text NOT NULL, subject_id text NOT NULL, resource_id text, resource_topic_id text, weekly_plan_id text, title text, task_date date NOT NULL, start_page integer, end_page integer, due_date date, status text DEFAULT 'PLANNED'::text NOT NULL, task_type text NOT NULL, target_question_count integer, target_duration_minutes integer, is_completed boolean DEFAULT false NOT NULL, student_completed_at timestamp with time zone, verification_status text DEFAULT 'PENDING'::text NOT NULL, verified_by text, teacher_verified_at timestamp with time zone, verification_note text, original_task_date date, is_deleted boolean DEFAULT false NOT NULL, deleted_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, class_assignment_batch_id uuid, assignment_kind text, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teacher_resource_assignments (id text NOT NULL, organization_id text NOT NULL, teacher_id text NOT NULL, resource_id text NOT NULL, assigned_by text, is_active boolean DEFAULT true NOT NULL, assigned_at timestamp with time zone DEFAULT now() NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, education_level education_level DEFAULT 'MIDDLE_SCHOOL'::education_level NOT NULL);
ALTER TABLE public.teacher_resource_assignments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teachers (id text NOT NULL, organization_id text NOT NULL, user_id text NOT NULL, branch_subject_id text, is_active boolean DEFAULT true NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, education_level education_level DEFAULT education_private.assessment_write_level() NOT NULL);
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_education_level_access (organization_id text NOT NULL, user_id text NOT NULL, education_level education_level NOT NULL, granted_by text, granted_at timestamp with time zone DEFAULT now() NOT NULL, revoked_at timestamp with time zone);
ALTER TABLE public.user_education_level_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_education_level_access FORCE ROW LEVEL SECURITY;

CREATE TABLE education_private.account_access_audit (id bigint GENERATED ALWAYS AS IDENTITY NOT NULL, organization_id text NOT NULL, actor_user_id text NOT NULL, target_user_id text NOT NULL, previous_levels education_level[] NOT NULL, new_levels education_level[] NOT NULL, recorded_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE education_private.account_access_audit ENABLE ROW LEVEL SECURITY;

ROLLBACK;
