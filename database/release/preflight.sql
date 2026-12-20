BEGIN READ ONLY;
SET LOCAL row_security=off;
SET LOCAL statement_timeout='60s';
SELECT
 (SELECT count(*) FROM public.classes WHERE grade_level IS NULL OR grade_level NOT BETWEEN 5 AND 8) AS unknown_grades,
 (SELECT count(*) FROM public.students s WHERE NOT EXISTS
  (SELECT FROM public.classes c WHERE c.id=s.class_id AND c.organization_id=s.organization_id)) AS unassigned,
 (SELECT count(*) FROM public.weekly_plans p
  LEFT JOIN public.students s ON s.id=p.student_id AND s.organization_id=p.organization_id
  LEFT JOIN public.teachers t ON t.id=p.teacher_id AND t.organization_id=p.organization_id
  WHERE s.id IS NULL OR t.id IS NULL OR p.week_end_date IS NULL OR p.week_end_date<p.week_start_date) AS invalid_plans,
 (SELECT count(*) FROM public.tasks t WHERE weekly_plan_id IS NOT NULL AND NOT EXISTS
  (SELECT FROM public.weekly_plans p WHERE p.id=t.weekly_plan_id AND p.organization_id=t.organization_id AND p.student_id=t.student_id)) AS invalid_task_links,
 (SELECT count(*) FROM (SELECT FROM public.students WHERE is_active AND user_id IS NOT NULL
  GROUP BY organization_id,user_id HAVING count(*)>1) d) AS duplicate_students,
 (SELECT count(*) FROM (SELECT FROM public.teachers WHERE is_active AND user_id IS NOT NULL
  GROUP BY organization_id,user_id HAVING count(*)>1) d) AS duplicate_teachers,
 to_regclass('public.auth_sessions') IS NOT NULL OR to_regtype('public.education_level') IS NOT NULL
 OR to_regnamespace('education_private') IS NOT NULL AS existing_release_objects;
ROLLBACK;
