-- 136. Disposable users only. No real password, credential export or persistent session.
BEGIN;
DO $test$
DECLARE
  o text:='auth136-'||gen_random_uuid(); a text:=o||'-admin';
  l public.education_level; kind text; c text; entity text; uid text;
  req jsonb; reply jsonb; v text; original uuid; active_id uuid; replacement uuid;
  first_hash text:='pbkdf2$120000$'||repeat('a',32)||'$'||repeat('b',64);
  chosen_hash text:=replace(first_hash,'a','c');
  reset_hash text:=replace(first_hash,'a','d');
BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Temporary login checks',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role)
    VALUES(a,o,a||'@example.invalid','Admin','ADMIN');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level)
    VALUES(o,a,'MIDDLE_SCHOOL'),(o,a,'HIGH_SCHOOL') ON CONFLICT DO NOTHING;
  FOREACH l IN ARRAY ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[] LOOP
    c:=o||'-'||l;
    INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level)
      VALUES(c,o,'Class',CASE WHEN l='MIDDLE_SCHOOL' THEN 8 ELSE 9 END,'2026-2027',l);
    FOREACH kind IN ARRAY ARRAY['STUDENT','TEACHER'] LOOP
      req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','CREATE_'||kind,
        'name','Temporary '||kind,'email',gen_random_uuid()||'@example.invalid',
        'passwordHash',first_hash,'credentialFingerprint',repeat('c',64));
      IF kind='STUDENT' THEN
        reply:=public.education_admin_school_student_mutate(o,a,l,req||jsonb_build_object(
          'classId',c,'studentNumber',NULL,'phone',NULL,'parentPhone',NULL,'notes',NULL));
        entity:=reply->>'entityId';
        SELECT s.user_id INTO STRICT uid FROM public.students s WHERE s.organization_id=o AND s.id=entity;
      ELSE
        reply:=public.education_admin_school_record_mutate(o,a,l,req);
        entity:=reply->>'entityId'; uid:=entity;
      END IF;
      IF NOT EXISTS(SELECT FROM public.auth_credentials WHERE user_id=uid AND must_change_password)
        OR reply ?| ARRAY['passwordHash','temporaryPassword','initialPassword']
        THEN RAISE EXCEPTION 'Initial credential state % %',l,kind; END IF;
      original:=gen_random_uuid(); active_id:=gen_random_uuid(); replacement:=gen_random_uuid();
      IF public.education_portal_session_issue(uid,first_hash,original,now()+interval '8 hours') IS NOT TRUE
        THEN RAISE EXCEPTION 'Initial session % %',l,kind; END IF;
      IF public.education_portal_session_rotate_password(uid,original,first_hash,chosen_hash,active_id)
          IS DISTINCT FROM 'session' THEN RAISE EXCEPTION 'First rotation % %',l,kind; END IF;
      IF public.education_portal_session_verify(uid,original) IS NOT FALSE
        OR public.education_portal_session_verify(uid,active_id) IS NOT TRUE
        OR NOT EXISTS(SELECT FROM public.auth_credentials WHERE user_id=uid AND NOT must_change_password)
        THEN RAISE EXCEPTION 'First login state % %',l,kind; END IF;
      SELECT e->>'version' INTO STRICT v FROM jsonb_array_elements(
        public.education_admin_lifecycle_directory(o,a,l,kind||'S')->'entries') e WHERE e->>'id'=entity;
      req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','RESET_'||kind||'_PASSWORD',
        'entityId',entity,'expectedVersion',v,'passwordHash',reset_hash,'credentialFingerprint',repeat('e',64));
      reply:=public.education_admin_lifecycle_mutate(o,a,l,req);
      IF reply->>'replayed' IS DISTINCT FROM 'false'
        OR public.education_portal_session_verify(uid,active_id) IS NOT FALSE
        OR NOT EXISTS(SELECT FROM public.auth_credentials WHERE user_id=uid AND must_change_password)
        OR public.education_portal_session_issue(uid,chosen_hash,gen_random_uuid(),now()+interval '8 hours') IS NOT FALSE
        THEN RAISE EXCEPTION 'Reset did not invalidate prior access % %',l,kind; END IF;
      IF public.education_portal_session_issue(uid,reset_hash,replacement,now()+interval '30 days') IS NOT TRUE
        THEN RAISE EXCEPTION 'Reset session % %',l,kind; END IF;
      active_id:=gen_random_uuid();
      IF public.education_portal_session_rotate_password(uid,replacement,reset_hash,chosen_hash,active_id)
          IS DISTINCT FROM 'remembered' THEN RAISE EXCEPTION 'Reset rotation % %',l,kind; END IF;
      reply:=public.education_admin_lifecycle_mutate(o,a,l,req);
      IF reply->>'replayed' IS DISTINCT FROM 'true' OR reply ?| ARRAY['passwordHash','temporaryPassword','initialPassword']
        OR public.education_portal_session_verify(uid,active_id) IS NOT TRUE
        OR NOT EXISTS(SELECT FROM public.auth_credentials WHERE user_id=uid AND NOT must_change_password AND password_hash=chosen_hash)
        THEN RAISE EXCEPTION 'Reset replay % %',l,kind; END IF;
      PERFORM public.education_portal_session_revoke(uid,active_id);
      IF public.education_portal_session_verify(uid,active_id) IS NOT FALSE
        THEN RAISE EXCEPTION 'Logout % %',l,kind; END IF;
    END LOOP;
  END LOOP;
END $test$;
ROLLBACK;
