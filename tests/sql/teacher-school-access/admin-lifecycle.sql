DO $test$
DECLARE o text:='edu-lifecycle-'||gen_random_uuid(); a text:=o||'-admin'; lim text:=o||'-limited'; u text:=o||'-student'; t text:=o||'-teacher'; l public.education_level:='MIDDLE_SCHOOL'; h public.education_level:='HIGH_SCHOOL';
 sm text:=o||'-mid'; sh text:=o||'-high'; cm text:=o||'-class-m'; ch text:=o||'-class-h'; tm text:=o||'-teacher-m'; subm text:=o||'-sub-m'; subh text:=o||'-sub-h'; book text:=o||'-book';
 oldpw text:='pbkdf2$120000$'||repeat('a',32)||'$'||repeat('a',64); newpw text:='pbkdf2$120000$'||repeat('b',32)||'$'||repeat('b',64); finalpw text:='pbkdf2$120000$'||repeat('c',32)||'$'||repeat('c',64); fp text:=repeat('d',64); sid uuid:=gen_random_uuid(); sid2 uuid:=gen_random_uuid(); sid3 uuid:=gen_random_uuid(); tid uuid:=gen_random_uuid(); p jsonb; j jsonb; version text; today date:=current_date; task text:=o||'-task';
BEGIN
 IF has_function_privilege('anon','public.education_admin_lifecycle_directory(text,text,public.education_level,text)','execute') OR has_function_privilege('authenticated','public.education_admin_lifecycle_mutate(text,text,public.education_level,jsonb)','execute')
 OR has_function_privilege('anon','public.education_portal_session_verify(text,uuid)','execute') OR has_function_privilege('authenticated','public.education_portal_session_issue(text,text,uuid,timestamptz)','execute')
 OR NOT has_function_privilege('service_role','public.education_admin_lifecycle_mutate(text,text,public.education_level,jsonb)','execute') THEN RAISE EXCEPTION 'Unsafe privileges'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic Lifecycle',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(a,o,a||'@example.invalid','Admin','ADMIN'),(lim,o,lim||'@example.invalid','Limited','ADMIN'),(u,o,u||'@example.invalid','Pupil','STUDENT'),(t,o,t||'@example.invalid','Teacher','TEACHER');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,a,l),(o,a,h),(o,lim,l),(o,u,l) ON CONFLICT DO NOTHING;
  INSERT INTO public.auth_credentials(user_id,password_hash,must_change_password) VALUES(u,oldpw,false),(t,oldpw,false);
  INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES(subm,o,l,'Math','MAT'),(subh,o,h,'Math','MAT');
  INSERT INTO public.classes(id,organization_id,education_level,name,grade_level,academic_year) VALUES(cm,o,l,'8-A',8,'2026-2027'),(ch,o,h,'9-A',9,'2026-2027');
  INSERT INTO public.students(id,organization_id,education_level,user_id,class_id,student_number) VALUES(sm,o,l,u,cm,'12');
  INSERT INTO public.teachers(id,organization_id,education_level,user_id,branch_subject_id) VALUES(tm,o,l,t,subm);
  INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id) VALUES(o||'-tc',o,l,tm,cm,subm);
  INSERT INTO public.teacher_student_relations(id,organization_id,education_level,teacher_id,student_id,relation_type) VALUES(o||'-ts',o,l,tm,sm,'PRIVATE_TUTOR');
  INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page) VALUES(book,o,l,8,subm,'Book',100,1,100);
  INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by) VALUES(o||'-cr',o,l,cm,book,a);
  INSERT INTO public.teacher_resource_assignments(id,organization_id,education_level,teacher_id,resource_id,assigned_by) VALUES(o||'-tr',o,l,tm,book,a);
  INSERT INTO public.student_resource_assignments(id,organization_id,education_level,student_id,resource_id,teacher_id,assigned_by,status) VALUES(o||'-sr',o,l,sm,book,tm,a,'ACTIVE');
  INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,title,task_date,due_date,task_type,status,verification_status) VALUES(task,o,l,sm,tm,subm,'Historical task',today,today,'FREE_TASK','PLANNED','PENDING');
  INSERT INTO public.study_records(id,organization_id,education_level,student_id,subject_id,task_id,studied_on,actual_question_count,duration_minutes) VALUES(o||'-study',o,l,sm,subm,task,today,1,2);
  SET LOCAL ROLE service_role;
  IF NOT public.education_portal_session_issue(u,oldpw,sid,now()+interval '1 hour') THEN RAISE EXCEPTION 'Session issue';END IF;
  IF NOT public.education_portal_session_verify(u,sid) OR public.education_portal_session_verify(t,sid) THEN RAISE EXCEPTION 'Session scope';END IF;
  j:=public.education_admin_lifecycle_directory(o,a,l,'STUDENTS');
  IF j->>'entryCount'<>'1' OR j->>'destinationCount'<>'2' OR NOT (j->'entries'->0->'operations' ? 'TRANSFER_STUDENT') THEN RAISE EXCEPTION 'Student directory %',j;END IF;
  version:=j->'entries'->0->>'version';
  p:=jsonb_build_object('requestId',gen_random_uuid(),'entityId',sm,'expectedVersion',version,'operation','RESET_STUDENT_PASSWORD','passwordHash',newpw,'credentialFingerprint',fp);
  j:=public.education_admin_lifecycle_mutate(o,a,l,p);
  IF public.education_portal_session_verify(u,sid) OR public.education_portal_session_issue(u,oldpw,sid2,now()+interval '1 hour') OR public.education_portal_session_change_password(u,sid,newpw,finalpw) THEN RAISE EXCEPTION 'Old credential/session retained';END IF;
  IF NOT public.education_portal_session_issue(u,newpw,sid2,now()+interval '1 hour') THEN RAISE EXCEPTION 'New session issue failed';END IF;
  IF NOT public.education_portal_session_change_password(u,sid2,newpw,finalpw) THEN RAISE EXCEPTION 'New session password change failed';END IF;
  IF NOT public.education_portal_session_verify(u,sid2) THEN RAISE EXCEPTION 'New session verification failed';END IF;
  j:=public.education_admin_lifecycle_mutate(o,a,l,p);IF j->>'replayed'<>'true' THEN RAISE EXCEPTION 'Reset not idempotent';END IF;
  BEGIN PERFORM public.education_admin_lifecycle_mutate(o,a,l,p||jsonb_build_object('credentialFingerprint',repeat('e',64)));RAISE EXCEPTION 'Changed password receipt';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
  j:=public.education_admin_lifecycle_directory(o,a,l,'CLASSES');
  IF jsonb_array_length(j->'entries'->0->'operations')<>0 THEN RAISE EXCEPTION 'Occupied class archive offered'; END IF;
  BEGIN PERFORM public.education_admin_lifecycle_mutate(o,a,l,jsonb_build_object('requestId',gen_random_uuid(),'entityId',cm,'expectedVersion',j->'entries'->0->>'version','operation','ARCHIVE_CLASS'));RAISE EXCEPTION 'Occupied class archived';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
  j:=public.education_admin_lifecycle_directory(o,a,l,'STUDENTS');version:=j->'entries'->0->>'version';
  p:=jsonb_build_object('requestId',gen_random_uuid(),'entityId',sm,'expectedVersion',version,'operation','TRANSFER_STUDENT','targetLevel',h,'targetClassId',ch,'studentNumber','12');
  BEGIN PERFORM public.education_admin_lifecycle_mutate(o,lim,l,p);RAISE EXCEPTION 'Limited transfer';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
  BEGIN PERFORM public.education_admin_lifecycle_mutate(o,a,l,p||jsonb_build_object('targetClassId',cm));RAISE EXCEPTION 'Cross-school destination';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
  j:=public.education_admin_lifecycle_mutate(o,a,l,p);sh:=j->>'newStudentId';
  IF sh IS NULL OR sh=sm OR public.education_portal_session_verify(u,sid2) THEN RAISE EXCEPTION 'Transfer not isolated';END IF;
  j:=public.education_student_portal_snapshot(o,u,NULL);IF j->>'educationLevel'<>'HIGH_SCHOOL' OR j->>'studentId'<>sh OR j->>'taskCount'<>'0' OR j->>'resourceCount'<>'0' THEN RAISE EXCEPTION 'Transferred portal %',j;END IF;
  RESET ROLE;
  IF NOT EXISTS(SELECT 1 FROM public.tasks WHERE id=task AND student_id=sm AND education_level=l AND NOT is_deleted)
  OR NOT EXISTS(SELECT 1 FROM public.study_records WHERE id=o||'-study' AND student_id=sm AND education_level=l AND NOT is_deleted)
  OR EXISTS(SELECT 1 FROM public.student_class_memberships WHERE student_id=sm AND left_at IS NULL)
  OR NOT EXISTS(SELECT 1 FROM public.student_class_memberships WHERE student_id=sh AND class_id=ch AND left_at IS NULL)
  OR EXISTS(SELECT 1 FROM public.teacher_student_relations WHERE student_id=sm AND is_active)
  OR EXISTS(SELECT 1 FROM public.student_resource_assignments WHERE student_id=sm AND is_active) THEN RAISE EXCEPTION 'Transfer history or relations';END IF;
  -- A legacy double assignment is repaired explicitly, keeping high school and the old middle-school history.
  INSERT INTO public.students(id,organization_id,education_level,user_id,class_id) VALUES(o||'-dup',o,l,u,cm);
  UPDATE public.user_education_level_access SET revoked_at=NULL WHERE organization_id=o AND user_id=u AND education_level=l;
  j:=public.education_admin_lifecycle_directory(o,a,h,'STUDENTS');version:=j->'entries'->0->>'version';
  IF NOT (j->'entries'->0->'operations' ? 'RESOLVE_STUDENT_LEVEL') THEN RAISE EXCEPTION 'Conflict repair not offered';END IF;
  PERFORM public.education_admin_lifecycle_mutate(o,a,h,jsonb_build_object('requestId',gen_random_uuid(),'entityId',sh,'expectedVersion',version,'operation','RESOLVE_STUDENT_LEVEL'));
  IF EXISTS(SELECT 1 FROM public.students WHERE id=o||'-dup' AND is_active) THEN RAISE EXCEPTION 'Conflict retained';END IF;
  j:=public.education_admin_lifecycle_directory(o,a,l,'CLASSES');version:=j->'entries'->0->>'version';
  PERFORM public.education_admin_lifecycle_mutate(o,a,l,jsonb_build_object('requestId',gen_random_uuid(),'entityId',cm,'expectedVersion',version,'operation','ARCHIVE_CLASS'));
  IF EXISTS(SELECT 1 FROM public.classes WHERE id=cm AND is_active) OR EXISTS(SELECT 1 FROM public.teacher_class_relations WHERE class_id=cm AND is_active) OR EXISTS(SELECT 1 FROM public.class_resource_assignments WHERE class_id=cm AND is_active) THEN RAISE EXCEPTION 'Archive access retained';END IF;
  j:=public.education_admin_lifecycle_directory(o,a,l,'CLASSES');
  PERFORM public.education_admin_lifecycle_mutate(o,a,l,jsonb_build_object('requestId',gen_random_uuid(),'entityId',cm,'expectedVersion',j->'entries'->0->>'version','operation','RESTORE_CLASS'));
  IF NOT EXISTS(SELECT 1 FROM public.classes WHERE id=cm AND is_active) OR EXISTS(SELECT 1 FROM public.teacher_class_relations WHERE class_id=cm AND is_active) THEN RAISE EXCEPTION 'Restore revived relations';END IF;
  j:=public.education_admin_school_student_directory(o,a,h);
  PERFORM public.education_admin_school_student_mutate(o,a,h,jsonb_build_object('requestId',gen_random_uuid(),'studentId',sh,'expectedVersion',j->'students'->0->'edit'->>'version','operation','DEACTIVATE_STUDENT'));
  j:=public.education_admin_lifecycle_directory(o,a,h,'STUDENTS');
  p:=jsonb_build_object('requestId',gen_random_uuid(),'entityId',sh,'expectedVersion',j->'entries'->0->>'version','operation','REACTIVATE_STUDENT','targetLevel',h,'targetClassId',ch,'studentNumber','12','passwordHash',newpw,'credentialFingerprint',fp);
  PERFORM public.education_admin_lifecycle_mutate(o,a,h,p);
  IF NOT EXISTS(SELECT 1 FROM public.students WHERE id=sh AND is_active) OR (SELECT count(*) FROM public.student_class_memberships WHERE student_id=sh AND left_at IS NULL)<>1 OR NOT EXISTS(SELECT 1 FROM public.auth_credentials WHERE user_id=u AND must_change_password AND password_hash=newpw) THEN RAISE EXCEPTION 'Reactivation failed';END IF;
  IF NOT public.education_portal_session_issue(t,oldpw,tid,now()+interval '1 hour') THEN RAISE EXCEPTION 'Teacher login';END IF;
  j:=public.education_admin_lifecycle_directory(o,a,l,'TEACHERS');
  p:=jsonb_build_object('requestId',gen_random_uuid(),'entityId',t,'expectedVersion',j->'entries'->0->>'version','operation','RESET_TEACHER_PASSWORD','passwordHash',newpw,'credentialFingerprint',fp);
  BEGIN PERFORM public.education_admin_lifecycle_mutate(o,lim,l,p);RAISE EXCEPTION 'Limited teacher reset';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
  PERFORM public.education_admin_lifecycle_mutate(o,a,l,p);
  IF public.education_portal_session_verify(t,tid) THEN RAISE EXCEPTION 'Old teacher session retained';END IF;
  PERFORM public.education_admin_school_record_mutate(o,a,l,jsonb_build_object('requestId',gen_random_uuid(),'operation','DEACTIVATE_TEACHER','teacherUserId',t,'expectedEmail',t||'@example.invalid'));
  j:=public.education_admin_lifecycle_directory(o,a,l,'TEACHERS');
  PERFORM public.education_admin_lifecycle_mutate(o,a,l,jsonb_build_object('requestId',gen_random_uuid(),'entityId',t,'expectedVersion',j->'entries'->0->>'version','operation','REACTIVATE_TEACHER','passwordHash',finalpw,'credentialFingerprint',fp));
  IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=t AND is_active) OR EXISTS(SELECT 1 FROM public.teachers WHERE user_id=t AND is_active) OR EXISTS(SELECT 1 FROM public.teacher_resource_assignments WHERE teacher_id=tm AND is_active) THEN RAISE EXCEPTION 'Teacher reactivation restored authority';END IF;
  IF NOT public.education_portal_session_issue(t,finalpw,sid3,now()+interval '1 hour') THEN RAISE EXCEPTION 'Logout session issue';END IF;
  IF NOT public.education_portal_session_revoke(t,sid3) THEN RAISE EXCEPTION 'Logout revoke';END IF;
  IF public.education_portal_session_verify(t,sid3) THEN RAISE EXCEPTION 'Logout verify';END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic lifecycle assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END $test$;
