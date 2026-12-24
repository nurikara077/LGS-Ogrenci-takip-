DO $test$
DECLARE
 org text:='edu-homework-'||gen_random_uuid()::text;
 actor text:=org||'-teacher';
 ms text:=org||'-mp';
 hs text:=org||'-hp';
 request_id uuid:=gen_random_uuid();
 mid_id text:='task-portal-'||request_id::text;
 high_id text;
 input jsonb;
 result jsonb;
BEGIN
 IF has_function_privilege('anon','public.education_teacher_homework_preview(text,text,public.education_level)','EXECUTE')
 OR has_function_privilege('authenticated','public.education_teacher_homework_create(text,text,public.education_level,jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','public.education_teacher_homework_approval(text,text,public.education_level,text,text,boolean)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.education_teacher_homework_create(text,text,public.education_level,jsonb)','EXECUTE') THEN
   RAISE EXCEPTION 'Incorrect homework RPC grants';
 END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES (org,'Synthetic homework',org);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES
    (actor,org,actor||'@example.invalid','Teacher','TEACHER'),
    (org||'-other',org,org||'-other@example.invalid','Other teacher','TEACHER'),
    (org||'-m',org,org||'-m@example.invalid','Middle pupil','STUDENT'),
    (org||'-h',org,org||'-h@example.invalid','High pupil','STUDENT'),
    (org||'-u',org,org||'-u@example.invalid','Unassigned pupil','STUDENT');
  INSERT INTO public.subjects(id,organization_id,name,code,education_level) VALUES
    (org||'-ms',org,'Middle','M','MIDDLE_SCHOOL'),(org||'-hs',org,'High','H','HIGH_SCHOOL'),(org||'-wrong',org,'Wrong','W','HIGH_SCHOOL');
  INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level) VALUES
    (org||'-mc',org,'8-T',8,'2026-2027','MIDDLE_SCHOOL'),(org||'-hc',org,'9-T',9,'2026-2027','HIGH_SCHOOL');
  INSERT INTO public.teachers(id,organization_id,user_id,branch_subject_id,education_level) VALUES
    (org||'-mt',org,actor,org||'-ms','MIDDLE_SCHOOL'),(org||'-ht',org,actor,org||'-hs','HIGH_SCHOOL'),
    (org||'-ot',org,org||'-other',org||'-hs','HIGH_SCHOOL');
  INSERT INTO public.students(id,organization_id,user_id,class_id,education_level) VALUES
    (ms,org,org||'-m',org||'-mc','MIDDLE_SCHOOL'),(hs,org,org||'-h',NULL,'HIGH_SCHOOL'),
    (org||'-up',org,org||'-u',org||'-hc','HIGH_SCHOOL');
  INSERT INTO public.teacher_class_relations(id,organization_id,teacher_id,class_id,subject_id,education_level)
    VALUES (org||'-mr',org,org||'-mt',org||'-mc',org||'-ms','MIDDLE_SCHOOL');
  INSERT INTO public.teacher_student_relations(id,organization_id,teacher_id,student_id,relation_type,education_level)
    VALUES (org||'-hr',org,org||'-ht',hs,'PRIVATE_TUTOR','HIGH_SCHOOL');
  input:=jsonb_build_object('requestId',request_id,'studentId',ms,'teacherId',org||'-mt','subjectId',org||'-ms',
    'taskType','FREE_TASK','title','Sentetik ödev','taskDate','2026-12-16','dueDate','2027-01-01',
    'targetQuestions',NULL,'targetMinutes',NULL);
  result:=public.education_teacher_homework_create(org,actor,'MIDDLE_SCHOOL',input);
  IF result->>'id' IS DISTINCT FROM mid_id OR result->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Creation failed'; END IF;
  result:=public.education_teacher_homework_create(org,actor,'MIDDLE_SCHOOL',input);
  IF result->>'replayed' IS DISTINCT FROM 'true' OR (SELECT count(*) FROM public.tasks WHERE id=mid_id)<>1 THEN RAISE EXCEPTION 'Idempotency failed'; END IF;
  BEGIN
    PERFORM public.education_teacher_homework_create(org,actor,'MIDDLE_SCHOOL',input||'{"title":"Changed"}'::jsonb);
    RAISE EXCEPTION 'Changed retry accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN
    PERFORM public.education_teacher_homework_create(org,actor,'HIGH_SCHOOL',input);
    RAISE EXCEPTION 'Cross-school creation accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  input:=input||jsonb_build_object('requestId',gen_random_uuid(),'studentId',hs,'teacherId',org||'-ht','subjectId',org||'-hs',
     'taskType','QUESTION_TARGET','targetQuestions',25);
  result:=public.education_teacher_homework_create(org,actor,'HIGH_SCHOOL',input);
  high_id:=result->>'id';
  IF high_id IS NULL THEN RAISE EXCEPTION 'High school creation failed'; END IF;
  BEGIN
    PERFORM public.education_teacher_homework_create(org,actor,'HIGH_SCHOOL',input||jsonb_build_object('requestId',gen_random_uuid(),'studentId',org||'-up'));
    RAISE EXCEPTION 'Unassigned student accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.education_teacher_homework_create(org,actor,'HIGH_SCHOOL',input||jsonb_build_object('requestId',gen_random_uuid(),'subjectId',org||'-wrong'));
    RAISE EXCEPTION 'Wrong subject accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.education_teacher_homework_create(org,actor,'HIGH_SCHOOL',input||jsonb_build_object('requestId',gen_random_uuid(),'teacherId',org||'-ot'));
    RAISE EXCEPTION 'Another teacher accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,task_date,task_type,title)
    VALUES (org||'-foreign-task',org,'HIGH_SCHOOL',hs,org||'-ot',org||'-hs','2026-12-16','FREE_TASK','Other teachers task');
  INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,task_date,task_type,title,is_deleted)
    VALUES (org||'-deleted',org,'HIGH_SCHOOL',hs,org||'-ht',org||'-hs','2026-12-16','FREE_TASK','Deleted',true),
           (org||'-unassigned',org,'HIGH_SCHOOL',org||'-up',org||'-ht',org||'-hs','2026-12-16','FREE_TASK','Unassigned',false);
  result:=public.education_teacher_homework_preview(org,actor,'HIGH_SCHOOL');
  IF result->>'taskCount' IS DISTINCT FROM '1' OR result->'tasks'->0->>'id' IS DISTINCT FROM high_id
    OR result->>'targetCount' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'High school list isolation failed'; END IF;
  result:=public.education_teacher_homework_preview(org,actor,'MIDDLE_SCHOOL');
  IF result->>'taskCount' IS DISTINCT FROM '1' OR result->'tasks'->0->>'id' IS DISTINCT FROM mid_id THEN RAISE EXCEPTION 'Middle school list isolation failed'; END IF;
  INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page)
    VALUES (org||'-book',org,'MIDDLE_SCHOOL',8,org||'-ms','Assigned book',30,1,30),
           (org||'-other-book',org,'MIDDLE_SCHOOL',8,org||'-ms','Unassigned book',30,1,30);
  INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by)
    VALUES (org||'-book-assignment',org,'MIDDLE_SCHOOL',org||'-mc',org||'-book',actor);
  INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,task_date,task_type,title,resource_id,start_page,end_page,is_completed,status)
    VALUES (org||'-book-task',org,'MIDDLE_SCHOOL',ms,org||'-mt',org||'-ms','2026-12-16','PAGE_TARGET','Assigned book',org||'-book',1,3,true,'COMPLETED'),
           (org||'-other-book-task',org,'MIDDLE_SCHOOL',ms,org||'-mt',org||'-ms','2026-12-16','PAGE_TARGET','Unassigned book',org||'-other-book',1,3,false,'PLANNED');
  result:=public.education_teacher_homework_preview(org,actor,'MIDDLE_SCHOOL');
  IF result->>'taskCount' IS DISTINCT FROM '2' OR NOT (result->'tasks' @> jsonb_build_array(jsonb_build_object('id',org||'-book-task','canApprove',true))) THEN
    RAISE EXCEPTION 'Assigned book visibility failed';
  END IF;
  -- Management stage now permits completed, scoped resource task approval.
  PERFORM public.education_teacher_homework_approval(org,actor,'MIDDLE_SCHOOL',org||'-book-task','PENDING',true);
  PERFORM public.education_teacher_homework_approval(org,actor,'MIDDLE_SCHOOL',org||'-book-task','VERIFIED',false);
  UPDATE public.class_resource_assignments SET is_active=false WHERE id=org||'-book-assignment';
  result:=public.education_teacher_homework_preview(org,actor,'MIDDLE_SCHOOL');
  IF result->>'taskCount' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Revoked book assignment retains visibility'; END IF;
  BEGIN
    PERFORM public.education_teacher_homework_create(org,actor,'HIGH_SCHOOL',input||jsonb_build_object('requestId',gen_random_uuid(),'targetQuestions',0));
    RAISE EXCEPTION 'Invalid question count accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  PERFORM public.education_teacher_homework_approval(org,actor,'HIGH_SCHOOL',high_id,'PENDING',true);
  IF NOT EXISTS(SELECT 1 FROM public.tasks WHERE id=high_id AND verified_by=actor AND verification_status='VERIFIED'
    AND is_completed AND student_completed_at IS NULL AND teacher_verified_at IS NOT NULL)
    THEN RAISE EXCEPTION 'Direct approval lost teacher provenance'; END IF;
  PERFORM public.education_teacher_homework_approval(org,actor,'HIGH_SCHOOL',high_id,'VERIFIED',false);
  IF NOT EXISTS(SELECT 1 FROM public.tasks WHERE id=high_id AND NOT is_completed AND status='PLANNED'
    AND student_completed_at IS NULL AND teacher_verified_at IS NULL AND verified_by IS NULL)
    THEN RAISE EXCEPTION 'Direct undo did not restore plan'; END IF;
  UPDATE public.tasks SET is_completed=true,status='COMPLETED',student_completed_at=now() WHERE id=high_id;
  result:=public.education_teacher_homework_preview(org,actor,'HIGH_SCHOOL');
  IF result->>'pendingCount' IS DISTINCT FROM '1' OR result->'tasks'->0->>'canApprove' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Pending counter failed'; END IF;
  BEGIN
    PERFORM public.education_teacher_homework_approval(org,actor,'MIDDLE_SCHOOL',high_id,'PENDING',true);
    RAISE EXCEPTION 'Cross-school approval accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  result:=public.education_teacher_homework_approval(org,actor,'HIGH_SCHOOL',high_id,'PENDING',true);
  IF result->>'verificationStatus' IS DISTINCT FROM 'VERIFIED' OR
    (SELECT count(*) FROM public.audit_logs WHERE entity_id=high_id AND action='TASK_VERIFIED')<>2 OR
    (SELECT count(*) FROM public.notifications WHERE organization_id=org AND user_id=org||'-h' AND type='TASK_COMPLETED')<>1 THEN
    RAISE EXCEPTION 'Approval audit or notification failed';
  END IF;
  BEGIN
    PERFORM public.education_teacher_homework_approval(org,actor,'HIGH_SCHOOL',high_id,'PENDING',true);
    RAISE EXCEPTION 'Stale approval accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  PERFORM public.education_teacher_homework_approval(org,actor,'HIGH_SCHOOL',high_id,'VERIFIED',false);
  IF (SELECT verification_status FROM public.tasks WHERE id=high_id) IS DISTINCT FROM 'PENDING' THEN RAISE EXCEPTION 'Undo approval failed'; END IF;
  UPDATE public.teacher_student_relations SET is_active=false WHERE id=org||'-hr';
  BEGIN
    PERFORM public.education_teacher_homework_preview(org,actor,'HIGH_SCHOOL');
    RAISE EXCEPTION 'Revoked access still reads';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.education_teacher_homework_create(org,actor,'HIGH_SCHOOL',input);
    RAISE EXCEPTION 'Revoked access still writes';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic homework assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END;
$test$;
