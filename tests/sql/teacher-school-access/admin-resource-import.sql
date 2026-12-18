DO $test$
DECLARE o text:='edu-admin-import-'||gen_random_uuid(); a text:=o||'-admin'; b text:=o||'-limited'; m public.education_level:='MIDDLE_SCHOOL'; h public.education_level:='HIGH_SCHOOL';
 ms text:=o||'-math-m'; hs text:=o||'-math-h'; first jsonb; second jsonb; p jsonb; j jsonb; book text; middle_book text; version text; topic text; base jsonb; fixture_count integer;
BEGIN
 IF has_function_privilege('anon','public.education_admin_school_resource_import(text,text,public.education_level,jsonb)','execute')
 OR has_function_privilege('authenticated','public.education_admin_school_resource_import(text,text,public.education_level,jsonb)','execute')
 OR NOT has_function_privilege('service_role','public.education_admin_school_resource_import(text,text,public.education_level,jsonb)','execute') THEN RAISE EXCEPTION 'Unsafe privileges'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic import',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Admin','ADMIN'),(b,o,b||'@example.invalid','Limited','ADMIN');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,a,m),(o,a,h),(o,b,m) ON CONFLICT DO NOTHING;
  INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES(ms,o,m,'Math','MAT'),(hs,o,h,'Math','MAT');
  first:=jsonb_build_object('requestId',gen_random_uuid(),'operation','CREATE_RESOURCE','name','Book A','publisher','Fixture','gradeLevel',9,'subjectId',hs,'totalPages',100,'startPage',1,'endPage',100);
  second:=first||jsonb_build_object('name','Book B','requestId',gen_random_uuid());
  p:=jsonb_build_object('requestId',gen_random_uuid(),'operation','IMPORT_RESOURCE_ROWS','rows',jsonb_build_array(first,second));
  BEGIN PERFORM public.education_admin_school_resource_import(o,b,h,p);RAISE EXCEPTION 'No grant';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
  BEGIN PERFORM public.education_admin_school_resource_import(o,a,h,p||jsonb_build_object('rows',jsonb_build_array(first,second||jsonb_build_object('subjectId',ms))));RAISE EXCEPTION 'Cross-school subject';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
  IF EXISTS(SELECT 1 FROM public.resources WHERE organization_id=o) OR EXISTS(SELECT 1 FROM education_private.admin_school_write_receipts WHERE organization_id=o) THEN RAISE EXCEPTION 'Partial import';END IF;
  j:=public.education_admin_school_resource_import(o,a,h,p);
  IF j->>'changed'<>'true' OR j->>'replayed'<>'false' OR (SELECT count(*) FROM public.resources WHERE organization_id=o AND education_level=h)<>2 THEN RAISE EXCEPTION 'Book import failed';END IF;
  j:=public.education_admin_school_resource_import(o,a,h,p);IF j->>'replayed'<>'true' THEN RAISE EXCEPTION 'Replay failed';END IF;
  BEGIN PERFORM public.education_admin_school_resource_import(o,a,h,p||jsonb_build_object('rows',jsonb_build_array(second,first)));RAISE EXCEPTION 'Changed batch replay';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
  BEGIN PERFORM public.education_admin_school_resource_import(o,a,h,p||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'Child replay';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
  first:=first||jsonb_build_object('requestId',gen_random_uuid(),'subjectId',ms,'gradeLevel',8);
  j:=public.education_admin_school_resource_import(o,a,m,jsonb_build_object('operation','IMPORT_RESOURCE_ROWS','requestId',gen_random_uuid(),'rows',jsonb_build_array(first)));
  SELECT id INTO middle_book FROM public.resources WHERE organization_id=o AND education_level=m;
  SELECT id INTO book FROM public.resources WHERE organization_id=o AND education_level=h AND name='Book A';
  j:=public.education_admin_school_resource_detail(o,a,h,book);version:=j->>'version';
  base:=jsonb_build_object('resourceId',book,'expectedVersion',version);
  first:=base||jsonb_build_object('operation','CREATE_RESOURCE_TOPIC','requestId',gen_random_uuid(),'name','Topic A','unitId',null,'startPage',1,'endPage',30);
  second:=first||jsonb_build_object('requestId',gen_random_uuid(),'name','Topic B','startPage',31,'endPage',50);
  PERFORM public.education_admin_school_resource_import(o,a,h,jsonb_build_object('operation','IMPORT_RESOURCE_ROWS','requestId',gen_random_uuid(),'rows',jsonb_build_array(first,second)));
  SELECT id INTO topic FROM public.resource_topics WHERE organization_id=o AND resource_id=book AND name='Topic A';
  first:=base||jsonb_build_object('operation','SAVE_RESOURCE_TEST','requestId',gen_random_uuid(),'testId',null,'expectedRevision',null,'topicId',topic,'number',1,'questions',20,'startPage',1,'endPage',3,'state','PUBLISHED','evidence','Synthetic fixture p.1');
  second:=first||jsonb_build_object('requestId',gen_random_uuid(),'number',2,'startPage',4,'endPage',6);
  p:=jsonb_build_object('operation','IMPORT_RESOURCE_ROWS','requestId',gen_random_uuid(),'rows',jsonb_build_array(first,second));
  BEGIN PERFORM public.education_admin_school_resource_import(o,a,h,p||jsonb_build_object('rows',jsonb_build_array(first,second||jsonb_build_object('evidence',null))));RAISE EXCEPTION 'Unverified published test';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
  IF EXISTS(SELECT 1 FROM public.resource_tests WHERE organization_id=o) THEN RAISE EXCEPTION 'Partial test import';END IF;
  BEGIN PERFORM public.education_admin_school_resource_import(o,a,m,p);RAISE EXCEPTION 'Wrong level book';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
  PERFORM public.education_admin_school_resource_import(o,a,h,p);
  IF (SELECT count(*) FROM public.resource_tests WHERE organization_id=o AND resource_id=book AND state='PUBLISHED')<>2 THEN RAISE EXCEPTION 'Test import failed';END IF;
  p:=jsonb_build_object('operation','IMPORT_RESOURCE_ROWS','requestId',gen_random_uuid(),'rows',jsonb_build_array(first||jsonb_build_object('requestId',gen_random_uuid(),'number',3),second||jsonb_build_object('requestId',gen_random_uuid())));
  BEGIN PERFORM public.education_admin_school_resource_import(o,a,h,p);RAISE EXCEPTION 'Existing number overwritten';EXCEPTION WHEN unique_violation THEN NULL;END;
  IF (SELECT count(*) FROM public.resource_tests WHERE organization_id=o)<>2 OR EXISTS(SELECT 1 FROM public.resource_tests WHERE organization_id=o AND resource_id=middle_book) THEN RAISE EXCEPTION 'History or isolation failed';END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic import assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END
$test$;
