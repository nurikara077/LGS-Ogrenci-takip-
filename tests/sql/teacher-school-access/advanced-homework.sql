DO $test$
DECLARE change jsonb; o text:='edu-pack-'||gen_random_uuid(); a text:=o||'-teacher'; other_teacher text:=o||'-other-teacher'; l public.education_level; k text; c text;b text;t text;sub text;u text;sid text;other text;topic text; test1 uuid;test2 uuid;
 p jsonb;j jsonb;target jsonb; parts jsonb; key uuid; bad uuid; taskid text; testid uuid; pos integer; today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
 IF has_function_privilege('anon','public.education_teacher_homework_package_create(text,text,public.education_level,jsonb)','execute')
 OR has_function_privilege('authenticated','public.education_teacher_homework_package_approve(text,text,public.education_level,jsonb)','execute')
 OR NOT has_function_privilege('service_role','public.education_teacher_homework_package_create(text,text,public.education_level,jsonb)','execute')
 OR has_table_privilege('authenticated','education_private.homework_package_items','select')
 OR has_table_privilege('service_role','education_private.homework_packages','insert') THEN RAISE EXCEPTION 'Unsafe package grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic advanced homework',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Teacher','TEACHER'),(other_teacher,o,other_teacher||'@example.invalid','Other','TEACHER');
  FOREACH l IN ARRAY ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[] LOOP
   k:=CASE WHEN l='MIDDLE_SCHOOL' THEN 'm' ELSE 'h' END;c:=o||'-class'||k;b:=o||'-book'||k;t:=o||'-teacher'||k;sub:=o||'-subject'||k;u:=o||'-user'||k;sid:=o||'-student'||k;other:=u||'-other';topic:=b||'-topic';test1:=gen_random_uuid();test2:=gen_random_uuid();
   INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES(sub,o,l,'Math',k);
   INSERT INTO public.classes(id,organization_id,education_level,name,grade_level,academic_year) VALUES(c,o,l,'Class '||k,CASE WHEN k='m' THEN 8 ELSE 9 END,'2026-2027');
   INSERT INTO public.teachers(id,organization_id,education_level,user_id,branch_subject_id) VALUES(t,o,l,a,sub);
   INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id) VALUES(o||'-relation'||k,o,l,t,c,sub);
   INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(u,o,u||'@example.invalid','Pupil','STUDENT'),(other,o,other||'@example.invalid','Other pupil','STUDENT');
   INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,u,l),(o,other,l) ON CONFLICT DO NOTHING;
   UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id IN(u,other) AND education_level<>l AND revoked_at IS NULL;
   INSERT INTO public.students(id,organization_id,education_level,user_id,class_id) VALUES(sid,o,l,u,c),(other||'-s',o,l,other,c);
   INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page) VALUES(b,o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,sub,'Book',50,1,50),(b||'-unassigned',o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,sub,'Hidden book',50,1,50);
   INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by) VALUES(o||'-assign'||k,o,l,c,b,a);
   INSERT INTO public.resource_topics(id,organization_id,education_level,resource_id,name,start_page,end_page) VALUES(topic,o,l,b,'Topic',10,12);
   INSERT INTO public.resource_tests(id,organization_id,education_level,resource_id,resource_topic_id,test_number,question_count,state,evidence_ref) VALUES(test1,o,l,b,topic,1,12,'PUBLISHED','Synthetic source'),(test2,o,l,b,topic,2,10,'PUBLISHED','Synthetic source');
   target:=jsonb_build_object('recipientType','CLASS','recipientId',c,'teacherId',t,'subjectId',sub);
   j:=public.education_teacher_assignment_options(o,a,l,jsonb_build_object('target',target,'resourceId',b));
   IF j->'topics'->0->>'id' IS DISTINCT FROM topic THEN RAISE EXCEPTION 'Topic options missing'; END IF;
   parts:=jsonb_build_array(jsonb_build_object('kind','PAGE','resourceId',b,'startPage',1,'endPage',4),
     jsonb_build_object('kind','PAGE','resourceId',b,'startPage',6,'endPage',8),
     jsonb_build_object('kind','TOPIC','resourceId',b,'topicId',topic,'startPage',10,'endPage',12),
     jsonb_build_object('kind','TEST','resourceId',b,'testSelections',jsonb_build_array(jsonb_build_object('resourceTestId',test1,'expectedRevision',1),jsonb_build_object('resourceTestId',test2,'expectedRevision',1))),
     jsonb_build_object('kind','QUESTIONS','amount',20),jsonb_build_object('kind','MINUTES','amount',30),jsonb_build_object('kind','FREE','instruction','Read the note'));
   key:=gen_random_uuid();p:=jsonb_build_object('requestId',key,'target',target,'studentIds',jsonb_build_array(sid),'selectionMode','SELECTED','title','Homework package','taskDate',today,'dueDate',today+2,'parts',parts);
   -- A bad final part must roll back every earlier component, receipt and notification.
   bad:=gen_random_uuid();
   BEGIN PERFORM public.education_teacher_homework_package_create(o,a,l,p||jsonb_build_object('requestId',bad,'parts',jsonb_build_array(parts->0,jsonb_build_object('kind','PAGE','resourceId',b,'startPage',3,'endPage',5))));
    RAISE EXCEPTION 'Overlap in package accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   IF EXISTS(SELECT 1 FROM public.tasks WHERE organization_id=o AND education_level=l) OR EXISTS(SELECT 1 FROM education_private.homework_packages WHERE organization_id=o AND education_level=l AND id=bad) THEN RAISE EXCEPTION 'Partial package persisted'; END IF;
   BEGIN PERFORM public.education_teacher_homework_package_create(o,a,l,p||jsonb_build_object('requestId',gen_random_uuid(),'parts',jsonb_build_array(parts->0,jsonb_build_object('kind','TOPIC','resourceId',b,'topicId',topic,'startPage',10,'endPage',13))));
    RAISE EXCEPTION 'Stale topic accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   BEGIN PERFORM public.education_teacher_homework_package_create(o,a,l,p||jsonb_build_object('requestId',gen_random_uuid(),'parts',jsonb_build_array(parts->0,jsonb_build_object('kind','PAGE','resourceId',b||'-unassigned','startPage',1,'endPage',2))));
    RAISE EXCEPTION 'Unassigned resource accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   SET LOCAL ROLE service_role;
   BEGIN
    j:=public.education_teacher_homework_package_create(o,a,l,p||jsonb_build_object('studentIds',jsonb_build_array(sid,other||'-s'),'selectionMode','ALL','parts',jsonb_build_array(parts->6,parts->4)));
    change:=jsonb_build_object('operation','EDIT','packageId',key,'oldTitle','Homework package','oldStart',today,'oldDue',today+2,'title','Class','taskDate',today,'dueDate',today+3);
    IF public.education_teacher_manage_package(o,a,l,change)->>'tasks'<>'4' THEN RAISE EXCEPTION 'Class edit'; END IF;
    BEGIN
      j:=public.education_package_targets(o,a,l,jsonb_build_object('packageId',key,'operation','READ'));
      IF j->>'studentCount'<>'2' THEN RAISE EXCEPTION 'Recipient mismatch'; END IF;
      j:=public.education_package_targets(o,a,l,change||jsonb_build_object('operation','REPLACE','oldTitle','Class','oldDue',today+3,'parts',jsonb_set(j->'parts','{1,amount}','42')));
      IF (SELECT count(DISTINCT x.student_id) FROM public.tasks x WHERE x.organization_id=o AND x.education_level=l AND NOT x.is_deleted AND x.target_question_count=42)<>2 THEN RAISE EXCEPTION 'Class target mismatch'; END IF;
      RAISE SQLSTATE 'ZX002';
    EXCEPTION WHEN SQLSTATE 'ZX002' THEN NULL; END;
    change:=change||jsonb_build_object('oldTitle','Class','oldDue',today+3,'operation','DELETE');
    SELECT id INTO taskid FROM public.tasks WHERE organization_id=o AND education_level=l AND task_type='FREE_TASK' AND student_id=sid;
    BEGIN
      PERFORM public.education_student_portal_write(o,u,l,jsonb_build_object('requestId',gen_random_uuid(),'operation','TASK','taskId',taskid,'resourceId',NULL,'questions',0,'minutes',0,'startPage',NULL,'endPage',NULL,'notes','','entry',NULL));
      BEGIN PERFORM public.education_teacher_manage_package(o,a,l,change); RAISE EXCEPTION 'Class lock'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
      IF EXISTS(SELECT FROM public.tasks x WHERE x.organization_id=o AND x.education_level=l AND x.is_deleted) THEN RAISE EXCEPTION 'Partial delete'; END IF;
      RAISE SQLSTATE 'ZX003';
    EXCEPTION WHEN SQLSTATE 'ZX003' THEN NULL; END;
    IF public.education_teacher_manage_package(o,a,l,change)->>'tasks'<>'4' THEN RAISE EXCEPTION 'Class delete'; END IF;
    RAISE SQLSTATE 'ZX002';
   EXCEPTION WHEN SQLSTATE 'ZX002' THEN NULL; END;
   j:=public.education_teacher_homework_package_create(o,a,l,p);
   RESET ROLE;
   IF j->>'createdCount'<>'7' OR j->>'studentCount'<>'1' OR (SELECT count(*) FROM public.tasks WHERE organization_id=o AND education_level=l AND student_id=sid)<>7 OR EXISTS(SELECT 1 FROM public.tasks WHERE organization_id=o AND education_level=l AND student_id=other||'-s') THEN RAISE EXCEPTION 'Package roster mismatch %',j; END IF;
   BEGIN PERFORM public.education_teacher_homework_package_create(o,a,CASE WHEN l='MIDDLE_SCHOOL' THEN 'HIGH_SCHOOL' ELSE 'MIDDLE_SCHOOL' END::public.education_level,p);RAISE EXCEPTION 'Wrong school package accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN
    change:=jsonb_build_object('operation','REPLACE','packageId',key,'oldTitle','Homework package','oldStart',today,'oldDue',today+2,
      'parts',jsonb_set(jsonb_set(jsonb_set(parts,'{0,endPage}','3'),'{4,amount}','31'),'{3,testSelections}',jsonb_build_array(parts->3->'testSelections'->0)));
    BEGIN
     PERFORM public.education_package_targets(o,a,l,jsonb_set(change,'{parts,0,endPage}','7'));
     RAISE EXCEPTION 'Overlap accepted';
    EXCEPTION WHEN SQLSTATE '22023' OR SQLSTATE 'PT409' THEN NULL; END;
    j:=public.education_package_targets(o,a,l,change);
    IF j->>'createdCount'<>'7' OR NOT EXISTS(SELECT FROM public.tasks x WHERE x.organization_id=o AND x.student_id=sid AND NOT x.is_deleted AND x.target_question_count=31)
    OR NOT EXISTS(SELECT FROM public.tasks x WHERE x.organization_id=o AND x.student_id=sid AND NOT x.is_deleted AND x.end_page=3)
    OR (SELECT count(*) FROM public.task_tests x WHERE x.organization_id=o AND x.student_id=sid AND x.inactive_at IS NULL)<>1 THEN RAISE EXCEPTION 'Targets mismatch'; END IF;
    RAISE SQLSTATE 'ZX002';
   EXCEPTION WHEN SQLSTATE 'ZX002' THEN NULL; END;
   change:=jsonb_build_object('operation','EDIT','packageId',key,'oldTitle','Homework package','oldStart',today,'oldDue',today+2,'title','Updated','taskDate',today+1,'dueDate',today+3);
   BEGIN
    PERFORM public.education_teacher_manage_package(o,a,l,change);
    IF EXISTS(SELECT FROM public.tasks x JOIN education_private.homework_package_items i ON i.task_id=x.id WHERE i.package_id=key AND (x.title NOT LIKE 'Updated%' OR x.task_date<>today+1 OR x.due_date<>today+3)) THEN RAISE EXCEPTION 'Incomplete edit'; END IF;
    BEGIN PERFORM public.education_teacher_manage_package(o,a,l,change); RAISE EXCEPTION 'Stale edit'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
    PERFORM public.education_teacher_manage_package(o,a,l,change||jsonb_build_object('operation','DELETE','oldTitle','Updated','oldStart',today+1,'oldDue',today+3));
    IF EXISTS(SELECT FROM public.tasks x JOIN education_private.homework_package_items i ON i.task_id=x.id WHERE i.package_id=key AND NOT x.is_deleted) THEN RAISE EXCEPTION 'Incomplete delete'; END IF;
    RAISE SQLSTATE 'ZX002';
   EXCEPTION WHEN SQLSTATE 'ZX002' THEN NULL; END;
   IF (public.education_teacher_homework_package_create(o,a,l,p)->>'replayed')<>'true' THEN RAISE EXCEPTION 'Package retry'; END IF;
   BEGIN PERFORM public.education_teacher_homework_package_create(o,a,l,p||jsonb_build_object('title','Changed'));RAISE EXCEPTION 'Changed replay accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   IF NOT EXISTS(SELECT 1 FROM public.tasks t1 JOIN education_private.homework_package_items i ON i.task_id=t1.id WHERE i.organization_id=o AND i.education_level=l AND i.package_id=key AND i.position=3 AND t1.resource_topic_id=topic AND t1.start_page=10 AND t1.end_page=12) THEN RAISE EXCEPTION 'Topic relation lost'; END IF;
   SET LOCAL ROLE service_role;
   j:=public.education_teacher_homework_preview(o,a,l);
   RESET ROLE;
   IF j->>'packageCount'<>'1' OR j->'packages'->0->>'percent'<>'0' OR j->'packages'->0->>'canApprove'<>'false' THEN RAISE EXCEPTION 'Teacher package initial state %',j; END IF;
   j:=public.education_student_portal_snapshot(o,other,l);
   IF j->>'packageCount'<>'0' THEN RAISE EXCEPTION 'Other pupil package leaked'; END IF;
   SELECT task_id INTO taskid FROM education_private.homework_package_items WHERE organization_id=o AND education_level=l AND package_id=key AND position=1;
   j:=public.education_teacher_homework_management(o,a,l,taskid);
   IF j->>'canEdit'<>'false' OR j->>'canDelete'<>'false' THEN RAISE EXCEPTION 'Package child editable'; END IF;
   BEGIN PERFORM public.education_teacher_homework_package_approve(o,a,l,jsonb_build_object('packageId',key,'studentId',sid));RAISE EXCEPTION 'Incomplete approved'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   BEGIN PERFORM public.education_teacher_homework_package_approve(o,a,l,jsonb_build_object('packageId',key,'studentId',other||'-s'));RAISE EXCEPTION 'Other student approved'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   p:=jsonb_build_object('requestId',gen_random_uuid(),'operation','TASK','taskId',taskid,'resourceId',NULL,'questions',0,'minutes',0,'startPage',1,'endPage',2,'notes','','entry',NULL);
   BEGIN PERFORM public.education_student_portal_write(o,other,l,p);RAISE EXCEPTION 'Other student submitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   PERFORM public.education_student_portal_write(o,u,l,p);
   -- A retry reuses the receipt. A different request must not count the same pages twice.
   IF public.education_student_portal_write(o,u,l,p)->>'replayed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Page retry lost (%)',l; END IF;
   BEGIN
    PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid()));
    RAISE EXCEPTION 'Overlapping pages accepted (%)',l;
   EXCEPTION
    WHEN unique_violation THEN
     IF l <> 'MIDDLE_SCHOOL' OR SQLERRM <> 'LGS_PAGE_OVERLAP' THEN RAISE; END IF;
    WHEN SQLSTATE 'PT409' THEN
     IF l <> 'HIGH_SCHOOL' OR SQLERRM <> 'PAGE_OVERLAP' THEN RAISE; END IF;
   END;
   j:=public.education_student_portal_snapshot(o,u,l);
   IF j->'packages'->0->'parts'->0->>'percent'<>'50' OR j->'packages'->0->>'percent'<>'7' THEN RAISE EXCEPTION 'Repeated page progress %',j->'packages'; END IF;
   PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid(),'startPage',3,'endPage',4));
   FOR pos IN 2..3 LOOP
    SELECT i.task_id INTO taskid FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.package_id=key AND i.position=pos;
    PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid(),'taskId',taskid,'startPage',CASE WHEN pos=2 THEN 6 ELSE 10 END,'endPage',CASE WHEN pos=2 THEN 8 ELSE 12 END));
   END LOOP;
   SELECT i.task_id INTO taskid FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.package_id=key AND i.position=4;
   SELECT id INTO testid FROM public.task_tests WHERE organization_id=o AND education_level=l AND task_id=taskid AND resource_test_id=test1;
   p:=p||jsonb_build_object('requestId',gen_random_uuid(),'operation','TEST','taskId',taskid,'startPage',NULL,'endPage',NULL,'entry',jsonb_build_object('taskTestId',testid,'expectedRevision',0,'correct',8,'incorrect',2,'blank',2));
   PERFORM public.education_student_portal_write(o,u,l,p);
   j:=public.education_student_portal_snapshot(o,u,l);
   IF j->'packages'->0->'parts'->3->>'percent'<>'50' THEN RAISE EXCEPTION 'Test percent'; END IF;
   SELECT id INTO testid FROM public.task_tests WHERE organization_id=o AND education_level=l AND task_id=taskid AND resource_test_id=test2;
   PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid(),'entry',jsonb_build_object('taskTestId',testid,'expectedRevision',0,'correct',7,'incorrect',3,'blank',0)));
   FOR pos IN 5..7 LOOP
    SELECT i.task_id INTO taskid FROM education_private.homework_package_items i WHERE i.organization_id=o AND i.education_level=l AND i.package_id=key AND i.position=pos;
    p:=p||jsonb_build_object('requestId',gen_random_uuid(),'operation','TASK','taskId',taskid,'questions',CASE WHEN pos=5 THEN 10 ELSE 0 END,'minutes',CASE WHEN pos=6 THEN 15 ELSE 0 END,'entry',NULL);
    PERFORM public.education_student_portal_write(o,u,l,p);
    IF pos<>7 THEN
     j:=public.education_student_portal_snapshot(o,u,l);
     IF j->'packages'->0->'parts'->(pos-1)->>'percent'<>'50' THEN RAISE EXCEPTION 'Numeric progress'; END IF;
     PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid()));
    END IF;
   END LOOP;
   j:=public.education_teacher_homework_preview(o,a,l);
   IF j->'packages'->0->>'percent'<>'100' OR j->'packages'->0->>'canApprove'<>'true' THEN RAISE EXCEPTION 'Complete package not eligible %',j->'packages'; END IF;
   SET LOCAL ROLE service_role;
   BEGIN PERFORM public.education_teacher_manage_package(o,a,l,change||'{"operation":"DELETE"}'::jsonb); RAISE EXCEPTION 'Completed package deleted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   j:=public.education_teacher_homework_package_approve(o,a,l,jsonb_build_object('packageId',key,'studentId',sid));
   RESET ROLE;
   IF j->>'approvedCount'<>'7' THEN RAISE EXCEPTION 'Package approve'; END IF;
   j:=public.education_student_portal_snapshot(o,u,l);
   IF j->'packages'->0->>'verified'<>'true' OR EXISTS(SELECT 1 FROM public.tasks WHERE organization_id=o AND education_level=l AND student_id=sid AND verification_status<>'VERIFIED') THEN RAISE EXCEPTION 'Approval state not propagated'; END IF;
   IF public.education_teacher_homework_package_approve(o,a,l,jsonb_build_object('packageId',key,'studentId',sid))->>'approvedCount'<>'0' THEN RAISE EXCEPTION 'Approval retry'; END IF;
   BEGIN PERFORM public.education_student_portal_write(o,u,l,p||jsonb_build_object('requestId',gen_random_uuid()));RAISE EXCEPTION 'Approved component submitted again'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   -- An individual package can combine a separate page range and a duration goal.
   target:=target||jsonb_build_object('recipientType','STUDENT','recipientId',sid);
   j:=public.education_teacher_homework_package_create(o,a,l,jsonb_build_object('requestId',gen_random_uuid(),'target',target,'studentIds',jsonb_build_array(sid),'title','Individual','taskDate',today,'dueDate',today+1,'parts',jsonb_build_array(jsonb_build_object('kind','PAGE','resourceId',b,'startPage',35,'endPage',36),jsonb_build_object('kind','MINUTES','amount',10))));
   IF j->>'createdCount'<>'2' THEN RAISE EXCEPTION 'Individual mixed package'; END IF;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic package assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END;
$test$;
