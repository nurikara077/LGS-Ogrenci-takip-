-- Access to the private YKS table and protected assessment rows is through the
-- verified service-only operation, never direct table grants.
ALTER FUNCTION education_private.student_portal_snapshot(text,text,public.education_level) SECURITY DEFINER;
ALTER FUNCTION education_private.student_portal_write(text,text,public.education_level,jsonb) SECURITY DEFINER;
CREATE OR REPLACE FUNCTION education_private.school_notification_access(o text,a text,l public.education_level)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT l IS NOT NULL AND EXISTS(
  SELECT 1 FROM public.users u WHERE u.organization_id=o AND u.id=a AND u.is_active AND
  CASE WHEN u.role='TEACHER' THEN l=ANY(education_private.teacher_assignment_levels(o,a))
   WHEN u.role IN ('ADMIN','STUDENT') THEN EXISTS(
     SELECT 1 FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=a AND g.education_level=l AND g.revoked_at IS NULL
   ) AND (u.role='ADMIN' OR (
    (SELECT count(*) FROM public.students x WHERE x.organization_id=o AND x.user_id=a AND x.is_active)=1
    AND (SELECT count(*) FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=a AND g.revoked_at IS NULL)=1
    AND EXISTS(
     SELECT 1 FROM public.students s LEFT JOIN public.classes c ON c.id=s.class_id AND c.organization_id=o AND c.education_level=l AND c.is_active
      AND ((l='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12))
     WHERE s.organization_id=o AND s.user_id=a AND s.education_level=l AND s.is_active AND (s.class_id IS NULL OR c.id IS NOT NULL)
   ))) ELSE false END
 ) 
$$;
