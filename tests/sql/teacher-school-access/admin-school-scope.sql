DO $test$
DECLARE o text:='edu-admin-school-'||gen_random_uuid()::text; a text:=o||'-admin'; b text:=o||'-limited'; t text:=o||'-teacher';
 l public.education_level;k text;c text;s text;u text;pupil text;profile text; j jsonb; req jsonb; mreq jsonb; middle_profile text; high_profile text;
 middle_relation text; high_relation text; direct_relation text; middle_subject text; high_subject text; high_pupil text; high_class text; branch2 text;
BEGIN
 IF has_function_privilege('anon','public.education_admin_school_mutate(text,text,public.education_level,jsonb)','execute')
  OR has_function_privilege('authenticated','public.education_admin_school_directory(text,text,public.education_level,text)','execute')
  OR NOT has_function_privilege('service_role','public.education_admin_school_mutate(text,text,public.education_level,jsonb)','execute') THEN RAISE EXCEPTION 'Unsafe grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic admin school',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES
   (a,o,a||'@example.invalid','Admin','ADMIN'),(b,o,b||'@example.invalid','Limited Admin','ADMIN'),(t,o,t||'@example.invalid','Teacher','TEACHER');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,a,'MIDDLE_SCHOOL'),(o,a,'HIGH_SCHOOL'),(o,b,'MIDDLE_SCHOOL') ON CONFLICT DO NOTHING;
  j:=public.education_admin_school_access(o,a);IF jsonb_array_length(j->'allowedLevels')<>2 THEN RAISE EXCEPTION 'Admin levels %',j; END IF;
  BEGIN PERFORM public.education_admin_school_access(o,t);RAISE EXCEPTION 'Teacher can manage'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_directory(o,b,'HIGH_SCHOOL','TEACHERS');RAISE EXCEPTION 'Limited admin can view high school'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  FOREACH l IN ARRAY ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[] LOOP
   k:=CASE WHEN l='MIDDLE_SCHOOL' THEN 'm' ELSE 'h' END;c:=o||'-class'||k;s:=o||'-subject'||k;u:=o||'-user'||k;pupil:=o||'-pupil'||k;
   INSERT INTO public.subjects(id,organization_id,name,code,education_level) VALUES(s,o,'Math '||k,k,l);
   INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level) VALUES(c,o,'Class '||k,CASE WHEN k='m' THEN 8 ELSE 9 END,'2026-2027',l);
   INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(u,o,u||'@example.invalid','Pupil '||k,'STUDENT');
   INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,u,l) ON CONFLICT DO NOTHING;
   INSERT INTO public.students(id,organization_id,user_id,class_id,education_level) VALUES(pupil,o,u,CASE WHEN k='m' THEN c ELSE NULL END,l);
   INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page)
    VALUES(o||'-book'||k,o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,s,'Book '||k,20,1,20);
   j:=public.education_admin_school_directory(o,a,l,'TEACHERS');
   IF j->>'teacherCount'<>'1' OR j->'teachers'->0->>'id'<>t OR j->'teachers'->0->>'profileId' IS NOT NULL
    OR j->>'classCount'<>'1' OR j->>'studentCount'<>'1' OR j->>'subjectCount'<>'1' THEN RAISE EXCEPTION 'First directory %',j; END IF;
   j:=public.education_admin_school_directory(o,a,l,'RESOURCES');
   IF j->>'resourceCount'<>'1' OR j->'resources'->0->>'id'<>o||'-book'||k OR j->>'studentCount'<>'0' THEN RAISE EXCEPTION 'Resource isolation %',j; END IF;
   j:=public.education_admin_school_directory(o,a,l,'STUDENTS');IF j->>'studentCount'<>'1' OR j->'students'->0->>'id'<>pupil THEN RAISE EXCEPTION 'Student isolation %',j; END IF;
   req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','SET_BRANCH','teacherUserId',t,'expectedProfileId',NULL,'expectedBranchId',NULL,'branchId',s);
   j:=public.education_admin_school_mutate(o,a,l,req);profile:=j->>'entityId';
   IF j->>'changed'<>'true' THEN RAISE EXCEPTION 'Branch creation %',j; END IF;
   j:=public.education_admin_school_mutate(o,a,l,req);IF j->>'replayed'<>'true' OR j->>'entityId'<>profile THEN RAISE EXCEPTION 'Branch replay'; END IF;
   IF l=ANY(education_private.teacher_assignment_levels(o,t)) THEN RAISE EXCEPTION 'Branch alone granted access'; END IF;
   req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','ASSIGN','teacherUserId',t,'expectedProfileId',profile,'expectedBranchId',s,'kind','CLASS','targetId',c);
   j:=public.education_admin_school_mutate(o,a,l,req);IF NOT(l=ANY(education_private.teacher_assignment_levels(o,t))) THEN RAISE EXCEPTION 'Class did not grant access'; END IF;
   IF k='m' THEN middle_profile:=profile;middle_relation:=j->>'entityId';middle_subject:=s;
   ELSE high_profile:=profile;high_relation:=j->>'entityId';high_subject:=s;high_pupil:=pupil;high_class:=c; END IF;
   j:=public.education_admin_school_mutate(o,a,l,req||jsonb_build_object('requestId',gen_random_uuid()));IF j->>'changed'<>'false' THEN RAISE EXCEPTION 'Duplicate assignment'; END IF;
   j:=public.education_admin_school_directory(o,a,l,'TEACHERS');
   IF j->>'teacherCount'<>'1' OR j->'teachers'->0->>'profileId'<>profile OR j->'teachers'->0->>'assignmentCount'<>'1' THEN RAISE EXCEPTION 'Account directory %',j; END IF;
  END LOOP;
  IF (SELECT count(*) FROM public.users WHERE organization_id=o AND role='TEACHER')<>1 OR (SELECT count(*) FROM public.teachers WHERE organization_id=o AND user_id=t AND is_active)<>2 THEN RAISE EXCEPTION 'Account duplicated'; END IF;
  j:=public.education_teacher_school_access(o,t);IF j->>'defaultLevel'<>'MIDDLE_SCHOOL' OR jsonb_array_length(j->'allowedLevels')<>2 THEN RAISE EXCEPTION 'Dual routing %',j; END IF;
  req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','ASSIGN','teacherUserId',t,'expectedProfileId',high_profile,'expectedBranchId',high_subject,'kind','PRIVATE_STUDENT','targetId',high_pupil);
  BEGIN PERFORM public.education_admin_school_mutate(o,b,'HIGH_SCHOOL',req);RAISE EXCEPTION 'Limited admin can write'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_mutate(o,t,'HIGH_SCHOOL',req);RAISE EXCEPTION 'Teacher can assign'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_mutate(o,a,'HIGH_SCHOOL',req||jsonb_build_object('targetId',o||'-pupilm'));RAISE EXCEPTION 'Cross-level pupil'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_mutate(o,a,'HIGH_SCHOOL',req||jsonb_build_object('expectedBranchId',middle_subject));RAISE EXCEPTION 'Stale branch'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  j:=public.education_admin_school_mutate(o,a,'HIGH_SCHOOL',req);direct_relation:=j->>'entityId';
  req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','REVOKE','teacherUserId',t,'expectedProfileId',high_profile,'expectedBranchId',high_subject,'kind','CLASS','relationId',high_relation,'targetId',high_class);
  PERFORM public.education_admin_school_mutate(o,a,'HIGH_SCHOOL',req);
  IF NOT('HIGH_SCHOOL'=ANY(education_private.teacher_assignment_levels(o,t))) THEN RAISE EXCEPTION 'Private student did not retain high school'; END IF;
  mreq:=jsonb_build_object('requestId',gen_random_uuid(),'operation','REVOKE','teacherUserId',t,'expectedProfileId',middle_profile,'expectedBranchId',middle_subject,'kind','CLASS','relationId',middle_relation,'targetId',o||'-classm');
  PERFORM public.education_admin_school_mutate(o,a,'MIDDLE_SCHOOL',mreq);
  j:=public.education_teacher_school_access(o,t);IF j->>'defaultLevel'<>'HIGH_SCHOOL' OR jsonb_array_length(j->'allowedLevels')<>1 THEN RAISE EXCEPTION 'High-only routing %',j; END IF;
  PERFORM public.education_admin_school_mutate(o,a,'HIGH_SCHOOL',req||jsonb_build_object('requestId',gen_random_uuid(),'kind','PRIVATE_STUDENT','relationId',direct_relation,'targetId',high_pupil));
  j:=public.education_teacher_school_access(o,t);IF jsonb_array_length(j->'allowedLevels')<>0 THEN RAISE EXCEPTION 'Revocation retained access %',j; END IF;
  req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','CREATE_SUBJECT','name','Physics','code','PHY');
  j:=public.education_admin_school_mutate(o,a,'HIGH_SCHOOL',req);branch2:=j->>'entityId';
  BEGIN PERFORM public.education_admin_school_mutate(o,a,'HIGH_SCHOOL',req||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'Duplicate subject'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_mutate(o,a,'HIGH_SCHOOL',jsonb_build_object('requestId',gen_random_uuid(),'operation','SET_BRANCH','teacherUserId',t,'expectedProfileId',high_profile,'expectedBranchId',high_subject,'branchId',branch2));RAISE EXCEPTION 'Historical branch rewritten'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  IF (SELECT count(*) FROM public.teacher_class_relations WHERE organization_id=o AND NOT is_active)<>2 OR (SELECT count(*) FROM public.teacher_student_relations WHERE organization_id=o AND NOT is_active)<>1 THEN RAISE EXCEPTION 'Assignment history lost'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic admin school assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END
$test$;
