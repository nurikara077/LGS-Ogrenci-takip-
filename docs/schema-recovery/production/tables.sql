-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

CREATE TABLE public.auth_credentials (user_id text NOT NULL, password_hash text NOT NULL, must_change_password boolean DEFAULT false NOT NULL, password_updated_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.auth_credentials ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.class_resource_assignments (id text NOT NULL, organization_id text NOT NULL, class_id text NOT NULL, resource_id text NOT NULL, assigned_by text, is_active boolean DEFAULT true NOT NULL, assigned_at timestamp with time zone DEFAULT now() NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.class_resource_assignments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.completed_pages (id text NOT NULL, organization_id text NOT NULL, student_id text NOT NULL, resource_id text NOT NULL, assignment_id text NOT NULL, task_id text, page_number integer NOT NULL, completed_at timestamp with time zone DEFAULT now() NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.completed_pages ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.homework_write_requests (organization_id text NOT NULL, actor_id text NOT NULL, operation text NOT NULL, request_key text NOT NULL, request_body jsonb NOT NULL, result jsonb, created_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.homework_write_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework_write_requests FORCE ROW LEVEL SECURITY;

CREATE TABLE public.legacy_task_test_conversions (id uuid DEFAULT gen_random_uuid() NOT NULL, organization_id text NOT NULL, task_id text NOT NULL, plan_hash text NOT NULL, approved_by text NOT NULL, approved_at timestamp with time zone DEFAULT now() NOT NULL, reverted_by text, reverted_at timestamp with time zone, before_state jsonb NOT NULL, evidence_ref text NOT NULL, mode text NOT NULL);
ALTER TABLE public.legacy_task_test_conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legacy_task_test_conversions FORCE ROW LEVEL SECURITY;

CREATE TABLE public.notifications (id text NOT NULL, organization_id text NOT NULL, user_id text NOT NULL, type text NOT NULL, title text NOT NULL, message text, is_read boolean DEFAULT false NOT NULL, read_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.organizations (id text NOT NULL, name text NOT NULL, code text, logo_url text, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.resource_tests (id uuid DEFAULT gen_random_uuid() NOT NULL, organization_id text NOT NULL, resource_id text NOT NULL, resource_topic_id text NOT NULL, test_number integer NOT NULL, question_count integer NOT NULL, start_page integer, end_page integer, revision integer DEFAULT 1 NOT NULL, state text DEFAULT 'DRAFT'::text NOT NULL, evidence_ref text);
ALTER TABLE public.resource_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_tests FORCE ROW LEVEL SECURITY;

CREATE TABLE public.resource_units (id uuid DEFAULT gen_random_uuid() NOT NULL, organization_id text NOT NULL, resource_id text NOT NULL, code text NOT NULL, name text NOT NULL, sort_order integer DEFAULT 0 NOT NULL, archived_at timestamp with time zone);
ALTER TABLE public.resource_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_units FORCE ROW LEVEL SECURITY;

CREATE TABLE public.student_resource_assignments (id text NOT NULL, organization_id text NOT NULL, student_id text NOT NULL, resource_id text NOT NULL, teacher_id text, assigned_by text, is_active boolean DEFAULT true NOT NULL, assigned_at timestamp with time zone DEFAULT now() NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, assigned_start_page integer, assigned_end_page integer, target_date date, daily_question_target integer, description text, status text DEFAULT 'ACTIVE'::text);
ALTER TABLE public.student_resource_assignments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.student_test_progress (organization_id text NOT NULL, task_id text NOT NULL, student_id text NOT NULL, task_test_id uuid NOT NULL, study_record_id text NOT NULL, completed_at timestamp with time zone DEFAULT now() NOT NULL, withdrawn_at timestamp with time zone, revision integer DEFAULT 1 NOT NULL, correct_count integer, incorrect_count integer, blank_count integer, source text DEFAULT 'STUDENT_SUBMISSION'::text NOT NULL);
ALTER TABLE public.student_test_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_test_progress FORCE ROW LEVEL SECURITY;

CREATE TABLE public.students (id text NOT NULL, organization_id text NOT NULL, user_id text NOT NULL, class_id text, student_number text, is_active boolean DEFAULT true NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, phone text, parent_phone text, notes text);
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.study_records (id text NOT NULL, organization_id text NOT NULL, student_id text NOT NULL, resource_id text, task_id text, studied_on date DEFAULT CURRENT_DATE NOT NULL, start_page integer, end_page integer, duration_minutes integer, notes text, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, actual_question_count integer NOT NULL, is_deleted boolean DEFAULT false NOT NULL, deleted_at timestamp with time zone, subject_id text);
ALTER TABLE public.study_records ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.task_tests (id uuid DEFAULT gen_random_uuid() NOT NULL, organization_id text NOT NULL, task_id text NOT NULL, student_id text NOT NULL, resource_id text NOT NULL, resource_test_id uuid NOT NULL, snapshot jsonb NOT NULL, question_count integer NOT NULL, sort_order integer NOT NULL, origin text DEFAULT 'ASSIGNED'::text NOT NULL, conversion_id uuid, inactive_at timestamp with time zone);
ALTER TABLE public.task_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_tests FORCE ROW LEVEL SECURITY;

CREATE TABLE public.tasks (id text NOT NULL, organization_id text NOT NULL, student_id text NOT NULL, teacher_id text, resource_id text, resource_topic_id text, weekly_plan_id text, title text, start_page integer, end_page integer, assigned_date date DEFAULT CURRENT_DATE NOT NULL, due_date date, control_date date, status text DEFAULT 'ASSIGNED'::text NOT NULL, student_completed_at timestamp with time zone, teacher_verified_at timestamp with time zone, is_deleted boolean DEFAULT false NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, task_date date NOT NULL, subject_id text NOT NULL, task_type text NOT NULL, target_question_count integer, target_duration_minutes integer, is_completed boolean DEFAULT false NOT NULL, verification_status text DEFAULT 'PENDING'::text NOT NULL, verified_by text, verification_note text, original_task_date date, class_assignment_batch_id uuid, assignment_kind text);
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teacher_resource_assignments (id text NOT NULL, organization_id text NOT NULL, teacher_id text NOT NULL, resource_id text NOT NULL, assigned_by text, is_active boolean DEFAULT true NOT NULL, assigned_at timestamp with time zone DEFAULT now() NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.teacher_resource_assignments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teachers (id text NOT NULL, organization_id text NOT NULL, user_id text NOT NULL, branch_subject_id text, is_active boolean DEFAULT true NOT NULL, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL);
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;

ROLLBACK;
