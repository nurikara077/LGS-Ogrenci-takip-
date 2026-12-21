DO $test$
DECLARE o text:='edu-student-portal-'||gen_random_uuid(); a text:=o||'-teacher'; l public.education_level; k text; c text;b text; t text; sub text; u text; sid text; other text; r uuid; p jsonb; j jsonb; target jsonb; key uuid; qid text; did text; pageid text; tid text; tt uuid; today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date;
 overdue_task text; alert_id text; seen_id text; alert_count int;
BEGIN
 IF has_function_privilege('anon','public.education_student_portal_snapshot(text,text,public.education_level)','EXECUTE')
 OR has_function_privilege('authenticated','public.education_student_portal_write(text,text,public.education_level,jsonb)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.education_student_portal_write(text,text,public.education_level,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Unsafe grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic student portal',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Teacher','TEACHER');
  FOREACH l IN ARRAY ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[] LOOP
   k:=CASE WHEN l='MIDDLE_SCHOOL' THEN 'm' ELSE 'h' END; c:=o||'-c'||k;b:=o||'-b'||k;t:=o||'-t'||k;sub:=o||'-s'||k;u:=o||'-u'||k;sid:=o||'-p'||k;other:=o||'-other'||k;r:=gen_random_uuid();
   INSERT INTO public.subjects(id,organization_id,name,code,education_level) VALUES(sub,o,'Subject '||k,k,l);
   INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level) VALUES(c,o,'Class '||k,CASE WHEN k='m' THEN 8 ELSE 9 END,'2026-2027',l);
   INSERT INTO public.teachers(id,organization_id,user_id,branch_subject_id,education_level) VALUES(t,o,a,sub,l);
   INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id) VALUES(o||'-rel'||k,o,l,t,c,sub);
   INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(u,o,u||'@example.invalid','Pupil','STUDENT'),(other,o,other||'@example.invalid','Other pupil','STUDENT');
   INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,u,l),(o,other,l) ON CONFLICT DO NOTHING;
   UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id IN (u,other) AND education_level<>l AND revoked_at IS NULL;
   INSERT INTO public.students(id,organization_id,user_id,class_id,education_level) VALUES(sid,o,u,c,l),(other||'-s',o,other,c,l);
   INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page) VALUES(b,o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,sub,'Book '||k,50,1,50),(b||'-hidden',o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,sub,'Unassigned',50,1,50);
   INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by) VALUES(o||'-cra'||k,o,l,c,b,a);
   INSERT INTO public.resource_topics(id,organization_id,education_level,resource_id,name,start_page,end_page,sort_order) VALUES(o||'-topic'||k,o,l,b,'Topic',1,50,1);
   INSERT INTO public.resource_tests(id,organization_id,education_level,resource_id,resource_topic_id,test_number,question_count,revision,state,evidence_ref) VALUES(r,o,l,b,o||'-topic'||k,1,12,1,'PUBLISHED','synthetic fixture');
   key:=gen_random_uuid();qid:='task-portal-'||key;
   PERFORM public.education_teacher_homework_create(o,a,l,jsonb_build_object('requestId',key,'studentId',sid,'teacherId',t,'subjectId',sub,'taskType','QUESTION_TARGET','title','Questions','taskDate',today,'dueDate',today,'targetQuestions',15,'targetMinutes',NULL));
   key:=gen_random_uuid();did:='task-portal-'||key;
   PERFORM public.education_teacher_homework_create(o,a,l,jsonb_build_object('requestId',key,'studentId',sid,'teacherId',t,'subjectId',sub,'taskType','DURATION_TARGET','title','Duration','taskDate',today,'dueDate',today,'targetQuestions',NULL,'targetMinutes',20));
   target:=jsonb_build_object('recipientType','CLASS','recipientId',c,'teacherId',t,'subjectId',sub);
   p:=jsonb_build_object('target',target,'studentIds',jsonb_build_array(sid),'requestId',gen_random_uuid(),'resourceId',b,'taskType','PAGE_TARGET','title','Read','taskDate',today,'dueDate',today,'targetQuestions',NULL,'targetMinutes',NULL,'startPage',3,'endPage',5,'testSelections','[]'::jsonb,'selectionMode','SELECTED');
   PERFORM public.education_teacher_assignment_create(o,a,l,p);
   SELECT id INTO pageid FROM public.tasks WHERE organization_id=o AND education_level=l AND student_id=sid AND task_type='PAGE_TARGET';
   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'taskType','TEST_TARGET','startPage',NULL,'endPage',NULL,'testSelections',jsonb_build_array(jsonb_build_object('resourceTestId',r,'expectedRevision',1)));
   PERFORM public.education_teacher_assignment_create(o,a,l,p);
   SELECT id INTO tid FROM public.tasks WHERE organization_id=o AND education_level=l AND student_id=sid AND task_type='TEST_TARGET';
   SELECT id INTO tt FROM public.task_tests WHERE organization_id=o AND education_level=l AND task_id=tid;
   IF l='HIGH_SCHOOL' THEN INSERT INTO education_private.yks_exam_results(organization_id,student_id,exam_type,title,exam_date,scores,created_by,request_key) VALUES(o,sid,'AYT','Synthetic AYT',today,'[{"section":"MATH","correct":20,"incorrect":4}]',a,gen_random_uuid()); END IF;
   SET LOCAL ROLE service_role;
   j:=public.education_student_portal_snapshot(o,u,NULL);
   IF j->>'educationLevel'<>l::text OR j->>'studentId'<>sid OR j->>'taskCount'<>'4' OR j->>'resourceCount'<>'1' OR j->'resources'->0->>'id'<>b THEN RAISE EXCEPTION 'Initial student scope %',j; END IF;
   IF l='HIGH_SCHOOL' AND j->'exams'->>'resultCount'<>'1' THEN RAISE EXCEPTION 'YKS scope'; END IF;
   BEGIN PERFORM public.education_student_portal_snapshot(o,u,CASE WHEN l='HIGH_SCHOOL' THEN 'MIDDLE_SCHOOL' ELSE 'HIGH_SCHOOL' END::public.education_level);RAISE EXCEPTION 'Wrong level accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
   BEGIN PERFORM public.education_student_portal_snapshot(o,a,l);RAISE EXCEPTION 'Teacher accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
   p:=jsonb_build_object('requestId',gen_random_uuid(),'operation','TASK','taskId',qid,'resourceId',NULL,'questions',9,'minutes',5,'startPage',NULL,'endPage',NULL,'notes','','entry',NULL);
   BEGIN PERFORM public.education_student_portal_write(o,other,l,p);RAISE EXCEPTION 'Other pupil can write';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
   j:=public.education_student_portal_write(o,u,l,p);IF j->>'completed'<>'false' THEN RAISE EXCEPTION 'Premature question completion';END IF;
   j:=public.education_student_portal_write(o,u,l,p);IF j->>'replayed'<>'true' THEN RAISE EXCEPTION 'Retry';END IF;
   BEGIN PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('questions',10));RAISE EXCEPTION 'Changed request accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
   j:=public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid(),'questions',6));IF j->>'completed'<>'true' THEN RAISE EXCEPTION 'Question completion';END IF;
   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'taskId',did,'questions',0,'minutes',10);
   j:=public.education_student_portal_write(o,u,l,p);IF j->>'completed'<>'false' THEN RAISE EXCEPTION 'Premature duration completion';END IF;
   j:=public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid()));IF j->>'completed'<>'true' THEN RAISE EXCEPTION 'Duration completion';END IF;
   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'taskId',pageid,'startPage',3,'endPage',4);
   j:=public.education_student_portal_write(o,u,l,p);IF j->>'completed'<>'false' THEN RAISE EXCEPTION 'Premature page completion';END IF;
   -- A retry reuses the receipt. A different request must not count the same pages twice.
   IF public.education_student_portal_write(o,u,l,p)->>'replayed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Page retry lost (%)',l; END IF;
   BEGIN
    PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid(),'startPage',4,'endPage',5));
    RAISE EXCEPTION 'Overlapping pages accepted (%)',l;
   EXCEPTION
    WHEN unique_violation THEN
     IF l <> 'MIDDLE_SCHOOL' OR SQLERRM <> 'LGS_PAGE_OVERLAP' THEN RAISE; END IF;
    WHEN SQLSTATE 'PT409' THEN
     IF l <> 'HIGH_SCHOOL' OR SQLERRM <> 'PAGE_OVERLAP' THEN RAISE; END IF;
   END;
   j:=public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid(),'startPage',5,'endPage',5));IF j->>'completed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Page completion';END IF;
   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'operation','TEST','taskId',tid,'startPage',NULL,'endPage',NULL,'entry',jsonb_build_object('taskTestId',tt,'expectedRevision',0,'correct',8,'incorrect',2,'blank',2));
   j:=public.education_student_portal_write(o,u,l,p);IF j->>'completed'<>'true' THEN RAISE EXCEPTION 'Test completion';END IF;
   BEGIN PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'Stale test accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'operation','STUDY','taskId',NULL,'resourceId',b,'startPage',4,'endPage',6,'entry',NULL);
   BEGIN PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('resourceId',b||'-hidden'));RAISE EXCEPTION 'Unassigned book accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
   PERFORM public.education_student_portal_write(o,u,l,p);
   j:=public.education_student_portal_snapshot(o,u,l);
   IF j->>'studyCount'<>'8' OR j->'resources'->0->>'completedPages'<>'4' OR j->'resources'->0->'tests'->0->>'completed'<>'true' THEN RAISE EXCEPTION 'Progress snapshot %',j;END IF;
   p:=jsonb_build_object('operation','STUDY','resourceId',b,'questions',11,'minutes',5,'requestId',gen_random_uuid(),'entry',jsonb_build_object('taskTestId',r,'expectedRevision',1,'correct',9,'incorrect',2,'blank',1));
   PERFORM public.education_student_portal_write(o,u,l,p);
   BEGIN PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'duplicate';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
   IF NOT EXISTS(SELECT FROM jsonb_array_elements(public.education_student_portal_snapshot(o,u,l)->'study') x WHERE x->>'score' LIKE '%D 9%') THEN RAISE EXCEPTION 'missing score'; END IF;
   IF NOT EXISTS(SELECT FROM jsonb_array_elements(public.education_school_notifications_list(o,a,l)->'notifications') x WHERE x->>'type'='STUDY_RECORD_ENTERED') THEN RAISE EXCEPTION 'Missing study'; END IF;
   j:= public.education_teacher_homework_create(o,a,l,jsonb_build_object('requestId',gen_random_uuid(),'studentId',sid,'teacherId',t,'subjectId',sub,'taskType','QUESTION_TARGET','title','Overdue','taskDate',today-2,'dueDate',today-1,'targetQuestions',12,'targetMinutes',NULL));
   overdue_task:=j->>'id';
   alert_id:=NULL;
   FOR attempt IN 1..2 LOOP
    j:=public.education_school_notifications_list(o,u,l);
    SELECT count(*),min(x->>'id') INTO alert_count,seen_id
    FROM jsonb_array_elements(j->'notifications') x WHERE x->>'type'='TASK_OVERDUE';
    IF alert_count<>1 OR seen_id IS NULL OR (attempt=2 AND seen_id IS DISTINCT FROM alert_id) THEN
     RAISE EXCEPTION 'Overdue alert mismatch (%, read %, count %)',l,attempt,alert_count;
    END IF;
    alert_id:=seen_id;
   END LOOP;
   IF EXISTS(SELECT FROM jsonb_array_elements(public.education_school_notifications_list(o,other,l)->'notifications') x
     WHERE x->>'id'=alert_id) THEN RAISE EXCEPTION 'Other pupil saw overdue alert'; END IF;
   RESET ROLE;
   SELECT count(*),min(n.id) FILTER (WHERE n.related_task_id=overdue_task AND n.related_student_id=sid)
   INTO alert_count,seen_id FROM public.notifications n
   WHERE n.organization_id=o AND n.education_level=l AND n.user_id=u AND n.type='TASK_OVERDUE';
   IF alert_count<>1 OR seen_id IS DISTINCT FROM alert_id THEN RAISE EXCEPTION 'Stored overdue alert mismatch (%)',l; END IF;
   IF (SELECT count(*) FROM public.notifications WHERE organization_id=o AND education_level=l AND user_id=a AND related_student_id=sid AND type='TASK_COMPLETED')<>4 THEN RAISE EXCEPTION 'Teacher completion notifications';END IF;
   PERFORM public.education_teacher_homework_approval(o,a,l,qid,'PENDING',true);
   BEGIN PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid(),'operation','TASK','taskId',qid,'resourceId',NULL,'startPage',NULL,'endPage',NULL,'questions',1));RAISE EXCEPTION 'Approved task changed';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
   UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=u AND education_level=l;
   BEGIN PERFORM public.education_student_portal_snapshot(o,u,NULL);RAISE EXCEPTION 'Revoked grant accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic student portal assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END $test$;
