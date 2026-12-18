-- Staging only: requires teacher_assignment_effective_access.
-- Read-only snapshot: one statement, fresh assignment checks, explicit organization and level.
-- No email, phone, notes, resource or task records are exposed.
CREATE OR REPLACE FUNCTION education_private.teacher_portal_students_preview(
  p_org text, p_actor text, p_level public.education_level DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  access jsonb;
  selected public.education_level;
  result jsonb;
BEGIN
  access := education_private.teacher_school_access_metadata(p_org,p_actor);
  selected := COALESCE(p_level,(access->>'defaultLevel')::public.education_level);
  IF selected IS NULL THEN
    RETURN jsonb_build_object('access',access,'educationLevel',NULL,'students','[]'::jsonb,'studentCount',0);
  END IF;
  IF NOT (access->'allowedLevels' ? selected::text) THEN
    RAISE EXCEPTION 'Education level access required' USING ERRCODE='42501';
  END IF;
  WITH profiles AS MATERIALIZED (
    SELECT t.id FROM public.teachers t
    WHERE t.organization_id=p_org AND t.user_id=p_actor AND t.education_level=selected AND t.is_active
  ), active_classes AS MATERIALIZED (
    SELECT c.id,c.name,c.grade_level FROM public.classes c
    WHERE c.organization_id=p_org AND c.education_level=selected AND c.is_active
      AND ((selected='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8)
        OR (selected='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12))
  ), assigned_classes AS MATERIALIZED (
    SELECT DISTINCT c.id FROM active_classes c
    JOIN public.teacher_class_relations r ON r.class_id=c.id AND r.organization_id=p_org
      AND r.education_level=selected AND r.is_active
    JOIN profiles t ON t.id=r.teacher_id
    JOIN public.subjects s ON s.id=r.subject_id AND s.organization_id=p_org
      AND s.education_level=selected AND s.is_active
  ), direct_students AS MATERIALIZED (
    SELECT DISTINCT r.student_id FROM public.teacher_student_relations r
    JOIN profiles t ON t.id=r.teacher_id
    WHERE r.organization_id=p_org AND r.education_level=selected AND r.is_active
      AND r.relation_type IN ('PRIVATE_TUTOR','INSTITUTIONAL')
  ), visible AS MATERIALIZED (
    SELECT s.id,u.display_name,c.name AS class_name,c.grade_level,
      (d.student_id IS NOT NULL) AS individually_assigned
    FROM public.students s
    JOIN public.users u ON u.id=s.user_id AND u.organization_id=p_org AND u.role='STUDENT' AND u.is_active
    LEFT JOIN active_classes c ON c.id=s.class_id
    LEFT JOIN assigned_classes a ON a.id=s.class_id
    LEFT JOIN direct_students d ON d.student_id=s.id
    WHERE s.organization_id=p_org AND s.education_level=selected AND s.is_active
      AND (s.class_id IS NULL OR c.id IS NOT NULL)
      AND (a.id IS NOT NULL OR d.student_id IS NOT NULL)
  ), page AS (
    SELECT * FROM visible ORDER BY display_name,id LIMIT 500
  )
  SELECT jsonb_build_object(
    'access',access,'educationLevel',selected,
    'studentCount',(SELECT count(*) FROM visible),
    'students',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',id,'name',display_name,'className',class_name,'gradeLevel',grade_level,
      'individuallyAssigned',individually_assigned) ORDER BY display_name,id) FROM page),'[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION education_private.teacher_portal_students_preview(text,text,public.education_level) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_portal_students_preview(text,text,public.education_level) TO service_role;

CREATE OR REPLACE FUNCTION public.education_teacher_portal_students_preview(
  p_org text,p_actor text,p_level public.education_level DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $function$ SELECT education_private.teacher_portal_students_preview(p_org,p_actor,p_level) $function$;
REVOKE ALL ON FUNCTION public.education_teacher_portal_students_preview(text,text,public.education_level) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION public.education_teacher_portal_students_preview(text,text,public.education_level) TO service_role;
