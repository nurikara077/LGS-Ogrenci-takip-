SET ROLE service_role;
SET test.delay_batch = 'on';
WITH assignment_result AS MATERIALIZED (
  SELECT public.create_class_tasks_atomic(
    'admin-user',
    'org-test',
    'class-class-first-race',
    'teacher-test',
    'subject-test',
    'key-class-first-race-20261026-test',
    '[{"subjectId":"subject-test","resourceId":"resource-test","resourceTopicId":"topic-test","taskDate":"2026-10-26","dueDate":"2026-10-27","taskType":"TOPIC_TARGET","targetQuestionCount":0,"targetDurationMinutes":0,"startPage":8,"endPage":29}]'::jsonb
  ) AS result
)
SELECT result->>'replayed', result->>'studentCount', result->>'createdCount'
FROM assignment_result;
