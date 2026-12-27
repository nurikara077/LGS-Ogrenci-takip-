DO $test$
DECLARE
 o text:='edu-resource-'||gen_random_uuid()::text; a text:=o||'-actor'; l public.education_level;
 k text; c text; b text; t text; s text; r uuid; p jsonb; j jsonb; target jsonb; ids jsonb; page_id text; test_id text; simple_id text; manage jsonb; tok text; test_item uuid;
BEGIN
 IF has_function_privilege('anon','public.education_teacher_resource_preview(text,text,public.education_level,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.education_teacher_resource_preview(text,text,public.education_level,text)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.education_teacher_resource_preview(text,text,public.education_level,text)','EXECUTE') THEN RAISE EXCEPTION 'Invalid management grants'; END IF;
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
   INSERT INTO public.student_resource_assignments(id,organization_id,education_level,student_id,resource_id,assigned_by,assigned_start_page,assigned_end_page,status)
     VALUES(o||'-sr'||k,o,l,o||'-p1'||k,b,a,3,20,'ACTIVE');
   INSERT INTO public.completed_pages(id,organization_id,education_level,student_id,resource_id,assignment_id,page_number)
     VALUES(o||'-cp1'||k,o,l,o||'-p1'||k,b,o||'-sr'||k,4),(o||'-cp2'||k,o,l,o||'-p1'||k,b,o||'-sr'||k,5);
   INSERT INTO public.study_records(id,organization_id,education_level,student_id,subject_id,resource_id,studied_on,start_page,end_page,actual_question_count,duration_minutes)
     VALUES(o||'-study'||k,o,l,o||'-p1'||k,s,b,'2026-12-16',4,5,9,12);
   j:=public.education_teacher_resource_preview(o,a,l,NULL);
   IF j->>'resourceCount'<>'1' OR j->'resources'->0->>'id'<>b OR j->'resources'->0->>'studentCount'<>'2' THEN RAISE EXCEPTION 'Library scope %',j; END IF;
   j:=public.education_teacher_resource_preview(o,a,l,b);
   IF j->>'topicCount'<>'1' OR j->>'testCount'<>'1' OR j->>'questionCount'<>'12' OR j->>'studentCount'<>'2' OR j->>'classCount'<>'1'
     OR j->'students'->0->>'completedPages'<>'2' OR j->'students'->0->>'questions'<>'9' OR j->'students'->0->>'minutes'<>'12'
     OR j->'tests'->0->>'startPage' IS NOT NULL THEN RAISE EXCEPTION 'Book detail %',j; END IF;
   BEGIN PERFORM public.education_teacher_resource_preview(o,a,l,b||'-unassigned');
     RAISE EXCEPTION 'Unassigned book visible'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.education_teacher_resource_preview(o,a,CASE WHEN l='MIDDLE_SCHOOL' THEN 'HIGH_SCHOOL' ELSE 'MIDDLE_SCHOOL' END::public.education_level,b);
     RAISE EXCEPTION 'Cross level read'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   -- Study-only pages count once. Deleted rows and other pupils must not affect this book.
   INSERT INTO public.study_records(id,organization_id,education_level,student_id,subject_id,resource_id,studied_on,start_page,end_page,actual_question_count,duration_minutes,is_deleted)
   VALUES (o||'-first'||k,o,l,o||'-p1'||k,s,b,current_date,1,3,1,1,false),
          (o||'-last'||k,o,l,o||'-p1'||k,s,b,current_date,19,22,1,1,false),
          (o||'-removed'||k,o,l,o||'-p1'||k,s,b,current_date,10,13,1,1,true);
   j:=public.education_teacher_resource_preview(o,a,l,b);
   IF j->'students'->0->>'assignedCompletedPages' IS DISTINCT FROM '9'
      OR j->'students'->1->>'completedPages' IS DISTINCT FROM '0' THEN
     RAISE EXCEPTION 'Class page totals or pupil isolation failed';
   END IF;
   -- Only the first pupil has evidence. Cover precedence and the Istanbul deadline.
   INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,resource_id,
     title,task_type,task_date,due_date,status,verification_status,is_completed,student_completed_at,start_page,end_page,is_deleted)
   SELECT o||'-color-'||k||n,o,l,o||'-p1'||k,t,s,b,'Pages','PAGE_TARGET',current_date-5,current_date-2,
     CASE WHEN n IN (3,4,6) THEN 'COMPLETED' ELSE 'PLANNED' END,
     CASE WHEN n IN (3,4,6) THEN 'VERIFIED' WHEN n=5 THEN 'REJECTED' ELSE 'PENDING' END,
     n IN (3,4,6),CASE WHEN n=4 THEN now() WHEN n IN (3,6) THEN now()-interval '4 days' END,
     n,n,n=6
   FROM generate_series(3,7) n;
   j:=public.education_teacher_resource_preview(o,a,l,b);
   IF j->'students'->1->'pageColors' IS DISTINCT FROM '[]'::jsonb
      OR NOT (j->'students'->0->'pageColors' @> '[{"start":1,"end":2,"color":"YELLOW"},
        {"start":3,"end":3,"color":"GREEN"},{"start":4,"end":4,"color":"BLUE"},
        {"start":5,"end":5,"color":"RED"},{"start":7,"end":7,"color":"RED"}]'::jsonb)
      OR jsonb_array_length(j->'students'->0->'pageColors') IS DISTINCT FROM 6 THEN
     RAISE EXCEPTION 'Page colors or student isolation failed';
   END IF;
   -- 134-A. Compare the same published test in both readers before narrowing the assignment.
   target:=jsonb_build_object('recipientType','CLASS','recipientId',c,'teacherId',t,'subjectId',s);
   -- Each case starts clean: neither, independent, assigned, both.
   FOR step IN 0..3 LOOP
    BEGIN
     IF step IN (1,3) THEN
       PERFORM public.education_student_portal_write(o,o||'-u1'||k,l,jsonb_build_object(
         'requestId',gen_random_uuid(),'operation','STUDY','resourceId',b,'questions',11,'minutes',8,
         'entry',jsonb_build_object('taskTestId',r,'expectedRevision',1,'correct',9,'incorrect',2,'blank',1)));
     END IF;
     IF step IN (2,3) THEN
       PERFORM public.education_teacher_assignment_create(o,a,l,jsonb_build_object(
         'target',target,'studentIds',jsonb_build_array(o||'-p1'||k),'selectionMode','SELECTED',
         'requestId',gen_random_uuid(),'resourceId',b,'taskType','TEST_TARGET','title','Test work',
         'taskDate',current_date,'dueDate',current_date+1,'controlDate',current_date+2,
         'testSelections',jsonb_build_array(jsonb_build_object('resourceTestId',r,'expectedRevision',1))));
       SELECT x.task_id,x.id INTO STRICT test_id,test_item FROM public.task_tests x
       WHERE x.organization_id=o AND x.education_level=l AND x.student_id=o||'-p1'||k AND x.resource_test_id=r;
       PERFORM public.education_student_portal_write(o,o||'-u1'||k,l,jsonb_build_object(
         'requestId',gen_random_uuid(),'operation','TEST','taskId',test_id,'questions',0,'minutes',10,
         'entry',jsonb_build_object('taskTestId',test_item,'expectedRevision',0,'correct',10,'incorrect',2,'blank',0)));
     END IF;
     j:=public.education_teacher_resource_preview(o,a,l,b);
     FOR pupil IN 1..2 LOOP
       p:=public.education_student_book_search(o,o||'-u'||pupil||k,l,'',NULL,0);
       IF j->>'testCount' IS DISTINCT FROM '1'
         OR j->'students'->(pupil-1)->>'id' IS DISTINCT FROM o||'-p'||pupil||k
         OR j->'students'->(pupil-1)->>'completedTests' IS DISTINCT FROM (CASE WHEN pupil=1 AND step>0 THEN '1' ELSE '0' END)
         OR p#>>'{resources,0,tests,0,id}' IS DISTINCT FROM r::text
         OR (p#>>'{resources,0,tests,0,completed}')::boolean IS DISTINCT FROM (pupil=1 AND step>0)
       THEN RAISE EXCEPTION 'Test counter mismatch level %, step %, pupil %',l,step,pupil; END IF;
     END LOOP;
     RAISE EXCEPTION USING ERRCODE='ZX134',MESSAGE='Rollback counter case';
    EXCEPTION WHEN SQLSTATE 'ZX134' THEN NULL;
    END;
   END LOOP;
   UPDATE public.class_resource_assignments SET is_active=false WHERE id=o||'-cra'||k;
   j:=public.education_teacher_resource_preview(o,a,l,b);
   IF j->>'studentCount'<>'1' OR j->>'classCount'<>'0' OR j->'students'->0->>'source'<>'STUDENT' OR j->'students'->0->>'startPage'<>'3' THEN RAISE EXCEPTION 'Individual scope %',j; END IF;
   IF NOT coalesce(j->'students'->0->'pageColors' @> '[{"start":19,"end":20,"color":"YELLOW"}]'::jsonb,false)
      OR EXISTS (SELECT FROM jsonb_array_elements(j->'students'->0->'pageColors') v
                 WHERE (v->>'start')::int<3 OR (v->>'end')::int>20) THEN
     RAISE EXCEPTION 'Page colors outside assignment';
   END IF;
   -- Individual scope 3..20 clips both ends. Only 3,4,5,19,20 count.
   p:=public.education_student_portal_snapshot(o,o||'-u1'||k,l);
   IF j->'students'->0->>'completedPages' IS DISTINCT FROM '9'
      OR j->'students'->0->>'assignedCompletedPages' IS DISTINCT FROM '5'
      OR p->'resources'->0->>'completedPages' IS DISTINCT FROM '5' THEN
     RAISE EXCEPTION 'Teacher/student assigned-page totals differ';
   END IF;
   UPDATE public.student_resource_assignments SET is_active=false WHERE id=o||'-sr'||k;
   BEGIN PERFORM public.education_teacher_resource_preview(o,a,l,b);
     RAISE EXCEPTION 'Revoked resource visible'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   j:=public.education_teacher_resource_preview(o,a,l,NULL);
   IF j->>'resourceCount'<>'0' THEN RAISE EXCEPTION 'Revoked list %',j; END IF;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic resource assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END;
$test$;
