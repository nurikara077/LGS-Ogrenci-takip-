CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE SCHEMA education_private;
CREATE TYPE public.education_level AS ENUM ('MIDDLE_SCHOOL','HIGH_SCHOOL');
CREATE FUNCTION education_private.assessment_write_level() RETURNS public.education_level
LANGUAGE sql AS $$ SELECT 'MIDDLE_SCHOOL'::public.education_level $$;
CREATE TABLE public.weekly_plans (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text, organization_id text NOT NULL,
  student_id text NOT NULL, created_by_teacher_id text NOT NULL,
  start_date date NOT NULL, end_date date NOT NULL, title text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL'
);
CREATE TABLE public.exam_result_imports (
  id uuid PRIMARY KEY, organization_id text NOT NULL, education_level public.education_level NOT NULL
);
CREATE TABLE public.exam_result_import_rows (
  import_id uuid REFERENCES public.exam_result_imports, organization_id text NOT NULL,
  education_level public.education_level NOT NULL, student_label text, student_number text,
  subject_scores jsonb, row_number int, UNIQUE(import_id,row_number)
);
CREATE TABLE public.classes(id text, organization_id text,is_active boolean);
CREATE TABLE public.users(id text, organization_id text,is_active boolean,role text);
CREATE TABLE public.resources(id text);
CREATE TABLE public.resource_topics(id text,organization_id text,resource_id text,resource_unit_id uuid);
CREATE TABLE public.class_task_assignment_batches(id uuid,organization_id text,class_id text);
CREATE TABLE public.class_task_prejoin_task_evaluations(organization_id text,task_id text);
