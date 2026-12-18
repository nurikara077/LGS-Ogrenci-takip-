DO $test$
DECLARE o text:='edu-admin-student-'||gen_random_uuid()::text; a text:=o||'-admin'; b text:=o||'-limited'; m public.education_level:='MIDDLE_SCHOOL'; h public.education_level:='HIGH_SCHOOL';
 c8 text:=o||'-8'; c9 text:=o||'-9'; c10 text:=o||'-10'; s text; u text; st8 text; stPrivate text; req jsonb; upd jsonb; j jsonb; entry jsonb; version text; tr text; sub text; rel text;
BEGIN
 IF has_function_privilege('anon','public.education_admin_school_student_mutate(text,text,public.education_level,jsonb)','execute')
 OR has_function_privilege('authenticated','public.education_admin_school_student_directory(text,text,public.education_level)','execute')
 OR NOT has_function_privilege('service_role','public.education_admin_school_student_mutate(text,text,public.education_level,jsonb)','execute') THEN RAISE EXCEPTION 'Unsafe grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic student admin',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Admin','ADMIN'),(b,o,b||'@example.invalid','Limited','ADMIN');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,a,m),(o,a,h),(o,b,m) ON CONFLICT DO NOTHING;
  INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level) VALUES(c8,o,'8-A',8,'2026-2027',m),(c9,o,'9-A',9,'2026-2027',h),(c10,o,'10-A',10,'2026-2027',h);
  req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','CREATE_STUDENT','name','Synthetic pupil','email',o||'@example.invalid','passwordHash','pbkdf2$120000$'||repeat('a',32)||'$'||repeat('b',64),'credentialFingerprint',repeat('c',64),'classId',c9,'studentNumber','101','phone',null,'parentPhone',null,'notes',null);
  BEGIN PERFORM public.education_admin_school_student_mutate(o,b,h,req);RAISE EXCEPTION 'Limited admin can write'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_student_mutate(o,a,m,req);RAISE EXCEPTION 'Wrong school class'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  j:=public.education_admin_school_student_mutate(o,a,h,req);s:=j->>'entityId';SELECT user_id INTO u FROM public.students WHERE id=s;
  IF NOT EXISTS(SELECT 1 FROM public.students WHERE id=s AND class_id=c9 AND education_level=h) OR NOT EXISTS(SELECT 1 FROM public.auth_credentials WHERE user_id=u AND must_change_password)
   OR (SELECT array_agg(education_level) FROM public.user_education_level_access WHERE organization_id=o AND user_id=u AND revoked_at IS NULL) IS DISTINCT FROM ARRAY[h]
   OR NOT EXISTS(SELECT 1 FROM public.student_class_memberships WHERE organization_id=o AND student_id=s AND class_id=c9 AND education_level=h AND left_at IS NULL AND verification_status='VERIFIED') THEN RAISE EXCEPTION 'Student/credential/grant/membership missing'; END IF;
  j:=public.education_admin_school_student_mutate(o,a,h,req||jsonb_build_object('passwordHash','pbkdf2$120000$'||repeat('d',32)||'$'||repeat('e',64)));IF j->>'replayed'<>'true' OR j->>'entityId'<>s THEN RAISE EXCEPTION 'Replay'; END IF;
  BEGIN PERFORM public.education_admin_school_student_mutate(o,a,h,req||jsonb_build_object('requestId',gen_random_uuid(),'email',o||'-duplicate@example.invalid'));RAISE EXCEPTION 'Duplicate student number'; EXCEPTION WHEN unique_violation THEN NULL; END;
  IF EXISTS(SELECT 1 FROM public.users WHERE email=o||'-duplicate@example.invalid') THEN RAISE EXCEPTION 'Failed account creation left user'; END IF;
  j:=public.education_admin_school_student_mutate(o,a,m,req||jsonb_build_object('requestId',gen_random_uuid(),'email',o||'-middle@example.invalid','classId',c8));st8:=j->>'entityId';
  j:=public.education_admin_school_student_mutate(o,a,h,req||jsonb_build_object('requestId',gen_random_uuid(),'email',o||'-private@example.invalid','classId',null,'studentNumber',null));stPrivate:=j->>'entityId';
  IF NOT EXISTS(SELECT 1 FROM public.students WHERE id=stPrivate AND education_level=h AND class_id IS NULL) THEN RAISE EXCEPTION 'Classless school'; END IF;
  j:=public.education_admin_school_student_directory(o,a,h);
  IF j->>'classCount'<>'2' OR j->>'studentCount'<>'2' OR EXISTS(SELECT 1 FROM jsonb_array_elements(j->'students') x WHERE x->>'id'=st8) THEN RAISE EXCEPTION 'Directory isolation'; END IF;
  SELECT x INTO entry FROM jsonb_array_elements(j->'students') x WHERE x->>'id'=s;version:=entry->'edit'->>'version';
  IF entry->'edit'->>'singleSchool'<>'true' OR version IS NULL THEN RAISE EXCEPTION 'Version missing'; END IF;
  upd:=jsonb_build_object('requestId',gen_random_uuid(),'operation','UPDATE_STUDENT','studentId',s,'expectedVersion',version,'name','Corrected pupil','classId',c10,'studentNumber','102','phone','5550000000','parentPhone',null,'notes','Synthetic note');
  BEGIN PERFORM public.education_admin_school_student_mutate(o,a,m,upd||jsonb_build_object('classId',c8));RAISE EXCEPTION 'Cross-school edit'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM public.education_admin_school_student_mutate(o,a,h,upd);
  IF NOT EXISTS(SELECT 1 FROM public.students WHERE id=s AND class_id=c10 AND student_number='102') OR NOT EXISTS(SELECT 1 FROM public.student_class_memberships WHERE student_id=s AND class_id=c9 AND left_at IS NOT NULL)
   OR NOT EXISTS(SELECT 1 FROM public.student_class_memberships WHERE student_id=s AND class_id=c10 AND left_at IS NULL) THEN RAISE EXCEPTION 'Move history lost'; END IF;
  BEGIN PERFORM public.education_admin_school_student_mutate(o,a,h,upd||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'Stale update'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  SELECT x INTO entry FROM jsonb_array_elements(public.education_admin_school_student_directory(o,a,h)->'students') x WHERE x->>'id'=s;version:=entry->'edit'->>'version';
  -- Shared accounts are not globally renamed or closed by a school-scoped action.
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level,granted_by) VALUES(o,u,m,a) ON CONFLICT(organization_id,user_id,education_level) DO UPDATE SET revoked_at=NULL;
  BEGIN PERFORM public.education_admin_school_student_mutate(o,a,h,jsonb_build_object('requestId',gen_random_uuid(),'operation','DEACTIVATE_STUDENT','studentId',s,'expectedVersion',version));RAISE EXCEPTION 'Shared closure'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=u AND education_level=m;
  PERFORM public.education_admin_school_student_mutate(o,a,h,jsonb_build_object('requestId',gen_random_uuid(),'operation','DEACTIVATE_STUDENT','studentId',s,'expectedVersion',version));
  IF EXISTS(SELECT 1 FROM public.users WHERE id=u AND is_active) OR EXISTS(SELECT 1 FROM public.students WHERE id=s AND is_active)
   OR NOT EXISTS(SELECT 1 FROM public.students WHERE id=s AND class_id=c10) OR EXISTS(SELECT 1 FROM public.student_class_memberships WHERE student_id=s AND left_at IS NULL)
   OR EXISTS(SELECT 1 FROM public.user_education_level_access WHERE user_id=u AND revoked_at IS NULL) THEN RAISE EXCEPTION 'Inactive account/history'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic student admin assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END
$test$;
