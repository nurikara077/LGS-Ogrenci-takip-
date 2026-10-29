SET ROLE service_role;
SET test.delay_batch = 'on';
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
  task_type
)
VALUES (
  'task-private-after-class-race',
  'org-test',
  'student-class-first-race-1',
  'teacher-test',
  'subject-test',
  'resource-test',
  'topic-test',
  DATE '2026-10-26',
  20,
  24,
  DATE '2026-10-27',
  'TOPIC_TARGET'
);
