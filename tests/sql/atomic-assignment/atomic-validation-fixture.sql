DO $roles$
BEGIN
  CREATE ROLE anon NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END
$roles$;
DO $roles$
BEGIN
  CREATE ROLE authenticated NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END
$roles$;
DO $roles$
BEGIN
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL;
END
$roles$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE TABLE public.users (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  role text NOT NULL,
  is_active boolean NOT NULL
);
CREATE TABLE public.classes (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  is_active boolean NOT NULL
);
CREATE TABLE public.subjects (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  is_active boolean NOT NULL
);
CREATE TABLE public.teachers (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES public.users(id),
  organization_id text NOT NULL,
  branch_subject_id text NOT NULL REFERENCES public.subjects(id),
  is_active boolean NOT NULL
);
CREATE TABLE public.teacher_class_relations (
  id text PRIMARY KEY,
  teacher_id text NOT NULL REFERENCES public.teachers(id),
  organization_id text NOT NULL,
  class_id text NOT NULL REFERENCES public.classes(id),
  subject_id text NOT NULL REFERENCES public.subjects(id),
  is_active boolean NOT NULL
);
CREATE TABLE public.students (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  user_id text NOT NULL REFERENCES public.users(id),
  class_id text REFERENCES public.classes(id),
  is_active boolean NOT NULL
);
CREATE TABLE public.resources (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  subject_id text NOT NULL REFERENCES public.subjects(id),
  is_archived boolean NOT NULL,
  is_deleted boolean NOT NULL
);
CREATE TABLE public.resource_topics (
  id text PRIMARY KEY,
  resource_id text NOT NULL REFERENCES public.resources(id)
);
CREATE TABLE public.class_resource_assignments (
  organization_id text NOT NULL,
  class_id text NOT NULL REFERENCES public.classes(id),
  resource_id text NOT NULL REFERENCES public.resources(id),
  is_active boolean NOT NULL
);
CREATE TABLE public.student_resource_assignments (
  organization_id text NOT NULL,
  student_id text NOT NULL REFERENCES public.students(id),
  resource_id text NOT NULL REFERENCES public.resources(id),
  is_active boolean NOT NULL
);
CREATE TABLE public.teacher_resource_assignments (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  teacher_id text NOT NULL REFERENCES public.teachers(id),
  resource_id text NOT NULL REFERENCES public.resources(id),
  is_active boolean NOT NULL
);
CREATE TABLE public.tasks (
  id text PRIMARY KEY,
  organization_id text NOT NULL,
  student_id text NOT NULL REFERENCES public.students(id),
  teacher_id text NOT NULL REFERENCES public.teachers(id),
  subject_id text NOT NULL REFERENCES public.subjects(id),
  resource_id text REFERENCES public.resources(id),
  resource_topic_id text REFERENCES public.resource_topics(id),
  weekly_plan_id text,
  title text,
  task_date date NOT NULL,
  start_page integer,
  end_page integer,
  due_date date,
  assigned_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'ASSIGNED',
  task_type text NOT NULL,
  target_question_count integer,
  target_duration_minutes integer,
  is_completed boolean NOT NULL DEFAULT false,
  student_completed_at timestamptz,
  verification_status text NOT NULL DEFAULT 'PENDING',
  verified_by text,
  teacher_verified_at timestamptz,
  verification_note text,
  original_task_date date NULL,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tasks_page_range_check CHECK (
    start_page IS NULL OR end_page IS NULL OR end_page >= start_page
  )
);

CREATE FUNCTION public.test_fail_mid_batch()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.student_id = 'student-rollback-10' THEN
    RAISE EXCEPTION USING MESSAGE = 'TEST_INJECTED_INSERT_FAILURE';
  END IF;
  RETURN NEW;
END
$function$;
CREATE TRIGGER test_fail_mid_batch
BEFORE INSERT ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.test_fail_mid_batch();

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.test_fail_mid_batch() TO service_role;

INSERT INTO public.users (id, organization_id, role, is_active) VALUES
  ('admin-user', 'org-test', 'ADMIN', true),
  ('teacher-user', 'org-test', 'TEACHER', true),
  ('teacher-other-subject-user', 'org-test', 'TEACHER', true),
  ('inactive-account', 'org-test', 'STUDENT', false);
INSERT INTO public.classes (id, organization_id, is_active)
SELECT 'class-' || class_case, 'org-test', true
FROM unnest(ARRAY[
  'success', 'teacher-authorized', 'rollback', 'retry', 'concurrent', 'disconnect', 'denied',
  'cross-private', 'cross-class', 'cross-self',
  'cross-book', 'class-first-race', 'private-first-race'
]) AS class_case;
INSERT INTO public.subjects (id, organization_id, is_active)
VALUES ('subject-test', 'org-test', true),
       ('subject-other', 'org-test', true);
INSERT INTO public.teachers (id, user_id, organization_id, branch_subject_id, is_active)
VALUES ('teacher-test', 'teacher-user', 'org-test', 'subject-test', true),
       ('teacher-other-subject', 'teacher-other-subject-user', 'org-test', 'subject-other', true);
INSERT INTO public.teacher_class_relations (id, teacher_id, organization_id, class_id, subject_id, is_active)
SELECT 'relation-' || class_case, 'teacher-test', 'org-test', 'class-' || class_case, 'subject-test', true
FROM unnest(ARRAY[
  'success', 'teacher-authorized', 'rollback', 'retry', 'concurrent', 'disconnect',
  'cross-private', 'cross-class', 'cross-self',
  'cross-book', 'class-first-race', 'private-first-race'
]) AS class_case;
INSERT INTO public.teacher_class_relations (id, teacher_id, organization_id, class_id, subject_id, is_active)
VALUES ('relation-other-subject-cross-book', 'teacher-other-subject', 'org-test',
        'class-cross-book', 'subject-other', true);
INSERT INTO public.users (id, organization_id, role, is_active)
SELECT 'account-' || class_case || '-' || student_number, 'org-test', 'STUDENT', true
FROM unnest(ARRAY['success', 'teacher-authorized', 'rollback', 'retry', 'concurrent', 'disconnect']) AS class_case
CROSS JOIN generate_series(1, 19) AS student_number;
INSERT INTO public.students (id, organization_id, user_id, class_id, is_active)
SELECT 'student-' || class_case || '-' || student_number, 'org-test',
       'account-' || class_case || '-' || student_number, 'class-' || class_case, true
FROM unnest(ARRAY['success', 'teacher-authorized', 'rollback', 'retry', 'concurrent', 'disconnect']) AS class_case
CROSS JOIN generate_series(1, 19) AS student_number;
INSERT INTO public.users (id, organization_id, role, is_active)
VALUES ('account-success-inactive', 'org-test', 'STUDENT', true);
INSERT INTO public.students (id, organization_id, user_id, class_id, is_active)
VALUES ('student-success-inactive', 'org-test', 'account-success-inactive', 'class-success', false),
       ('student-success-inactive-user', 'org-test', 'inactive-account', 'class-success', true);
INSERT INTO public.resources (id, organization_id, subject_id, is_archived, is_deleted)
VALUES ('resource-test', 'org-test', 'subject-test', false, false),
       ('resource-test-2', 'org-test', 'subject-test', false, false),
       ('resource-test-unassigned', 'org-test', 'subject-test', false, false);
INSERT INTO public.resource_topics (id, resource_id)
VALUES ('topic-test', 'resource-test'),
       ('topic-test-2', 'resource-test-2'),
       ('topic-test-unassigned', 'resource-test-unassigned');
INSERT INTO public.teacher_resource_assignments (id, organization_id, teacher_id, resource_id, is_active)
VALUES ('resource-assignment-test', 'org-test', 'teacher-test', 'resource-test', true),
       ('resource-assignment-test-2', 'org-test', 'teacher-test', 'resource-test-2', true),
       ('resource-assignment-other-org', 'org-other', 'teacher-test', 'resource-test-unassigned', true),
       ('resource-assignment-other-subject', 'org-test', 'teacher-other-subject', 'resource-test', true);
INSERT INTO public.class_resource_assignments (organization_id, class_id, resource_id, is_active)
SELECT 'org-test', 'class-' || class_case, 'resource-test', true
FROM unnest(ARRAY['success', 'teacher-authorized', 'rollback', 'retry', 'concurrent', 'disconnect']) AS class_case;

INSERT INTO public.users (id, organization_id, role, is_active)
SELECT 'account-' || class_case || '-' || student_number, 'org-test', 'STUDENT', true
FROM unnest(ARRAY[
  'cross-private', 'cross-class', 'cross-self',
  'cross-book', 'class-first-race', 'private-first-race'
]) AS class_case
CROSS JOIN generate_series(1, 19) AS student_number;
INSERT INTO public.students (id, organization_id, user_id, class_id, is_active)
SELECT 'student-' || class_case || '-' || student_number, 'org-test',
       'account-' || class_case || '-' || student_number, 'class-' || class_case, true
FROM unnest(ARRAY[
  'cross-private', 'cross-class', 'cross-self',
  'cross-book', 'class-first-race', 'private-first-race'
]) AS class_case
CROSS JOIN generate_series(1, 19) AS student_number;
INSERT INTO public.class_resource_assignments (organization_id, class_id, resource_id, is_active)
SELECT 'org-test', 'class-' || class_case, 'resource-test', true
FROM unnest(ARRAY[
  'cross-private', 'cross-class', 'cross-self',
  'cross-book', 'class-first-race', 'private-first-race'
]) AS class_case;

INSERT INTO public.class_resource_assignments (organization_id, class_id, resource_id, is_active)
VALUES
  ('org-test', 'class-cross-book', 'resource-test-2', true),
  ('org-test', 'class-class-first-race', 'resource-test', true),
  ('org-test', 'class-private-first-race', 'resource-test', true);

INSERT INTO public.tasks (
  id, organization_id, student_id, teacher_id, subject_id, resource_id,
  resource_topic_id, task_date, start_page, end_page, due_date, task_type
)
VALUES (
  'task-private-existing', 'org-test', 'student-cross-private-1',
  'teacher-test', 'subject-test', 'resource-test', 'topic-test',
  DATE '2026-10-26', 8, 29, DATE '2026-10-27', 'TOPIC_TARGET'
);
