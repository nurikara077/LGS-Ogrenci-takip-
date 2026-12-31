-- Read only. Class and account scope are checked for every branch switch.
CREATE OR REPLACE FUNCTION education_private.admin_school_class_detail(o text,a text,l public.education_level,p_class text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE result jsonb;
BEGIN
  IF l IS NULL OR NOT coalesce(l=ANY(education_private.admin_school_levels(o,a)),false) THEN
    RAISE EXCEPTION 'Class outside scope' USING ERRCODE='42501';
  END IF;
  SELECT jsonb_build_object('educationLevel',l,'classId',c.id,
    'students',coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'number',s.student_number) ORDER BY s.name,s.id)
      FROM education_private.admin_school_students(o,l) s WHERE s.class_id=c.id
    ),'[]'::jsonb),
    'teachers',coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',u.display_name,'subject',b.name) ORDER BY b.name,u.display_name,t.id)
      FROM public.teachers t
      JOIN public.users u ON u.id=t.user_id AND u.organization_id=o AND u.role='TEACHER' AND u.is_active
      JOIN public.subjects b ON b.id=t.branch_subject_id AND b.organization_id=o AND b.education_level=l AND b.is_active
      WHERE t.organization_id=o AND t.education_level=l AND t.is_active AND EXISTS (
        SELECT 1 FROM public.teacher_class_relations r WHERE r.organization_id=o AND r.education_level=l
          AND r.teacher_id=t.id AND r.subject_id=b.id AND r.class_id=c.id AND r.is_active)
    ),'[]'::jsonb),
    'resources',coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'subject',s.name,'archived',b.is_archived) ORDER BY b.name,b.id)
      FROM public.resources b LEFT JOIN public.subjects s ON s.organization_id=o AND s.education_level=l AND s.id=b.subject_id
      WHERE b.organization_id=o AND b.education_level=l AND NOT b.is_deleted AND EXISTS (
        SELECT 1 FROM public.class_resource_assignments r WHERE r.organization_id=o AND r.education_level=l
          AND r.class_id=c.id AND r.resource_id=b.id AND r.is_active)
    ),'[]'::jsonb)
  ) INTO result FROM education_private.admin_school_classes(o,l) c WHERE c.id=p_class;
  IF result IS NULL THEN RAISE EXCEPTION 'Class outside scope' USING ERRCODE='42501'; END IF;
  RETURN result;
END $fn$;
REVOKE ALL ON FUNCTION education_private.admin_school_class_detail(text,text,public.education_level,text)
  FROM PUBLIC,anon,authenticated,lgs_education_runtime,service_role;
GRANT EXECUTE ON FUNCTION education_private.admin_school_class_detail(text,text,public.education_level,text) TO service_role;
CREATE OR REPLACE FUNCTION public.education_admin_school_class_detail(o text,a text,l public.education_level,p_class text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
RETURN education_private.admin_school_class_detail(o,a,l,p_class);
REVOKE ALL ON FUNCTION public.education_admin_school_class_detail(text,text,public.education_level,text)
  FROM PUBLIC,anon,authenticated,lgs_education_runtime,service_role;
GRANT EXECUTE ON FUNCTION public.education_admin_school_class_detail(text,text,public.education_level,text) TO service_role;
