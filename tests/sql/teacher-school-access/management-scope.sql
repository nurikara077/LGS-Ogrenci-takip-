DO $test$
DECLARE
 o text:='edu-management-'||gen_random_uuid()::text; a text:=o||'-actor'; l public.education_level;
 k text; c text; b text; t text; s text; r uuid; p jsonb; j jsonb; target jsonb; ids jsonb; page_id text; test_id text; simple_id text; manage jsonb; tok text; test_item uuid;
BEGIN
 IF has_function_privilege('anon','public.education_teacher_homework_management(text,text,public.education_level,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.education_teacher_homework_manage(text,text,public.education_level,jsonb)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.education_teacher_homework_manage(text,text,public.education_level,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Invalid management grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic assignments',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Teacher','TEACHER');
  FOREACH l IN ARRAY ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[] LOOP
   k:=CASE WHEN l='MIDDLE_SCHOOL' THEN 'm' ELSE 'h' END; c:=o||'-c'||k; b:=o||'-b'||k; t:=o||'-t'||k;s:=o||'-s'||k;r:=gen_random_uuid();
   INSERT INTO public.subjects(id,organization_id,name,code,education_level) VALUES(s,o,'Subject '||k,k,l);
   INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level)
      VALUES(c,o,'Class '||k,CASE WHEN k='m' THEN 8 ELSE 9 END,'2026-2027',l);
   INSERT INTO public.teachers(id,organization_id,user_id,branch_subject_id,education_level) VALUES(t,o,a,s,l);
   INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id)
      VALUES(o||'-rel'||k,o,l,t,c,s);
   INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES
     (o||'-u1'||k,o,o||'-u1'||k||'@example.invalid','Pupil 1','STUDENT'),(o||'-u2'||k,o,o||'-u2'||k||'@example.invalid','Pupil 2','STUDENT');
   INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,o||'-u1'||k,l),(o,o||'-u2'||k,l) ON CONFLICT DO NOTHING;
   INSERT INTO public.students(id,organization_id,user_id,class_id,education_level) VALUES
     (o||'-p1'||k,o,o||'-u1'||k,c,l),(o||'-p2'||k,o,o||'-u2'||k,c,l);
   INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page)
     VALUES(b,o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,s,'Book '||k,50,1,50),
       (b||'-unassigned',o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,s,'Hidden book',50,1,50);
   INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by)
      VALUES(o||'-cra'||k,o,l,c,b,a);
   INSERT INTO public.resource_topics(id,organization_id,education_level,resource_id,name,start_page,end_page,sort_order)
      VALUES(o||'-topic'||k,o,l,b,'Topic',1,50,1);
   INSERT INTO public.resource_tests(id,organization_id,education_level,resource_id,resource_topic_id,test_number,question_count,revision,state,evidence_ref)
      VALUES(r,o,l,b,o||'-topic'||k,1,12,1,'PUBLISHED','synthetic fixture');
   target:=jsonb_build_object('recipientType','CLASS','recipientId',c,'teacherId',t,'subjectId',s);
   ids:=jsonb_build_array(o||'-p1'||k,o||'-p2'||k);
   p:=jsonb_build_object('target',target,'studentIds',ids,'requestId',gen_random_uuid(),'resourceId',b,
        'taskType','PAGE_TARGET','title','Page work','taskDate','2026-12-16','dueDate','2027-01-01','targetQuestions',NULL,
        'targetMinutes',NULL,'startPage',3,'endPage',5,'testSelections','[]'::jsonb);
   PERFORM public.education_teacher_assignment_create(o,a,l,p);
   SELECT id INTO page_id FROM public.tasks WHERE organization_id=o AND education_level=l AND task_type='PAGE_TARGET' AND student_id=o||'-p1'||k;
   j:=public.education_teacher_homework_management(o,a,l,page_id);
   IF j->>'groupCount'<>'2' OR j->>'canEdit'<>'true' OR j->>'canDelete'<>'true' THEN RAISE EXCEPTION 'Class management detail % %',k,j; END IF;
   tok:=j->>'token';
   manage:=jsonb_build_object('taskId',page_id,'token',tok,'operation','EDIT','title','Changed page work','taskDate','2026-12-17','dueDate','2027-01-02',
     'targetQuestions',NULL,'targetMinutes',NULL,'startPage',6,'endPage',9);
   BEGIN PERFORM public.education_teacher_homework_manage(o,a,CASE WHEN l='MIDDLE_SCHOOL' THEN 'HIGH_SCHOOL' ELSE 'MIDDLE_SCHOOL' END::public.education_level,manage);
     RAISE EXCEPTION 'Cross-level edit accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.education_teacher_homework_manage(o,a,l,manage||jsonb_build_object('endPage',51));
     RAISE EXCEPTION 'Out of bounds edit accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
   j:=public.education_teacher_homework_manage(o,a,l,manage);
   IF j->>'affectedCount'<>'2' OR (SELECT count(*) FROM public.tasks WHERE organization_id=o AND education_level=l AND title='Changed page work' AND start_page=6 AND end_page=9)<>2 THEN
     RAISE EXCEPTION 'Atomic page edit %',k; END IF;
   BEGIN PERFORM public.education_teacher_homework_manage(o,a,l,manage);
     RAISE EXCEPTION 'Stale edit accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   UPDATE public.tasks SET is_completed=true,status='COMPLETED',student_completed_at=now() WHERE id=page_id;
   j:=public.education_teacher_homework_management(o,a,l,page_id);
   IF j->>'canDelete'<>'false' OR j->>'canEdit'<>'false' THEN RAISE EXCEPTION 'Completed class member failed to lock group'; END IF;
   j:=public.education_teacher_homework_approval(o,a,l,page_id,'PENDING',true);
   IF j->>'verificationStatus'<>'VERIFIED' THEN RAISE EXCEPTION 'Resource approval failed'; END IF;
   PERFORM public.education_teacher_homework_approval(o,a,l,page_id,'VERIFIED',false);
   j:=public.education_teacher_homework_management(o,a,l,page_id);
   BEGIN PERFORM public.education_teacher_homework_manage(o,a,l,jsonb_build_object('taskId',page_id,'token',j->>'token','operation','DELETE'));
     RAISE EXCEPTION 'Completed class deletion accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;

   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'taskType','TEST_TARGET','startPage',NULL,'endPage',NULL,'testSelections',
      jsonb_build_array(jsonb_build_object('resourceTestId',r,'expectedRevision',1)));
   PERFORM public.education_teacher_assignment_create(o,a,l,p);
   SELECT id INTO test_id FROM public.tasks WHERE organization_id=o AND education_level=l AND task_type='TEST_TARGET' AND student_id=o||'-p1'||k;
   j:=public.education_teacher_homework_management(o,a,l,test_id);
   IF j->>'canEdit'<>'true' OR jsonb_array_length(j->'tests')<>1 THEN RAISE EXCEPTION 'Test detail before completion % %',k,j; END IF;
   manage:=jsonb_build_object('taskId',test_id,'token',j->>'token','operation','EDIT','title','Revised test','taskDate','2026-12-18','dueDate','2027-01-03',
     'targetQuestions',(j->>'targetQuestions')::int,'targetMinutes',(j->>'targetMinutes')::int,'startPage',NULL,'endPage',NULL);
   j:=public.education_teacher_homework_manage(o,a,l,manage);
   IF j->>'affectedCount'<>'2' OR (SELECT count(*) FROM public.task_tests WHERE organization_id=o AND education_level=l AND resource_test_id=r AND inactive_at IS NULL)<>2 THEN RAISE EXCEPTION 'Test edit changed snapshots'; END IF;
   -- Direct approval, stale retry and reversal must not fabricate a submission.
   j:=public.education_teacher_homework_approval(o,a,l,test_id,'PENDING',true);
   IF j->>'verificationStatus' IS DISTINCT FROM 'VERIFIED' THEN RAISE EXCEPTION 'Direct approval failed'; END IF;
   BEGIN PERFORM public.education_teacher_homework_approval(o,a,l,test_id,'PENDING',true);
     RAISE EXCEPTION 'Stale direct approval accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   j:=public.education_teacher_homework_approval(o,a,l,test_id,'VERIFIED',false);
   IF j->>'verificationStatus' IS DISTINCT FROM 'PENDING' OR EXISTS (
     SELECT FROM public.study_records WHERE organization_id=o AND task_id=test_id
   ) THEN RAISE EXCEPTION 'Direct reversal changed student progress'; END IF;
   SELECT id INTO STRICT test_item FROM public.task_tests WHERE organization_id=o AND education_level=l AND task_id=test_id;
   PERFORM public.education_student_portal_write(o,o||'-u1'||k,l,jsonb_build_object(
     'requestId',gen_random_uuid(),'operation','TEST','questions',0,'taskId',test_id,'minutes',15,
     'entry',jsonb_build_object('taskTestId',test_item,'expectedRevision',0,'correct',9,'incorrect',2,'blank',1)));
   j:=public.education_teacher_homework_management(o,a,l,test_id);
   -- 111 permits deletion of the untouched sibling only. Keep the submitted row locked.
   IF (j @> '{"canDelete":true,"canEdit":false,"groupCount":1,"studyCount":1,"tests":[{"correct":9,"completed":true}]}'::jsonb) IS NOT TRUE
     OR (SELECT array_agg(g.student_id) FROM education_private.portal_homework_manage_group(o,a,l,test_id) g)
        IS DISTINCT FROM ARRAY[o||'-p2'||k]
   THEN RAISE EXCEPTION 'Progress detail/lock % %',k,j; END IF;
   j:=public.education_teacher_homework_approval(o,a,l,test_id,'PENDING',true);
   IF j->>'verificationStatus'<>'VERIFIED' THEN RAISE EXCEPTION 'Test approval failed'; END IF;
   PERFORM public.education_teacher_homework_approval(o,a,l,test_id,'VERIFIED',false);
   IF (SELECT count(*) FROM public.study_records WHERE organization_id=o AND education_level=l AND task_id=test_id AND NOT is_deleted)<>1 THEN RAISE EXCEPTION 'Study record changed'; END IF;

   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'taskType','FREE_TASK','resourceId',NULL,'title','Delete this planned class','testSelections','[]'::jsonb);
   PERFORM public.education_teacher_assignment_create(o,a,l,p);
   SELECT id INTO simple_id FROM public.tasks WHERE organization_id=o AND education_level=l AND task_type='FREE_TASK' AND student_id=o||'-p1'||k;
   j:=public.education_teacher_homework_management(o,a,l,simple_id);
   j:=public.education_teacher_homework_manage(o,a,l,jsonb_build_object('taskId',simple_id,'token',j->>'token','operation','DELETE'));
   IF j->>'affectedCount'<>'2' OR (SELECT count(*) FROM public.tasks WHERE organization_id=o AND education_level=l AND title='Delete this planned class' AND is_deleted)<>2
     OR (SELECT count(*) FROM public.audit_logs WHERE organization_id=o AND entity_id=simple_id AND action='TASK_DELETED')<>1 THEN RAISE EXCEPTION 'Soft delete audit %',k; END IF;
   -- Individual page assignment: editable before work, then protected even if still planned.
   p:=p||jsonb_build_object('target',jsonb_build_object('recipientType','STUDENT','recipientId',o||'-p1'||k,'teacherId',t,'subjectId',s),
      'studentIds',jsonb_build_array(o||'-p1'||k),'requestId',gen_random_uuid(),'taskType','PAGE_TARGET','resourceId',b,
      'title','Individual page work','startPage',20,'endPage',23,'testSelections','[]'::jsonb);
   PERFORM public.education_teacher_assignment_create(o,a,l,p);
   SELECT id INTO simple_id FROM public.tasks WHERE organization_id=o AND education_level=l AND title='Individual page work';
   j:=public.education_teacher_homework_management(o,a,l,simple_id);
   IF j->>'canEdit'<>'true' OR j->>'groupCount'<>'1' OR j->>'isClass'<>'false' THEN RAISE EXCEPTION 'Individual page detail'; END IF;
   manage:=jsonb_build_object('taskId',simple_id,'token',j->>'token','operation','EDIT','title','Individual page edited','taskDate','2026-12-18','dueDate','2027-01-03',
     'targetQuestions',NULL,'targetMinutes',NULL,'startPage',21,'endPage',24);
   j:=public.education_teacher_homework_manage(o,a,l,manage);
   IF j->>'affectedCount'<>'1' OR NOT EXISTS (SELECT 1 FROM public.tasks WHERE id=simple_id AND start_page=21 AND end_page=24) THEN RAISE EXCEPTION 'Individual page update'; END IF;
   INSERT INTO public.study_records(id,organization_id,education_level,student_id,subject_id,resource_id,task_id,studied_on,start_page,end_page,actual_question_count,duration_minutes)
      VALUES(o||'-study'||k,o,l,o||'-p1'||k,s,b,simple_id,'2026-12-18',21,22,6,8);
   j:=public.education_teacher_homework_management(o,a,l,simple_id);
   IF j->>'canEdit'<>'false' OR j->>'canDelete'<>'false' OR j->>'studyCount'<>'1' OR j->>'studyQuestions'<>'6' OR j->>'studyMinutes'<>'8' THEN RAISE EXCEPTION 'Active study lock'; END IF;
   BEGIN PERFORM public.education_teacher_homework_manage(o,a,l,jsonb_build_object('taskId',simple_id,'token',j->>'token','operation','DELETE'));
      RAISE EXCEPTION 'Active study deletion accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   IF NOT EXISTS (SELECT 1 FROM public.study_records WHERE id=o||'-study'||k AND NOT is_deleted AND actual_question_count=6 AND duration_minutes=8) THEN RAISE EXCEPTION 'Study data lost'; END IF;
   UPDATE public.class_resource_assignments SET is_active=false WHERE id=o||'-cra'||k;
   BEGIN PERFORM public.education_teacher_homework_management(o,a,l,test_id);
     RAISE EXCEPTION 'Revoked book detail accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic management assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END;
$test$;
