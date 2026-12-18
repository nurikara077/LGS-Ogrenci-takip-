DO $test$
DECLARE
 o text:='edu-notification-'||gen_random_uuid()::text; a text:=o||'-teacher'; admin_id text:=o||'-admin'; l public.education_level;
 k text; c text; subj text; t text; s text; u text; j jsonb; input jsonb; announce jsonb; task_id text; notice_id text; high_id text;
 today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
 IF has_function_privilege('anon','public.education_school_notifications_list(text,text,public.education_level)','execute')
  OR has_function_privilege('authenticated','public.education_school_announcement_send(text,text,public.education_level,jsonb)','execute')
  OR NOT has_function_privilege('service_role','public.education_school_notifications_mark(text,text,public.education_level,text)','execute') THEN RAISE EXCEPTION 'Unsafe grants'; END IF;
 BEGIN
  INSERT INTO public.organizations(id,name,code) VALUES(o,'Synthetic notification checks',o);
  INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES
   (a,o,a||'@example.invalid','Teacher','TEACHER'),(admin_id,o,admin_id||'@example.invalid','Admin','ADMIN');
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,admin_id,'MIDDLE_SCHOOL'),(o,admin_id,'HIGH_SCHOOL') ON CONFLICT DO NOTHING;
  INSERT INTO public.notifications(id,organization_id,user_id,type,title,message) VALUES(o||'-legacy',o,a,'ANNOUNCEMENT','Legacy unknown','Do not infer');
  FOREACH l IN ARRAY ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[] LOOP
   k:=CASE WHEN l='MIDDLE_SCHOOL' THEN 'm' ELSE 'h' END;
   c:=o||'-class'||k; subj:=o||'-sub'||k;t:=o||'-profile'||k;s:=o||'-pupil'||k;u:=o||'-user'||k;
   INSERT INTO public.users(id,organization_id,email,display_name,role) VALUES(u,o,u||'@example.invalid','Pupil '||k,'STUDENT');
   INSERT INTO public.user_education_level_access(organization_id,user_id,education_level) VALUES(o,u,l) ON CONFLICT DO NOTHING;
   INSERT INTO public.subjects(id,organization_id,name,code,education_level) VALUES(subj,o,'Subject '||k,k,l);
   INSERT INTO public.classes(id,organization_id,name,grade_level,academic_year,education_level) VALUES(c,o,'Class '||k,CASE WHEN k='m' THEN 8 ELSE 9 END,'2026-2027',l);
   INSERT INTO public.students(id,organization_id,user_id,class_id,education_level) VALUES(s,o,u,c,l);
   INSERT INTO public.teachers(id,organization_id,user_id,branch_subject_id,education_level) VALUES(t,o,a,subj,l);
   INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id) VALUES(o||'-relation'||k,o,l,t,c,subj);
   input:=jsonb_build_object('requestId',gen_random_uuid(),'studentId',s,'teacherId',t,'subjectId',subj,'taskType','FREE_TASK','title','Synthetic exercise','taskDate',today,'dueDate',today+2,'targetQuestions',NULL,'targetMinutes',NULL);
   j:=public.education_teacher_homework_create(o,a,l,input);task_id:=j->>'id';
   PERFORM public.education_teacher_homework_create(o,a,l,input);
   -- New student portal requires exactly one active school grant. The legacy
   -- account trigger may grant middle school to the new high-school fixture.
   IF EXISTS(SELECT 1 FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=u AND g.education_level<>l AND g.revoked_at IS NULL) THEN
     BEGIN PERFORM public.education_school_notifications_list(o,u,l);
       RAISE EXCEPTION 'Ambiguous student grant accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
     UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=u AND education_level<>l AND revoked_at IS NULL;
   END IF;
   j:=public.education_school_notifications_list(o,u,l);
   IF j->>'notificationCount'<>'1' OR j->>'unreadCount'<>'1' OR j->'notifications'->0->>'type'<>'NEW_TASK' THEN RAISE EXCEPTION 'New task notification %',j; END IF;
   notice_id:=j->'notifications'->0->>'id';
   IF NOT EXISTS(SELECT 1 FROM public.notifications WHERE id=notice_id AND education_level=l AND related_task_id=task_id AND related_student_id=s) THEN RAISE EXCEPTION 'Missing provenance'; END IF;
   UPDATE public.tasks SET is_completed=true,status='COMPLETED',student_completed_at=now() WHERE id=task_id;
   PERFORM public.education_teacher_homework_approval(o,a,l,task_id,'PENDING',true);
   j:=public.education_school_notifications_list(o,u,l);
   IF j->>'notificationCount'<>'2' OR j->>'unreadCount'<>'2' THEN RAISE EXCEPTION 'Approval notification %',j; END IF;
   j:=public.education_school_notifications_mark(o,u,l,notice_id);
   IF j->>'updatedCount'<>'1' THEN RAISE EXCEPTION 'Mark one %',j; END IF;
   j:=public.education_school_notifications_mark(o,u,l,notice_id);
   IF j->>'updatedCount'<>'0' THEN RAISE EXCEPTION 'Idempotent mark %',j; END IF;
   BEGIN PERFORM public.education_school_notifications_mark(o,a,l,notice_id);
      RAISE EXCEPTION 'Other user mark accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   j:=public.education_school_announcement_preview(o,admin_id,l,'TEACHER');
   IF j->>'recipientCount'<>'1' THEN RAISE EXCEPTION 'Announcement audience %',j; END IF;
   announce:=jsonb_build_object('requestId',gen_random_uuid(),'audience','TEACHER','recipientCount',1,'rosterToken',j->>'rosterToken','title','Synthetic notice','message','Synthetic message');
   BEGIN PERFORM public.education_school_announcement_send(o,a,l,announce);
      RAISE EXCEPTION 'Teacher can send'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.education_school_announcement_send(o,admin_id,l,jsonb_set(announce,'{rosterToken}',to_jsonb(repeat('a',64))));
      RAISE EXCEPTION 'Stale preview accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   j:=public.education_school_announcement_send(o,admin_id,l,announce);
   IF j->>'sentCount'<>'1' OR j->>'replayed'<>'false' THEN RAISE EXCEPTION 'Send %',j; END IF;
   j:=public.education_school_announcement_send(o,admin_id,l,announce);
   IF j->>'replayed'<>'true' THEN RAISE EXCEPTION 'Replay %',j; END IF;
   BEGIN PERFORM public.education_school_announcement_send(o,admin_id,l,announce||jsonb_build_object('message','Changed'));
      RAISE EXCEPTION 'Changed receipt accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,type,title,message)
    VALUES(o||'-unrelated-'||k,o,a,l,o||'-not-assigned','STUDY_RECORD_ENTERED','Hidden student','Must not be visible');
   j:=public.education_school_notifications_list(o,a,l);
   IF j->>'notificationCount'<>'1' OR j->>'unreadCount'<>'1' THEN RAISE EXCEPTION 'Scoped teacher list %',j; END IF;
   IF l='HIGH_SCHOOL' THEN high_id:=j->'notifications'->0->>'id'; END IF;
  END LOOP;
  BEGIN PERFORM public.education_school_notifications_list(o||'-different-tenant',a,'HIGH_SCHOOL');
    RAISE EXCEPTION 'Cross-tenant list accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.education_school_notifications_mark(o,a,'MIDDLE_SCHOOL',high_id);
    RAISE EXCEPTION 'Cross-school mark accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  j:=public.education_school_notifications_mark(o,a,'MIDDLE_SCHOOL',NULL);
  IF j->>'updatedCount'<>'1' THEN RAISE EXCEPTION 'Bulk mark %',j; END IF;
  j:=public.education_school_notifications_list(o,a,'HIGH_SCHOOL');
  IF j->>'unreadCount'<>'1' THEN RAISE EXCEPTION 'Other school marked read %',j; END IF;
  IF (SELECT is_read FROM public.notifications WHERE id=o||'-legacy') THEN RAISE EXCEPTION 'Legacy notification changed'; END IF;
  UPDATE public.teacher_class_relations SET is_active=false WHERE id=o||'-relationh';
  BEGIN PERFORM public.education_school_notifications_list(o,a,'HIGH_SCHOOL');
    RAISE EXCEPTION 'Revoked teacher retained access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=admin_id AND education_level='HIGH_SCHOOL';
  BEGIN PERFORM public.education_school_announcement_preview(o,admin_id,'HIGH_SCHOOL','TEACHER');
    RAISE EXCEPTION 'Revoked admin retained access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='Synthetic notification assertions passed; rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END
$test$;
