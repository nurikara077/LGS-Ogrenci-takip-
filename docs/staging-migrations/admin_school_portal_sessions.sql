-- Staging session binding: a cookie carries a signed random session UUID.
-- No credential hash or session token is returned to the browser.
CREATE OR REPLACE FUNCTION education_private.portal_session_issue(p_user text,p_hash text,p_sid uuid,p_expires timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF p_sid IS NULL OR p_expires IS NULL OR p_expires<=now() OR p_expires>now()+interval '30 days 1 minute' THEN RETURN false; END IF;
 PERFORM 1 FROM public.users u WHERE u.id=p_user AND u.is_active FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.auth_credentials c WHERE c.user_id=p_user AND c.password_hash=p_hash FOR SHARE;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.auth_sessions(session_id,user_id,expires_at) VALUES(p_sid,p_user,p_expires);
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION education_private.portal_session_verify(p_user text,p_sid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT EXISTS(SELECT 1 FROM public.auth_sessions s JOIN public.users u ON u.id=s.user_id AND u.is_active WHERE s.user_id=p_user AND s.session_id=p_sid AND s.revoked_at IS NULL AND s.expires_at>now())
$$;
CREATE OR REPLACE FUNCTION education_private.portal_session_revoke(p_user text,p_sid uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 UPDATE public.auth_sessions SET revoked_at=now() WHERE user_id=p_user AND session_id=p_sid AND revoked_at IS NULL;
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION education_private.portal_session_change_password(p_user text,p_sid uuid,p_old text,p_new text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF p_new IS NULL OR p_new!~'^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$' THEN RETURN false; END IF;
 PERFORM 1 FROM public.users u WHERE u.id=p_user AND u.is_active FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 PERFORM 1 FROM public.auth_sessions s WHERE s.user_id=p_user AND s.session_id=p_sid AND s.revoked_at IS NULL AND s.expires_at>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.auth_credentials SET password_hash=p_new,must_change_password=false WHERE user_id=p_user AND password_hash=p_old;
 IF NOT FOUND THEN RETURN false; END IF;
 UPDATE public.auth_sessions SET revoked_at=now() WHERE user_id=p_user AND session_id<>p_sid AND revoked_at IS NULL;
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.education_portal_session_issue(p_user text,p_hash text,p_sid uuid,p_expires timestamptz)
RETURNS boolean LANGUAGE sql SET search_path TO '' AS $$ SELECT education_private.portal_session_issue(p_user,p_hash,p_sid,p_expires) $$;
CREATE OR REPLACE FUNCTION public.education_portal_session_verify(p_user text,p_sid uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$ SELECT education_private.portal_session_verify(p_user,p_sid) $$;
CREATE OR REPLACE FUNCTION public.education_portal_session_revoke(p_user text,p_sid uuid)
RETURNS boolean LANGUAGE sql SET search_path TO '' AS $$ SELECT education_private.portal_session_revoke(p_user,p_sid) $$;
CREATE OR REPLACE FUNCTION public.education_portal_session_change_password(p_user text,p_sid uuid,p_old text,p_new text)
RETURNS boolean LANGUAGE sql SET search_path TO '' AS $$ SELECT education_private.portal_session_change_password(p_user,p_sid,p_old,p_new) $$;
REVOKE ALL ON FUNCTION education_private.portal_session_issue(text,text,uuid,timestamptz),education_private.portal_session_verify(text,uuid),education_private.portal_session_revoke(text,uuid),education_private.portal_session_change_password(text,uuid,text,text),public.education_portal_session_issue(text,text,uuid,timestamptz),public.education_portal_session_verify(text,uuid),public.education_portal_session_revoke(text,uuid),public.education_portal_session_change_password(text,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.portal_session_issue(text,text,uuid,timestamptz),education_private.portal_session_verify(text,uuid),education_private.portal_session_revoke(text,uuid),education_private.portal_session_change_password(text,uuid,text,text),public.education_portal_session_issue(text,text,uuid,timestamptz),public.education_portal_session_verify(text,uuid),public.education_portal_session_revoke(text,uuid),public.education_portal_session_change_password(text,uuid,text,text) TO service_role;
