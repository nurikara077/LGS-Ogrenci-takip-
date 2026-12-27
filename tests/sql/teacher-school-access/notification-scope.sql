DO $test$
DECLARE
 o text:='edu-notification-'||gen_random_uuid()::text; a text:=o||'-teacher'; admin_id text:=o||'-admin'; l public.education_level;
 k text; c text; subj text; t text; s text; u text; j jsonb; input jsonb; announce jsonb; task_id text; notice_id text; high_id text; peer text; recipient text;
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
   -- Exercise the time-based producer twice without leaving the task overdue.
   BEGIN
     UPDATE public.tasks SET task_date=today-3,due_date=today-1 WHERE organization_id=o AND id=task_id;
     FOREACH recipient IN ARRAY ARRAY[u,a] LOOP
       PERFORM public.education_school_notifications_list(o,recipient,l);
       j:=public.education_school_notifications_list(o,recipient,l);
       IF (SELECT count(*) FROM jsonb_array_elements(j->'notifications') n WHERE n->>'type'='TASK_OVERDUE')<>1
         THEN RAISE EXCEPTION 'Missing or repeated overdue notification %',l; END IF;
     END LOOP;
     RAISE EXCEPTION USING ERRCODE='ZX135',MESSAGE='Rollback overdue case';
   EXCEPTION WHEN SQLSTATE 'ZX135' THEN NULL; END;
   BEGIN
     PERFORM public.education_student_portal_write(o,u,l,jsonb_build_object('operation','TASK','requestId',gen_random_uuid(),
       'taskId',task_id,'questions',0,'minutes',5,'notes','Synthetic submission'));
     j:=public.education_school_notifications_list(o,a,l);
     IF j#>>'{notifications,0,type}' IS DISTINCT FROM 'TASK_COMPLETED'
       THEN RAISE EXCEPTION 'Missing teacher submission notification %',l; END IF;
     INSERT INTO public.resources(id,organization_id,education_level,grade_level,subject_id,name,total_pages,start_page,end_page)
       VALUES(o||'-book'||k,o,l,CASE WHEN k='m' THEN 8 ELSE 9 END,subj,'Synthetic book',50,1,50);
     INSERT INTO public.class_resource_assignments(id,organization_id,education_level,class_id,resource_id,assigned_by)
       VALUES(o||'-assignment'||k,o,l,c,o||'-book'||k,a);
     PERFORM public.education_student_portal_write(o,u,l,jsonb_build_object('operation','STUDY','requestId',gen_random_uuid(),
       'resourceId',o||'-book'||k,'questions',10,'minutes',5,'notes','Synthetic study'));
     j:=public.education_school_notifications_list(o,a,l);
     IF NOT (j->'notifications' @> '[{"type":"STUDY_RECORD_ENTERED"}]'::jsonb)
       THEN RAISE EXCEPTION 'Missing teacher study notification %',l; END IF;
     RAISE EXCEPTION USING ERRCODE='ZX135',MESSAGE='Rollback submission case';
   EXCEPTION WHEN SQLSTATE 'ZX135' THEN NULL; END;
   UPDATE public.tasks SET is_completed=true,status='COMPLETED',student_completed_at=now() WHERE organization_id=o AND id=task_id;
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
   -- 135: only the active pupils of this school can receive the student announcement.
   BEGIN PERFORM public.education_school_announcement_preview(o,admin_id,l,'ADMIN');
     RAISE EXCEPTION 'Admin audience accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
   BEGIN PERFORM public.education_school_announcement_preview(o,u,l,'STUDENT');
     RAISE EXCEPTION 'Student preview accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.education_school_notifications_list(o,u,
     CASE WHEN k='m' THEN 'HIGH_SCHOOL' ELSE 'MIDDLE_SCHOOL' END::public.education_level);
     RAISE EXCEPTION 'Student can list wrong school'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;

   peer:=u||'-peer';
   INSERT INTO public.users(id,organization_id,email,display_name,role)
     VALUES(peer,o,peer||'@example.invalid','Second pupil','STUDENT');
   INSERT INTO public.user_education_level_access(organization_id,user_id,education_level)
     VALUES(o,peer,l) ON CONFLICT DO NOTHING;
   UPDATE public.user_education_level_access SET revoked_at=now()
     WHERE organization_id=o AND user_id=peer AND education_level<>l AND revoked_at IS NULL;
   INSERT INTO public.students(id,organization_id,user_id,class_id,education_level)
     VALUES(s||'-peer',o,peer,c,l);
   j:=public.education_school_announcement_preview(o,admin_id,l,'STUDENT');
   IF j->>'recipientCount' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'Wrong student audience %',l; END IF;
   announce:=jsonb_build_object('requestId',gen_random_uuid(),'audience','STUDENT','recipientCount',2,
     'rosterToken',j->>'rosterToken','title','Students '||k,'message','Student notice');
   BEGIN PERFORM public.education_school_announcement_send(o,u,l,announce);
     RAISE EXCEPTION 'Student can send'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   UPDATE public.users SET is_active=false WHERE organization_id=o AND id=peer;
   IF public.education_school_announcement_preview(o,admin_id,l,'STUDENT')->>'recipientCount' IS DISTINCT FROM '1'
     THEN RAISE EXCEPTION 'Inactive student targeted'; END IF;
   BEGIN PERFORM public.education_school_announcement_send(o,admin_id,l,announce);
     RAISE EXCEPTION 'Changed roster accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   UPDATE public.users SET is_active=true WHERE organization_id=o AND id=peer;
   j:=public.education_school_announcement_send(o,admin_id,l,announce);
   IF j->>'sentCount' IS DISTINCT FROM '2' OR
      public.education_school_announcement_send(o,admin_id,l,announce)->>'replayed' IS DISTINCT FROM 'true'
     THEN RAISE EXCEPTION 'Student announcement replay failed'; END IF;
   IF (SELECT count(*) FROM public.notifications n WHERE n.organization_id=o AND n.title='Students '||k)<>2
      OR EXISTS(SELECT FROM public.notifications n WHERE n.organization_id=o AND n.title='Students '||k
          AND (n.education_level IS DISTINCT FROM l OR n.user_id NOT IN (peer,u)))
     THEN RAISE EXCEPTION 'Announcement leaked or duplicated'; END IF;
   j:=public.education_school_notifications_list(o,peer,l);
   IF j->>'unreadCount' IS DISTINCT FROM '1' OR j#>>'{notifications,0,title}' IS DISTINCT FROM 'Students '||k
     THEN RAISE EXCEPTION 'Peer audience mismatch'; END IF;
   notice_id:=j#>>'{notifications,0,id}';
   BEGIN PERFORM public.education_school_notifications_mark(o,u,l,notice_id);
     RAISE EXCEPTION 'Peer mark accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   j:=public.education_school_notifications_mark(o,u,l,NULL);
   IF j->>'updatedCount' IS DISTINCT FROM '2'
      OR public.education_school_notifications_list(o,u,l)->>'unreadCount' IS DISTINCT FROM '0'
      OR public.education_school_notifications_list(o,peer,l)->>'unreadCount' IS DISTINCT FROM '1'
      OR public.education_school_notifications_list(o,admin_id,l)->>'notificationCount' IS DISTINCT FROM '0'
     THEN RAISE EXCEPTION 'Bulk read or admin inbox isolation failed'; END IF;
   -- A direct admin inbox entry is distinct from an announcement audience.
   INSERT INTO public.notifications(id,organization_id,user_id,education_level,type,title,message)
     VALUES(o||'-admin-note-'||k,o,admin_id,l,'ANNOUNCEMENT','Admin fixture','Read isolation');
   j:=public.education_school_notifications_list(o,admin_id,l);
   IF j->>'unreadCount' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Admin unread count'; END IF;
   BEGIN PERFORM public.education_school_notifications_mark(o,admin_id,l,notice_id);
     RAISE EXCEPTION 'Admin marked student notification'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   j:=public.education_school_notifications_mark(o,admin_id,l,NULL);
   IF j->>'updatedCount' IS DISTINCT FROM '1'
      OR public.education_school_notifications_list(o,admin_id,l)->>'unreadCount' IS DISTINCT FROM '0'
      OR public.education_school_notifications_list(o,peer,l)->>'unreadCount' IS DISTINCT FROM '1'
     THEN RAISE EXCEPTION 'Admin bulk mark leaked'; END IF;
   PERFORM public.education_school_notifications_mark(o,peer,l,notice_id);
   IF NOT EXISTS(SELECT FROM public.notifications WHERE organization_id=o AND id=notice_id AND is_read AND read_at IS NOT NULL)
     THEN RAISE EXCEPTION 'Missing read timestamp'; END IF;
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
