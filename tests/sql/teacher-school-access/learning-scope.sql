DO $test$
DECLARE
 o text:='edu-learning-'||gen_random_uuid()::text; a text:=o||'-actor'; l public.education_level;
 k text; c text; b text; t text; s text; r uuid; p jsonb; j jsonb; target jsonb; ids jsonb; page_id text; test_id text; simple_id text; manage jsonb; tok text; test_item uuid; today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date; monday date:=date_trunc('week',today)::date; key uuid;
BEGIN
 IF has_function_privilege('anon','public.education_teacher_reports_preview(text,text,public.education_level,text,text,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.education_teacher_reports_preview(text,text,public.education_level,text,text,text)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.education_teacher_reports_preview(text,text,public.education_level,text,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Invalid management grants'; END IF;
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
   key:=gen_random_uuid();
   PERFORM public.education_teacher_homework_create(o,a,l,jsonb_build_object('requestId',key,'studentId',o||'-p1'||k,'teacherId',t,'subjectId',s,
     'taskType','QUESTION_TARGET','title','Daily task','taskDate',today,'dueDate',today,'targetQuestions',15,'targetMinutes',NULL));
   page_id:='task-portal-'||key::text;
   INSERT INTO public.study_records(id,organization_id,education_level,student_id,subject_id,task_id,studied_on,actual_question_count,duration_minutes)
      VALUES(o||'-study1'||k,o,l,o||'-p1'||k,s,page_id,today,9,12);
   INSERT INTO public.study_records(id,organization_id,education_level,student_id,subject_id,resource_id,studied_on,actual_question_count,duration_minutes)
      VALUES(o||'-study2'||k,o,l,o||'-p1'||k,s,b,today,4,8),
        (o||'-hidden-study'||k,o,l,o||'-p1'||k,s,b||'-unassigned',today,99,99),
        (o||'-study3'||k,o,l,o||'-p2'||k,s,b,today,2,3);
   key:=gen_random_uuid();
   PERFORM public.education_teacher_homework_create(o,a,l,jsonb_build_object('requestId',key,'studentId',o||'-p1'||k,'teacherId',t,'subjectId',s,
     'taskType','FREE_TASK','title','Previously assigned','taskDate',monday-14,'dueDate',monday-13,'targetQuestions',NULL,'targetMinutes',NULL));
   j:=public.education_teacher_weekly_preview(o,a,l,o||'-p1'||k,monday);
   IF j->>'taskCount'<>'1' OR j->'tasks'->0->>'id'<>page_id THEN RAISE EXCEPTION 'Weekly scope %',j; END IF;
   j:=public.education_teacher_reports_preview(o,a,l,'DAILY',c,NULL);
   IF j->>'studentCount'<>'2' OR j->'totals'->>'questions'<>'15' OR j->'totals'->>'minutes'<>'23' OR j->'totals'->>'targetQuestions'<>'15'
    OR j->'totals'->>'overdue'<>'1' OR j->'totals'->>'tasks'<>'1' OR jsonb_array_length(j->'studyRecords')<>0 THEN RAISE EXCEPTION 'Report scope %',j; END IF;
   j:=public.education_teacher_reports_preview(o,a,l,'WEEKLY',c,o||'-p1'||k);
   IF j->>'studentCount'<>'1' OR j->'totals'->>'questions'<>'13' OR jsonb_array_length(j->'studyRecords')<>2 OR jsonb_array_length(j->'overdueTasks')<>1 THEN RAISE EXCEPTION 'Student detail %',j; END IF;
   j:=public.education_teacher_reports_preview(o,a,l,'MONTHLY',NULL,NULL);
   IF j->>'studentCount'<>'2' OR j->'totals'->>'questions'<>'15' THEN RAISE EXCEPTION 'Monthly scope %',j; END IF;
   UPDATE public.tasks SET task_type='PAGE_TARGET',resource_id=b,start_page=31,end_page=39,task_date=monday+6,due_date=monday+9,control_date=monday+14 WHERE id=page_id;
   j:=public.education_teacher_weekly_preview(o,a,l,o||'-p1'||k,monday+7);
   IF j->'tasks'->0->>'id' IS DISTINCT FROM page_id OR (j->'tasks'->0->>'controlDate')::date IS DISTINCT FROM monday+14
      THEN RAISE EXCEPTION 'Missing carry-over or review'; END IF;
   j:=public.education_teacher_weekly_preview(o,a,l,o||'-p1'||k,monday+14);
   IF j->>'taskCount' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Missing review week'; END IF;
   j:=public.education_teacher_weekly_preview(o,a,l,o||'-p1'||k,monday+21);
   IF j->>'taskCount' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Unexpected carry-over'; END IF;

   BEGIN PERFORM public.education_teacher_weekly_preview(o,a,l,o||'-p1'||k,monday+1);
      RAISE EXCEPTION 'Non-Monday accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
   BEGIN PERFORM public.education_teacher_reports_preview(o,a,l,'DAILY','fake-class',NULL);
      RAISE EXCEPTION 'Forged class accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.education_teacher_weekly_preview(o,a,CASE WHEN l='MIDDLE_SCHOOL' THEN 'HIGH_SCHOOL' ELSE 'MIDDLE_SCHOOL' END::public.education_level,o||'-p1'||k,monday);
      RAISE EXCEPTION 'Cross-level weekly accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   UPDATE public.teacher_class_relations SET is_active=false WHERE id=o||'-rel'||k;
   BEGIN PERFORM public.education_teacher_reports_preview(o,a,l,'DAILY',NULL,NULL);
      RAISE EXCEPTION 'Revoked report accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic learning assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END;
$test$;
