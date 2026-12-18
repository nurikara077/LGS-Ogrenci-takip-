DO $test$
DECLARE o text:='edu-admin-resource-'||gen_random_uuid()::text; a text:=o||'-admin'; b text:=o||'-limited'; h public.education_level:='HIGH_SCHOOL'; m public.education_level:='MIDDLE_SCHOOL';
 ms text:=o||'-subject-m'; hs text:=o||'-subject-h'; cm text:=o||'-class-m'; ch text:=o||'-class-h'; c10 text:=o||'-class-10'; t text:=o||'-teacher'; tp text:=o||'-teacher-profile'; u text:=o||'-student'; pupil text:=o||'-pupil';
 book text; middle_book text; unit text; topic text; test_id text; assignment text; j jsonb; req jsonb; base jsonb; version text; v jsonb;
BEGIN
 IF has_function_privilege('anon','public.education_admin_school_resource_mutate(text,text,public.education_level,jsonb)','execute')
 OR has_function_privilege('authenticated','public.education_admin_school_resource_detail(text,text,public.education_level,text)','execute')
 OR NOT has_function_privilege('service_role','public.education_admin_school_resource_mutate(text,text,public.education_level,jsonb)','execute') THEN RAISE EXCEPTION 'Unsafe grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic resource admin',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Admin','ADMIN'),(b,o,b||'@example.invalid','Limited','ADMIN'),(t,o,t||'@example.invalid','Teacher','TEACHER'),(u,o,u||'@example.invalid','Pupil','STUDENT');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,a,m),(o,a,h),(o,b,m),(o,u,h) ON CONFLICT DO NOTHING;
  INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES(ms,o,m,'Math','MAT'),(hs,o,h,'Math','MAT');
  INSERT INTO public.classes(id,organization_id,education_level,name,grade_level,academic_year) VALUES(cm,o,m,'8-A',8,'2026-2027'),(ch,o,h,'9-A',9,'2026-2027'),(c10,o,h,'10-A',10,'2026-2027');
  INSERT INTO public.teachers(id,organization_id,education_level,user_id,branch_subject_id) VALUES(tp,o,h,t,hs);
  INSERT INTO public.students(id,organization_id,education_level,user_id,class_id) VALUES(pupil,o,h,u,NULL);
  req:=jsonb_build_object('requestId',gen_random_uuid(),'operation','CREATE_RESOURCE','name','Synthetic Math','publisher','Fixture Press','gradeLevel',9,'subjectId',hs,'totalPages',100,'startPage',5,'endPage',100);
  BEGIN PERFORM public.education_admin_school_resource_mutate(o,b,h,req);RAISE EXCEPTION 'Limited admin can write high'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('subjectId',ms));RAISE EXCEPTION 'Cross-school subject'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  j:=public.education_admin_school_resource_mutate(o,a,h,req);book:=j->>'entityId';
  j:=public.education_admin_school_resource_mutate(o,a,h,req);IF j->>'replayed'<>'true' OR j->>'entityId'<>book THEN RAISE EXCEPTION 'Retry'; END IF;
  BEGIN PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'Duplicate'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  j:=public.education_admin_school_resource_mutate(o,a,m,req||jsonb_build_object('requestId',gen_random_uuid(),'subjectId',ms,'gradeLevel',8));middle_book:=j->>'entityId';
  BEGIN PERFORM public.education_admin_school_resource_detail(o,a,m,book);RAISE EXCEPTION 'Wrong level read'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  j:=public.education_admin_school_resource_detail(o,a,h,book);version:=j->>'version';
  IF j->>'targetCount'<>'3' OR j->>'resourceId'<>book THEN RAISE EXCEPTION 'Wrong resource targets %',j; END IF;
  base:=jsonb_build_object('resourceId',book,'expectedVersion',version);
  j:=public.education_admin_school_resource_mutate(o,a,h,base||jsonb_build_object('requestId',gen_random_uuid(),'operation','CREATE_RESOURCE_UNIT','name','Unit One','code','U1'));unit:=j->>'entityId';
  req:=base||jsonb_build_object('requestId',gen_random_uuid(),'operation','CREATE_RESOURCE_TOPIC','name','Topic One','unitId',unit,'startPage',10,'endPage',20);
  BEGIN PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('startPage',1));RAISE EXCEPTION 'Invalid page'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  j:=public.education_admin_school_resource_mutate(o,a,h,req);topic:=j->>'entityId';
  req:=base||jsonb_build_object('requestId',gen_random_uuid(),'operation','SAVE_RESOURCE_TEST','testId',null,'expectedRevision',null,'topicId',topic,'number',1,'questions',10,'startPage',10,'endPage',12,'state','DRAFT','evidence',null);
  BEGIN PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('state','PUBLISHED'));RAISE EXCEPTION 'Unverified publish'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('endPage',30));RAISE EXCEPTION 'Topic range'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  j:=public.education_admin_school_resource_mutate(o,a,h,req);test_id:=j->>'entityId';
  req:=req||jsonb_build_object('requestId',gen_random_uuid(),'testId',test_id,'expectedRevision',1,'state','PUBLISHED','evidence','Synthetic source p.10');
  PERFORM public.education_admin_school_resource_mutate(o,a,h,req);
  IF NOT EXISTS(SELECT 1 FROM public.resource_tests WHERE id=test_id::uuid AND state='PUBLISHED' AND revision=2 AND education_level=h) THEN RAISE EXCEPTION 'Test publish'; END IF;
  BEGIN PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('requestId',gen_random_uuid(),'expectedRevision',2,'questions',20));RAISE EXCEPTION 'Published test changed'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  req:=base||jsonb_build_object('requestId',gen_random_uuid(),'operation','ASSIGN_RESOURCE','kind','CLASS','targetId',ch);
  BEGIN PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('targetId',cm));RAISE EXCEPTION 'Cross-school assignment'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('targetId',c10));RAISE EXCEPTION 'Wrong grade assignment'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  j:=public.education_admin_school_resource_mutate(o,a,h,req);assignment:=j->>'entityId';
  j:=public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('requestId',gen_random_uuid()));IF j->>'changed'<>'false' THEN RAISE EXCEPTION 'Duplicate grant'; END IF;
  PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('requestId',gen_random_uuid(),'kind','STUDENT','targetId',pupil));
  PERFORM public.education_admin_school_resource_mutate(o,a,h,req||jsonb_build_object('requestId',gen_random_uuid(),'kind','TEACHER','targetId',tp));
  j:=public.education_admin_school_resource_detail(o,a,h,book);
  IF j->>'unitCount'<>'1' OR j->>'topicCount'<>'1' OR j->>'testCount'<>'1' OR j->>'assignmentCount'<>'3' THEN RAISE EXCEPTION 'Resource detail mismatch'; END IF;
  PERFORM public.education_admin_school_resource_mutate(o,a,h,base||jsonb_build_object('requestId',gen_random_uuid(),'operation','REVOKE_RESOURCE','kind','CLASS','targetId',ch,'assignmentId',assignment));
  IF NOT EXISTS(SELECT 1 FROM public.class_resource_assignments WHERE id=assignment AND NOT is_active) THEN RAISE EXCEPTION 'Assignment history lost'; END IF;
  PERFORM public.education_admin_school_resource_mutate(o,a,h,base||jsonb_build_object('requestId',gen_random_uuid(),'operation','UPDATE_RESOURCE_LABEL','name','Correct title','publisher','Fixture Press'));
  IF NOT EXISTS(SELECT 1 FROM public.resources WHERE id=middle_book AND name='Synthetic Math') OR NOT EXISTS(SELECT 1 FROM public.resources WHERE id=book AND name='Correct title' AND grade_level=9 AND start_page=5 AND end_page=100) THEN RAISE EXCEPTION 'Metadata or isolation'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic resource catalogue assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END
$test$;
