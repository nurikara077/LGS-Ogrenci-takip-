CREATE OR REPLACE FUNCTION education_private.portal_target_missing_tests(org text, level public.education_level, target_class text, book text, individual text)
RETURNS TABLE(test_id uuid, pupil text) LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$
  WITH covered AS MATERIALIZED (
    SELECT tt.resource_test_id,tt.student_id
    FROM public.task_tests tt
    JOIN public.tasks t ON (t.organization_id,t.education_level,t.id,t.student_id,t.resource_id)
      = (tt.organization_id,tt.education_level,tt.task_id,tt.student_id,tt.resource_id)
    WHERE tt.organization_id=org AND tt.education_level=level AND tt.resource_id=book
      AND tt.inactive_at IS NULL AND NOT t.is_deleted AND t.task_type='TEST_TARGET'
      AND NOT EXISTS (SELECT FROM public.class_task_prejoin_task_evaluations e
                      WHERE e.organization_id=org AND e.task_id=t.id)
    UNION ALL
    -- A legacy topic assignment covers the whole topic, not a similarly named book.
    SELECT r.id,t.student_id
    FROM public.tasks t JOIN public.resource_tests r
      ON (r.organization_id,r.education_level,r.resource_id,r.resource_topic_id)
       = (t.organization_id,t.education_level,t.resource_id,t.resource_topic_id)
    WHERE t.organization_id=org AND t.education_level=level AND t.resource_id=book
      AND NOT t.is_deleted AND t.task_type='TOPIC_TARGET' AND r.state='PUBLISHED'
      AND NOT EXISTS (SELECT FROM public.class_task_prejoin_task_evaluations e
                      WHERE e.organization_id=org AND e.task_id=t.id)
    UNION ALL
    -- Legacy page-only homework counts only for a unique, exact published test.
    SELECT r.id,t.student_id
    FROM public.tasks t JOIN public.resource_tests r
      ON (r.organization_id,r.education_level,r.resource_id,r.start_page,r.end_page)
       = (t.organization_id,t.education_level,t.resource_id,t.start_page,t.end_page)
    WHERE t.organization_id=org AND t.education_level=level AND t.resource_id=book
      AND NOT t.is_deleted AND t.task_type='TOPIC_TARGET' AND t.resource_topic_id IS NULL
      AND t.start_page>0 AND t.end_page>=t.start_page AND r.state='PUBLISHED'
      AND NOT EXISTS (SELECT FROM public.resource_tests other
        WHERE other.organization_id=org AND other.education_level=level AND other.resource_id=book
          AND other.state='PUBLISHED' AND other.id<>r.id
          AND other.start_page<=t.end_page AND other.end_page>=t.start_page)
      AND NOT EXISTS (SELECT FROM public.class_task_prejoin_task_evaluations e
                      WHERE e.organization_id=org AND e.task_id=t.id)
  )
  SELECT r.id,s.id FROM public.students s
  JOIN public.users u ON u.organization_id=org AND u.id=s.user_id AND u.is_active AND u.role='STUDENT'
  JOIN public.resource_tests r ON r.organization_id=org AND r.education_level=level AND r.resource_id=book AND r.state='PUBLISHED'
  WHERE s.organization_id=org AND s.education_level=level AND ((individual IS NULL AND s.class_id=target_class) OR s.id=individual) AND s.is_active
    AND NOT EXISTS (SELECT FROM covered c WHERE c.resource_test_id=r.id AND c.student_id=s.id);
$$;
