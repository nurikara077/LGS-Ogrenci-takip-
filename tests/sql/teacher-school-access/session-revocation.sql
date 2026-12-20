-- Isolated PostgreSQL fixture only. No real sessions or credentials.
DO $test$
DECLARE
  org text := 'session-test-' || gen_random_uuid();
  u text := org || '-student';
  sid uuid := gen_random_uuid();
  sibling uuid := gen_random_uuid();
  expired uuid := gen_random_uuid();
  credential text := 'pbkdf2$120000$' || repeat('a',32) || '$' || repeat('b',64);
  new_credential text := 'pbkdf2$120000$' || repeat('c',32) || '$' || repeat('d',64);
  level_id public.education_level := 'MIDDLE_SCHOOL';
  i integer;
BEGIN
  BEGIN
    INSERT INTO public.organizations(id,name,code) VALUES (org,'Synthetic school',org);
    INSERT INTO public.users(id,organization_id,email,display_name,role,is_active)
      VALUES (u,org,u||'@example.invalid','Synthetic student','STUDENT',true);
    INSERT INTO public.auth_credentials(user_id,password_hash,must_change_password)
      VALUES (u,credential,false);
    INSERT INTO public.user_education_level_access(organization_id,user_id,education_level)
      VALUES (org,u,level_id) ON CONFLICT DO NOTHING;
    INSERT INTO public.students(id,organization_id,user_id,education_level,is_active)
      VALUES (org||'-profile',org,u,level_id,true);
    INSERT INTO public.auth_sessions(session_id,user_id,created_at,expires_at)
      VALUES (expired,u,now()-interval '8 hours',now());
    SET LOCAL ROLE service_role;
    IF public.education_portal_session_issue(u,credential,gen_random_uuid(),now()) IS NOT FALSE
      OR public.education_portal_session_issue(u,credential,gen_random_uuid(),now()+interval '31 days') IS NOT FALSE
      THEN RAISE EXCEPTION 'Invalid lifetime accepted'; END IF;
    IF public.education_portal_session_issue(u,credential,sid,now()+interval '8 hours') IS NOT TRUE
      OR public.education_portal_session_issue(u,credential,sibling,now()+interval '30 days') IS NOT TRUE
      THEN RAISE EXCEPTION 'Failed to issue ordinary or remembered session'; END IF;
    IF public.education_portal_session_verify(u,sid) IS NOT TRUE
      OR public.education_portal_session_verify(org,sid) IS NOT FALSE
      OR public.education_portal_session_verify(u,gen_random_uuid()) IS NOT FALSE
      THEN RAISE EXCEPTION 'Incorrect session binding'; END IF;
    IF public.education_portal_session_revoke(u,sid) IS NOT TRUE THEN RAISE EXCEPTION 'Logout failed'; END IF;
    FOR i IN 1..2 LOOP
      IF public.education_portal_session_verify(u,sid) IS NOT FALSE
        OR public.education_portal_session_verify(u,expired) IS NOT FALSE
        OR public.education_portal_session_verify(u,sibling) IS NOT TRUE
        THEN RAISE EXCEPTION 'Revocation or expiration mismatch'; END IF;
    END LOOP;
    IF public.education_portal_session_change_password(u,sid,credential,new_credential) IS NOT FALSE
      OR public.education_portal_session_change_password(u,expired,credential,new_credential) IS NOT FALSE
      THEN RAISE EXCEPTION 'Invalid session changed credentials'; END IF;
    IF public.education_student_portal_snapshot(org,u,level_id)->>'studentId' IS DISTINCT FROM org||'-profile'
      THEN RAISE EXCEPTION 'Authorized student missing'; END IF;
    RESET ROLE;
    UPDATE public.user_education_level_access SET revoked_at=now()
      WHERE organization_id=org AND user_id=u AND education_level=level_id;
    SET LOCAL ROLE service_role;
    IF public.education_portal_session_verify(u,sibling) IS NOT TRUE THEN
      RAISE EXCEPTION 'Expected an active session for the scope check';
    END IF;
    FOR i IN 1..2 LOOP
      BEGIN
        PERFORM public.education_student_portal_snapshot(org,u,level_id);
        RAISE EXCEPTION 'Revoked school access retained';
      EXCEPTION WHEN insufficient_privilege THEN NULL;
      END;
    END LOOP;
    RESET ROLE;
    UPDATE public.users SET is_active=false WHERE id=u;
    SET LOCAL ROLE service_role;
    IF public.education_portal_session_verify(u,sibling) IS NOT FALSE
      OR public.education_portal_session_issue(u,credential,gen_random_uuid(),now()+interval '8 hours') IS NOT FALSE
      THEN RAISE EXCEPTION 'Inactive user accepted'; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Rollback synthetic sessions';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END
$test$;
