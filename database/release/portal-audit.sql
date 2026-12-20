-- Actor identity comes from the authenticated tenant account, never from the request payload.
CREATE FUNCTION education_private.portal_audit_actor(p_org text, p_user text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = '' AS $audit$
DECLARE snapshot jsonb;
BEGIN
 SELECT jsonb_build_object('actorName', u.display_name, 'actorRole', u.role)
 INTO snapshot FROM public.users u
 WHERE u.id=p_user AND u.organization_id=p_org AND u.is_active
   AND u.role IN ('ADMIN','TEACHER') AND nullif(btrim(u.display_name),'') IS NOT NULL;
 IF NOT FOUND THEN
   RAISE EXCEPTION 'Portal audit identity unavailable' USING ERRCODE='42501';
 END IF;
 RETURN snapshot;
END $audit$;
REVOKE ALL ON FUNCTION education_private.portal_audit_actor(text,text)
 FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
