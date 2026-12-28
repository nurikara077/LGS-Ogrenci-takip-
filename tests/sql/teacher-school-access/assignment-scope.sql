DO $test$
DECLARE
 o text:='edu-assignment-'||gen_random_uuid()::text; a text:=o||'-actor'; l public.education_level;
 k text; c text; b text; t text; s text; r uuid; p jsonb; j jsonb; target jsonb; ids jsonb;
BEGIN
 IF has_function_privilege('anon','public.education_teacher_assignment_options(text,text,public.education_level,jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','public.education_teacher_assignment_create(text,text,public.education_level,jsonb)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.education_teacher_assignment_create(text,text,public.education_level,jsonb)','EXECUTE') THEN
   RAISE EXCEPTION 'Invalid RPC grants'; END IF;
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
   j:=public.education_teacher_assignment_options(o,a,l,'{}');
   IF jsonb_array_length(j->'targets') IS DISTINCT FROM 1 OR NOT j->'targets' @> jsonb_build_array(target) THEN RAISE EXCEPTION 'Target isolation %',k; END IF;
   j:=public.education_teacher_assignment_options(o,a,l,jsonb_build_object('target',target,'resourceId',b));
   IF jsonb_array_length(j->'recipients')<>2 OR jsonb_array_length(j->'books')<>1 OR jsonb_array_length(j->'tests')<>1 THEN
     RAISE EXCEPTION 'Book and test isolation %: %',k,j; END IF;
   p:=jsonb_build_object('target',target,'studentIds',ids,'requestId',gen_random_uuid(),'resourceId',b,
        'taskType','PAGE_TARGET','title','Page work','taskDate','2026-12-16','dueDate','2027-01-01','targetQuestions',NULL,
        'targetMinutes',NULL,'startPage',3,'endPage',5,'testSelections','[]'::jsonb);
   j:=public.education_teacher_assignment_create(o,a,l,p);
   IF j->>'createdCount'<>'2' OR j->>'replayed'<>'false' THEN RAISE EXCEPTION 'Class page create %',k; END IF;
   IF (SELECT count(*) FROM public.tasks WHERE organization_id=o AND education_level=l AND class_assignment_batch_id IS NOT NULL)<>2 THEN RAISE EXCEPTION 'Batch metadata %',k; END IF;
   j:=public.education_teacher_assignment_create(o,a,l,p);
   IF j->>'replayed'<>'true' THEN RAISE EXCEPTION 'Replay %',k; END IF;
   BEGIN PERFORM public.education_teacher_assignment_create(o,a,l,p||jsonb_build_object('requestId',gen_random_uuid(),'startPage',4,'endPage',7));
     RAISE EXCEPTION 'Overlap accepted %',k; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   BEGIN PERFORM public.education_teacher_assignment_create(o,a,l,p||jsonb_build_object('requestId',gen_random_uuid(),'resourceId',b||'-unassigned'));
     RAISE EXCEPTION 'Unassigned book accepted %',k; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.education_teacher_assignment_create(o,a,l,p||jsonb_build_object('requestId',gen_random_uuid(),'studentIds',jsonb_build_array(o||'-p1'||k)));
     RAISE EXCEPTION 'Partial roster accepted %',k; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.education_teacher_assignment_create(o,a,CASE WHEN l='MIDDLE_SCHOOL' THEN 'HIGH_SCHOOL' ELSE 'MIDDLE_SCHOOL' END::public.education_level,p);
     RAISE EXCEPTION 'Cross-level creation accepted %',k; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'taskType','TEST_TARGET','startPage',NULL,'endPage',NULL,'testSelections',
      jsonb_build_array(jsonb_build_object('resourceTestId',r,'expectedRevision',1)));
   BEGIN PERFORM public.education_teacher_assignment_create(o,a,l,p||jsonb_build_object('testSelections',jsonb_build_array(jsonb_build_object('resourceTestId',r,'expectedRevision',2))));
     RAISE EXCEPTION 'Stale test accepted %',k; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   j:=public.education_teacher_assignment_create(o,a,l,p);
   IF j->>'createdCount'<>'2' OR (SELECT count(*) FROM public.task_tests WHERE organization_id=o AND education_level=l AND resource_test_id=r)<>2 THEN
     RAISE EXCEPTION 'Test snapshot creation %',k; END IF;
   j:=public.education_teacher_assignment_create(o,a,l,p);
   IF j->>'replayed'<>'true' THEN RAISE EXCEPTION 'Test replay %',k; END IF;
   BEGIN PERFORM public.education_teacher_assignment_create(o,a,l,p||jsonb_build_object('requestId',gen_random_uuid()));
     RAISE EXCEPTION 'Duplicate test accepted %',k; EXCEPTION WHEN unique_violation OR SQLSTATE 'PT409' THEN NULL; END;
   IF (SELECT count(*) FROM public.notifications WHERE organization_id=o AND user_id IN(o||'-u1'||k,o||'-u2'||k) AND type='NEW_TASK')<>4 THEN
     RAISE EXCEPTION 'Notification duplicate %',k; END IF;
   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'taskType','FREE_TASK','resourceId',NULL,'title','Class instruction','testSelections','[]'::jsonb);
   j:=public.education_teacher_assignment_create(o,a,l,p);
   IF j->>'createdCount'<>'2' THEN RAISE EXCEPTION 'Simple class assignment %',k; END IF;
   target:=target||jsonb_build_object('recipientType','STUDENT','recipientId',o||'-p1'||k);
   p:=p||jsonb_build_object('target',target,'studentIds',jsonb_build_array(o||'-p1'||k),'requestId',gen_random_uuid(),'resourceId',b,
      'taskType','PAGE_TARGET','startPage',8,'endPage',9);
   j:=public.education_teacher_assignment_create(o,a,l,p);
   IF j->>'createdCount'<>'1' THEN RAISE EXCEPTION 'Individual book %',k; END IF;
   UPDATE public.class_resource_assignments SET is_active=false WHERE id=o||'-cra'||k;
   BEGIN PERFORM public.education_teacher_assignment_create(o,a,l,p);
     RAISE EXCEPTION 'Revoked book replay accepted %',k; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END;
$test$;
