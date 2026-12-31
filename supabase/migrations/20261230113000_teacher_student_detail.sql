-- Detail only. No grants are populated by this migration.
CREATE TABLE education_private.teacher_contact_permissions (
 organization_id text NOT NULL REFERENCES public.organizations(id),
 actor_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 student_id text NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 education_level public.education_level NOT NULL,
 allow_phone boolean NOT NULL DEFAULT false,
 allow_parent_phone boolean NOT NULL DEFAULT false,
 PRIMARY KEY (organization_id,actor_id,student_id,education_level)
);
REVOKE ALL ON education_private.teacher_contact_permissions FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
ALTER TABLE education_private.teacher_contact_permissions ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION education_private.teacher_student_detail(p_org text,p_actor text,p_level public.education_level,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
 roster jsonb;
 profile jsonb;
BEGIN
 IF p_level IS NULL THEN RAISE EXCEPTION 'Missing level' USING ERRCODE='42501'; END IF;
 roster := education_private.teacher_portal_students_preview(p_org,p_actor,p_level);
 IF NOT EXISTS (SELECT FROM jsonb_array_elements(roster->'students') item WHERE item->>'id'=p_student) THEN
   RETURN roster;
 END IF;
 SELECT jsonb_strip_nulls(jsonb_build_object(
   'id',s.id,'schoolName',o.name,'studentNumber',s.student_number,
   'permittedPhone',CASE WHEN g.allow_phone THEN s.phone END,
   'permittedParentPhone',CASE WHEN g.allow_parent_phone THEN s.parent_phone END))
 INTO profile FROM public.students s JOIN public.organizations o ON o.id=s.organization_id
 LEFT JOIN education_private.teacher_contact_permissions g ON g.organization_id=s.organization_id
   AND g.student_id=s.id AND g.actor_id=p_actor AND g.education_level=s.education_level
 WHERE s.id=p_student AND s.organization_id=p_org AND s.education_level=p_level AND s.is_active;
 RETURN roster || jsonb_build_object('detail',profile);
END $$;
REVOKE ALL ON FUNCTION education_private.teacher_student_detail(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_student_detail(text,text,public.education_level,text) TO service_role;

CREATE FUNCTION public.education_teacher_student_detail(p_org text,p_actor text,p_level public.education_level,p_student text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO ''
AS $$ SELECT education_private.teacher_student_detail(p_org,p_actor,p_level,p_student) $$;
REVOKE ALL ON FUNCTION public.education_teacher_student_detail(text,text,public.education_level,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION public.education_teacher_student_detail(text,text,public.education_level,text) TO service_role;
