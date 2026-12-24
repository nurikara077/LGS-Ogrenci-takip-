-- Synthetic accounts only. Run as database owner in an isolated test database.
BEGIN;
DO $test$
DECLARE
  o text := 'rotation-' || gen_random_uuid();
  a text := o || '-admin'; t text := o || '-teacher'; u text := o || '-student';
  oldpw text := 'pbkdf2$120000$'||repeat('a',32)||'$'||repeat('a',64);
  newpw text := replace(oldpw,'a','b');
  finalpw text := replace(oldpw,'a','c');
  sid uuid; sid2 uuid; sid3 uuid; tid uuid;
  actor text; hours integer;
BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic rotation',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role,is_active)
    VALUES(a,o,a||'@example.invalid','Admin','ADMIN',true),
          (t,o,t||'@example.invalid','Teacher','TEACHER',true),
          (u,o,u||'@example.invalid','Student','STUDENT',true);
  FOREACH actor IN ARRAY ARRAY[a,t,u] LOOP
    FOREACH hours IN ARRAY ARRAY[8,720] LOOP
      BEGIN
        sid:=gen_random_uuid(); sid2:=gen_random_uuid(); sid3:=gen_random_uuid(); tid:=gen_random_uuid();
        INSERT INTO public.auth_credentials(user_id,password_hash,must_change_password)
          VALUES(a,oldpw,hours=720),(t,oldpw,hours=720),(u,oldpw,hours=720);
        SET LOCAL ROLE service_role;
        IF NOT public.education_portal_session_issue(actor,oldpw,sid,now()+make_interval(hours=>hours)) OR NOT public.education_portal_session_issue(actor,oldpw,sid3,now()+interval '8 hours') THEN RAISE EXCEPTION 'issue'; END IF;
        IF public.education_portal_session_rotate_password(actor,sid,finalpw,newpw,sid2) IS NOT NULL THEN RAISE EXCEPTION 'wrong hash'; END IF;
        BEGIN
          PERFORM public.education_portal_session_rotate_password(actor,sid,oldpw,newpw,sid3);
          RAISE EXCEPTION 'collision accepted';
        EXCEPTION WHEN unique_violation THEN NULL;
        END;
        IF NOT public.education_portal_session_verify(actor,sid3) THEN RAISE EXCEPTION 'rollback'; END IF;
        IF public.education_portal_session_rotate_password(actor,sid,oldpw,newpw,sid2) IS DISTINCT FROM (CASE WHEN hours=720 THEN 'remembered' ELSE 'session' END) THEN RAISE EXCEPTION 'rotation'; END IF;
        IF public.education_portal_session_verify(actor,sid) OR public.education_portal_session_verify(actor,sid3)
          OR NOT public.education_portal_session_verify(actor,sid2)
          OR public.education_portal_session_rotate_password(actor,sid,newpw,finalpw,tid) IS NOT NULL
          OR public.education_portal_session_issue(actor,oldpw,tid,now()+interval '8 hours') THEN RAISE EXCEPTION 'access'; END IF;
        RESET ROLE;
        IF NOT EXISTS(SELECT FROM public.auth_sessions WHERE session_id=sid2 AND expires_at=now()+make_interval(hours=>hours))
           OR NOT EXISTS(SELECT FROM public.auth_credentials WHERE user_id=actor AND password_hash=newpw AND NOT must_change_password)
           OR EXISTS(SELECT FROM public.auth_credentials WHERE user_id IN (a,u,t) AND user_id<>actor AND password_hash<>oldpw)
           THEN RAISE EXCEPTION 'state'; END IF;
        RAISE SQLSTATE 'ZX080';
      EXCEPTION WHEN SQLSTATE 'ZX080' THEN NULL;
      END;
    END LOOP;
  END LOOP;
END $test$;
ROLLBACK;
