ALTER TABLE public.resources ADD COLUMN name text;
ALTER TABLE public.resource_topics
  ADD COLUMN organization_id text,
  ADD COLUMN name text,
  ADD COLUMN start_page integer,
  ADD COLUMN end_page integer,
  ADD COLUMN sort_order integer;

UPDATE public.resources
   SET name = id;
UPDATE public.resource_topics AS topic
   SET organization_id = resource.organization_id,
       name = 'Synthetic full topic',
       start_page = 1,
       end_page = 10,
       sort_order = 1
  FROM public.resources AS resource
 WHERE resource.id = topic.resource_id;

CREATE FUNCTION public.repair_fenomen8b_missing_tasks_atomic(text)
RETURNS jsonb
LANGUAGE sql
AS $function$
  SELECT '{}'::jsonb
$function$;
GRANT EXECUTE ON FUNCTION public.repair_fenomen8b_missing_tasks_atomic(text) TO service_role;

INSERT INTO public.classes (id, organization_id, is_active)
VALUES ('repair-class-general', 'org-test', true);

INSERT INTO public.teacher_class_relations (
  id, teacher_id, organization_id, class_id, subject_id, is_active
) VALUES (
  'repair-relation-general',
  'teacher-test',
  'org-test',
  'repair-class-general',
  'subject-test',
  true
);

INSERT INTO public.class_resource_assignments (organization_id, class_id, resource_id, is_active)
VALUES ('org-test', 'repair-class-general', 'resource-test', true);

INSERT INTO public.users (id, organization_id, role, is_active)
VALUES
  ('repair-account-1', 'org-test', 'STUDENT', true),
  ('repair-account-2', 'org-test', 'STUDENT', true),
  ('repair-account-3', 'org-test', 'STUDENT', true);

INSERT INTO public.students (id, organization_id, user_id, class_id, is_active)
VALUES
  ('repair-student-1', 'org-test', 'repair-account-1', 'repair-class-general', true),
  ('repair-student-2', 'org-test', 'repair-account-2', 'repair-class-general', true),
  ('repair-student-3', 'org-test', 'repair-account-3', 'repair-class-general', true);

INSERT INTO public.tasks (
  id,
  organization_id,
  student_id,
  teacher_id,
  subject_id,
  resource_id,
  resource_topic_id,
  task_date,
  start_page,
  end_page,
  due_date,
  status,
  task_type,
  is_completed,
  verification_status,
  is_deleted
)
VALUES
  ('repair-existing-1', 'org-test', 'repair-student-1', 'teacher-test', 'subject-test',
   'resource-test', 'topic-test', DATE '2026-10-25', 1, 3, DATE '2026-10-26',
   'PLANNED', 'TOPIC_TARGET', false, 'PENDING', false),
  ('repair-existing-2', 'org-test', 'repair-student-2', 'teacher-test', 'subject-test',
   'resource-test', 'topic-test', DATE '2026-10-25', 1, 3, DATE '2026-10-26',
   'PLANNED', 'TOPIC_TARGET', false, 'PENDING', false),
  ('repair-existing-page-9-1', 'org-test', 'repair-student-1', 'teacher-test', 'subject-test',
   'resource-test', 'topic-test', DATE '2026-10-25', 9, 9, DATE '2026-10-26',
   'PLANNED', 'TOPIC_TARGET', false, 'PENDING', false),
  ('repair-existing-page-9-2', 'org-test', 'repair-student-2', 'teacher-test', 'subject-test',
   'resource-test', 'topic-test', DATE '2026-10-25', 9, 9, DATE '2026-10-26',
   'PLANNED', 'TOPIC_TARGET', false, 'PENDING', false),
  ('repair-existing-page-8-1', 'org-test', 'repair-student-1', 'teacher-test', 'subject-test',
   'resource-test', 'topic-test', DATE '2026-10-25', 8, 8, DATE '2026-10-26',
   'PLANNED', 'TOPIC_TARGET', false, 'PENDING', false),
  ('repair-existing-page-8-2', 'org-test', 'repair-student-2', 'teacher-test', 'subject-test',
   'resource-test', 'topic-test', DATE '2026-10-25', 8, 8, DATE '2026-10-26',
   'PLANNED', 'TOPIC_TARGET', false, 'PENDING', false),
  ('repair-protected-verified', 'org-test', 'repair-student-1', 'teacher-test', 'subject-test',
   'resource-test', 'topic-test', DATE '2026-10-25', 7, 7, DATE '2026-10-26',
   'COMPLETED', 'TOPIC_TARGET', true, 'VERIFIED', false),
  ('repair-protected-deleted', 'org-test', 'repair-student-3', 'teacher-test', 'subject-test',
   'resource-test', 'topic-test', DATE '2026-10-25', 9, 9, DATE '2026-10-26',
   'PLANNED', 'TOPIC_TARGET', false, 'PENDING', true);

CREATE TABLE public.class_repair_protected_before AS
SELECT id, pg_catalog.to_jsonb(task) AS row_data
FROM public.tasks AS task
WHERE task.student_id::text LIKE 'repair-student-%';

GRANT SELECT ON public.class_repair_protected_before TO service_role;

CREATE FUNCTION public.test_fail_class_repair_insert()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF pg_catalog.current_setting('app.class_task_repair_test_fail', true) = 'on'
    AND NEW.student_id = 'repair-student-3'
    AND NEW.start_page = 1
    AND NEW.end_page = 3 THEN
    RAISE EXCEPTION USING
      ERRCODE = '23514',
      MESSAGE = 'TEST_INJECTED_CLASS_REPAIR_FAILURE',
      CONSTRAINT = 'test_class_repair_force_rollback';
  END IF;
  RETURN NEW;
END
$function$;
CREATE TRIGGER test_fail_class_repair_insert
BEFORE INSERT ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.test_fail_class_repair_insert();
GRANT EXECUTE ON FUNCTION public.test_fail_class_repair_insert() TO service_role;
