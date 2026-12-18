DO $test$
DECLARE o text:='edu-admin-record-'||gen_random_uuid()::text; a text:=o||'-admin'; b text:=o||'-limited'; t text; p text; cl text; mcl text; su text; r text; j jsonb; req jsonb; dreq jsonb;
 h public.education_level:='HIGH_SCHOOL'; m public.education_level:='MIDDLE_SCHOOL';
BEGIN
 IF has_function_privilege('anon','public.education_admin_school_record_mutate(text,text,public.education_level,jsonb)','execute')
 OR has_function_privilege('authenticated','public.education_admin_school_record_mutate(text,text,public.education_level,jsonb)','execute')
 OR NOT has_function_privilege('service_role','public.education_admin_school_record_mutate(text,text,public.education_level,jsonb)','execute') THEN RAISE EXCEPTION 'Unsafe RPC grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic record admin',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Admin','ADMIN'),(b,o,b||'@example.invalid','Limited','ADMIN');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,a,m),(o,a,h),(o,b,m) ON CONFLICT DO NOTHING;
  req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','CREATE_TEACHER','name','Synthetic teacher','email',o||'@example.invalid','passwordHash','pbkdf2$120000$'||repeat('a',32)||'$'||repeat('b',64),'credentialFingerprint',repeat('c',64));
  BEGIN PERFORM public.education_admin_school_record_mutate(o,b,h,req);RAISE EXCEPTION 'Limited admin bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  j:=public.education_admin_school_record_mutate(o,a,h,req);t:=j->>'entityId';
  IF NOT EXISTS(SELECT 1 FROM public.auth_credentials WHERE user_id=t AND must_change_password) OR EXISTS(SELECT 1 FROM public.teachers WHERE user_id=t) OR cardinality(education_private.teacher_assignment_levels(o,t))<>0 THEN RAISE EXCEPTION 'Account creation'; END IF;
  j:=public.education_admin_school_record_mutate(o,a,h,req||jsonb_build_object('passwordHash','pbkdf2$120000$'||repeat('d',32)||'$'||repeat('e',64)));
  IF j->>'entityId'<>t OR j->>'replayed'<>'true' THEN RAISE EXCEPTION 'Retry failed'; END IF;
  BEGIN PERFORM public.education_admin_school_record_mutate(o,a,h,req||jsonb_build_object('credentialFingerprint',repeat('d',64)));RAISE EXCEPTION 'Changed request accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_record_mutate(o,a,m,req||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'Duplicate email accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  IF EXISTS(SELECT 1 FROM public.audit_logs WHERE organization_id=o AND payload::text LIKE '%password%') THEN RAISE EXCEPTION 'Credential in audit'; END IF;
  req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','CREATE_CLASS','name','9-A','gradeLevel',9,'academicYear','2026-2027');
  BEGIN PERFORM public.education_admin_school_record_mutate(o,a,m,req);RAISE EXCEPTION 'Wrong grade accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  j:=public.education_admin_school_record_mutate(o,a,h,req);cl:=j->>'entityId';
  j:=public.education_admin_school_record_mutate(o,a,h,req);IF j->>'replayed'<>'true' THEN RAISE EXCEPTION 'Class replay failed'; END IF;
  BEGIN PERFORM public.education_admin_school_record_mutate(o,a,h,req||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'Duplicate class'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  j:=public.education_admin_school_record_mutate(o,a,m,req||jsonb_build_object('requestId',gen_random_uuid(),'name','8-A','gradeLevel',8));mcl:=j->>'entityId';
  req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','RENAME_CLASS','classId',cl,'expectedName','9-A','expectedGradeLevel',9,'name','9-B');
  BEGIN PERFORM public.education_admin_school_record_mutate(o,a,m,req);RAISE EXCEPTION 'Cross-school class change'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM public.education_admin_school_record_mutate(o,a,h,req);
  IF NOT EXISTS(SELECT 1 FROM public.classes WHERE id=cl AND education_level=h AND grade_level=9 AND academic_year='2026-2027' AND name='9-B') THEN RAISE EXCEPTION 'Wrong class update'; END IF;
  BEGIN PERFORM public.education_admin_school_record_mutate(o,a,h,req||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'Stale name'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  su:=o||'-subject';INSERT INTO public.subjects(id,organization_id,name,code,education_level) VALUES(su,o,'Math','MAT',h);
  j:=public.education_admin_school_mutate(o,a,h,jsonb_build_object('requestId',gen_random_uuid(),'operation','SET_BRANCH','teacherUserId',t,'expectedProfileId',null,'expectedBranchId',null,'branchId',su));p:=j->>'entityId';
  j:=public.education_admin_school_mutate(o,a,h,jsonb_build_object('requestId',gen_random_uuid(),'operation','ASSIGN','teacherUserId',t,'expectedProfileId',p,'expectedBranchId',su,'kind','CLASS','targetId',cl));r:=j->>'entityId';
  IF NOT(h=ANY(education_private.teacher_assignment_levels(o,t))) THEN RAISE EXCEPTION 'Missing assignment'; END IF;
  dreq:=jsonb_build_object('requestId',gen_random_uuid(),'operation','DEACTIVATE_TEACHER','teacherUserId',t,'expectedEmail',o||'@example.invalid');
  BEGIN PERFORM public.education_admin_school_record_mutate(o,b,m,dreq);RAISE EXCEPTION 'Limited admin can close whole account'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  PERFORM public.education_admin_school_record_mutate(o,a,h,dreq);
  IF EXISTS(SELECT 1 FROM public.users WHERE id=t AND is_active) OR EXISTS(SELECT 1 FROM public.teachers WHERE user_id=t AND is_active)
   OR NOT EXISTS(SELECT 1 FROM public.teacher_class_relations WHERE id=r AND NOT is_active) OR NOT EXISTS(SELECT 1 FROM public.auth_credentials WHERE user_id=t) THEN RAISE EXCEPTION 'Account closure or history'; END IF;
  j:=public.education_admin_school_record_mutate(o,a,h,dreq);IF j->>'replayed'<>'true' THEN RAISE EXCEPTION 'Close replay'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic account/class checks passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END
$test$;
