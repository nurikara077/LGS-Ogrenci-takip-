-- 080. Both legacy and new portal cookies identify a server-side session.
CREATE FUNCTION public.education_portal_session_rotate_password(
  p_user text, p_sid uuid, p_old text, p_new text, p_next uuid
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE remembered boolean;
BEGIN
  IF p_next IS NULL OR p_next = p_sid THEN RETURN NULL; END IF;
  -- Locks the active user and session, checks the credential and revokes peers.
  IF public.education_portal_session_change_password(p_user,p_sid,p_old,p_new) IS NOT TRUE THEN
    RETURN NULL;
  END IF;
  -- Original issued duration (8 hours or 30 days), independent of remaining time.
  SELECT coalesce(expires_at - created_at > interval '1 day', false) INTO STRICT remembered
    FROM public.auth_sessions WHERE user_id=p_user AND session_id=p_sid;
  IF public.education_portal_session_revoke(p_user,p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'Session revocation failed';
  END IF;
  IF public.education_portal_session_issue(p_user,p_new,p_next,
      now() + CASE WHEN remembered THEN interval '720 hours' ELSE interval '8 hours' END) IS NOT TRUE THEN
    RAISE EXCEPTION 'Session creation failed';
  END IF;
  RETURN CASE WHEN remembered THEN 'remembered' ELSE 'session' END;
END $$;
REVOKE ALL ON FUNCTION public.education_portal_session_rotate_password(text,uuid,text,text,uuid)
  FROM PUBLIC, anon, authenticated, lgs_education_runtime;
GRANT EXECUTE ON FUNCTION public.education_portal_session_rotate_password(text,uuid,text,text,uuid) TO service_role;
