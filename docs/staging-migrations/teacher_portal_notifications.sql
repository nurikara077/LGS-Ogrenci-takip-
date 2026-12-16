-- Staging only; preserve unclassified historical notification rows without guessing a school.
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS education_level public.education_level;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS related_student_id text;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS related_task_id text;
CREATE INDEX IF NOT EXISTS notifications_portal_scope_idx ON public.notifications(organization_id,user_id,education_level,created_at DESC,id) WHERE education_level IS NOT NULL;

-- Existing service-only homework producers: tag only new verified events, same transaction.
CREATE OR REPLACE FUNCTION education_private.teacher_homework_create(p_org text,p_actor text,p_level public.education_level,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  task_id text := 'task-portal-' || (p_input->>'requestId')::uuid::text;
  student text := p_input->>'studentId';
  profile text := p_input->>'teacherId';
  subject text := p_input->>'subjectId';
  kind text := p_input->>'taskType';
  instruction text := nullif(btrim(p_input->>'title'),'');
  start_day date := (p_input->>'taskDate')::date;
  due_day date := (p_input->>'dueDate')::date;
  questions integer := (p_input->>'targetQuestions')::integer;
  minutes integer := (p_input->>'targetMinutes')::integer;
  created text;
BEGIN
  IF p_level IS NULL OR NOT EXISTS (SELECT 1 FROM education_private.portal_homework_targets(p_org,p_actor,p_level) x
    WHERE x.student_id=student AND x.teacher_id=profile AND x.subject_id=subject) THEN
    RAISE EXCEPTION 'Assignment access required' USING ERRCODE='42501';
  END IF;
  IF task_id IS NULL OR kind IS NULL OR kind NOT IN ('FREE_TASK','QUESTION_TARGET','DURATION_TARGET')
    OR start_day IS NULL OR due_day IS NULL OR due_day<start_day OR length(coalesce(instruction,''))>500
    OR NOT (CASE kind WHEN 'FREE_TASK' THEN instruction IS NOT NULL AND questions IS NULL AND minutes IS NULL
      WHEN 'QUESTION_TARGET' THEN coalesce(questions,0) BETWEEN 1 AND 10000 AND minutes IS NULL
      WHEN 'DURATION_TARGET' THEN coalesce(minutes,0) BETWEEN 1 AND 1440 AND questions IS NULL ELSE false END) THEN
    RAISE EXCEPTION 'Invalid homework' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,title,task_date,due_date,
    task_type,target_question_count,target_duration_minutes,status,assignment_kind,is_completed,verification_status,is_deleted)
  SELECT task_id,p_org,p_level,student,profile,subject,instruction,start_day,due_day,
    kind,questions,minutes,'PLANNED','INDIVIDUAL',false,'PENDING',false
  FROM education_private.portal_homework_targets(p_org,p_actor,p_level) x
  WHERE x.student_id=student AND x.teacher_id=profile AND x.subject_id=subject
  ON CONFLICT (id) DO NOTHING RETURNING id INTO created;
  IF created IS NULL AND NOT EXISTS (SELECT 1 FROM public.tasks t
    WHERE t.id=task_id AND t.organization_id=p_org AND t.education_level=p_level AND t.student_id=student
      AND t.teacher_id=profile AND t.subject_id=subject AND t.task_type=kind
      AND t.title IS NOT DISTINCT FROM instruction AND t.task_date=start_day AND t.due_date=due_day
      AND t.target_question_count IS NOT DISTINCT FROM questions AND t.target_duration_minutes IS NOT DISTINCT FROM minutes
      AND t.resource_id IS NULL AND t.resource_topic_id IS NULL AND t.weekly_plan_id IS NULL
      AND t.assignment_kind='INDIVIDUAL' AND NOT t.is_deleted
      AND EXISTS (SELECT 1 FROM education_private.portal_homework_targets(p_org,p_actor,p_level) x
        WHERE x.student_id=t.student_id AND x.teacher_id=t.teacher_id AND x.subject_id=t.subject_id)) THEN
    RAISE EXCEPTION 'Homework request conflict' USING ERRCODE='PT409';
  END IF;
  IF created IS NOT NULL THEN
    INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
      SELECT 'notification-'||gen_random_uuid()::text,p_org,s.user_id,p_level,s.id,task_id,'NEW_TASK','Yeni ödev','Yeni bir ödevin var.'
      FROM public.students s WHERE s.organization_id=p_org AND s.education_level=p_level AND s.id=student;
  END IF;
  RETURN jsonb_build_object('educationLevel',p_level,'id',task_id,'replayed',created IS NULL);
END;
$function$;

CREATE OR REPLACE FUNCTION education_private.teacher_homework_approval(p_org text,p_actor text,p_level public.education_level,p_task text,p_expected text,p_approved boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE desired text:=CASE WHEN p_approved THEN 'VERIFIED' ELSE 'PENDING' END;
  t public.tasks; student_user text; actor_name text; result jsonb;
BEGIN
  IF p_level IS NULL OR NOT (p_level=ANY(education_private.teacher_assignment_levels(p_org,p_actor))) THEN
    RAISE EXCEPTION 'Education access required' USING ERRCODE='42501';
  END IF;
  IF p_approved IS NULL OR p_expected IS NULL OR p_expected NOT IN ('PENDING','VERIFIED','REJECTED')
    OR p_expected=desired OR (NOT p_approved AND p_expected<>'VERIFIED') THEN RAISE EXCEPTION 'Invalid approval' USING ERRCODE='22023'; END IF;
  SELECT * INTO t FROM public.tasks x WHERE x.organization_id=p_org AND x.education_level=p_level AND x.id=p_task AND NOT x.is_deleted FOR UPDATE;
  IF NOT FOUND OR t.verification_status IS DISTINCT FROM p_expected OR NOT EXISTS (
    SELECT 1 FROM education_private.portal_visible_homework(p_org,p_actor,p_level) v WHERE v.task_id=p_task AND v.can_approve) THEN
    RAISE EXCEPTION 'Task not eligible or changed' USING ERRCODE='PT409';
  END IF;
  IF t.task_type='TEST_TARGET' THEN
    result:=education_private.assessment_rpc(p_org,p_actor,p_level,'test_homework_approval',
      jsonb_build_object('task_id',p_task,'approved',p_approved,'expected',p_expected));
    IF result->>'id' IS DISTINCT FROM p_task OR result->>'education_level' IS DISTINCT FROM p_level::text
      OR result->>'verification_status' IS DISTINCT FROM desired THEN RAISE EXCEPTION 'Invalid approval scope' USING ERRCODE='42501'; END IF;
  ELSE
    UPDATE public.tasks SET verification_status=desired,verified_by=CASE WHEN p_approved THEN p_actor ELSE NULL END,
      teacher_verified_at=CASE WHEN p_approved THEN now() ELSE NULL END,verification_note=NULL,updated_at=now()
      WHERE organization_id=p_org AND education_level=p_level AND id=p_task AND is_completed AND verification_status=p_expected AND NOT is_deleted;
    IF NOT FOUND THEN RAISE EXCEPTION 'Task changed' USING ERRCODE='PT409'; END IF;
  END IF;
  SELECT user_id INTO student_user FROM public.students WHERE id=t.student_id AND organization_id=p_org AND education_level=p_level;
  SELECT display_name INTO actor_name FROM public.users WHERE id=p_actor AND organization_id=p_org AND role='TEACHER' AND is_active;
  INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
    VALUES(p_org,p_actor,CASE WHEN p_approved THEN 'TASK_VERIFIED' ELSE 'TASK_APPROVAL_REVOKED' END,'DAILY_TASK',p_task,
      jsonb_build_object('actorName',actor_name,'actorRole','TEACHER','previousValue',jsonb_build_object('verificationStatus',p_expected),
      'newValue',jsonb_build_object('verificationStatus',desired),'note',CASE WHEN p_approved THEN 'Öğretmen ödevi onayladı.' ELSE 'Öğretmen ödev onayını geri aldı.' END));
  IF p_approved THEN INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
    VALUES('notification-'||gen_random_uuid()::text,p_org,student_user,p_level,t.student_id,p_task,'TASK_COMPLETED','Ödevin Onaylandı',actor_name||', ödevini onayladı.'); END IF;
  RETURN jsonb_build_object('educationLevel',p_level,'id',p_task,'verificationStatus',desired);
END
$$;

CREATE OR REPLACE FUNCTION education_private.teacher_assignment_create(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
 target jsonb:=p->'target'; profile text:=target->>'teacherId'; subject text:=target->>'subjectId';
 v_class text:=CASE WHEN target->>'recipientType'='CLASS' THEN target->>'recipientId' END;
 ids text[]; expected text[]; resource text:=p->>'resourceId'; kind text:=p->>'taskType';
 instruction text:=nullif(btrim(p->>'title'),''); start_day date:=(p->>'taskDate')::date; due_day date:=(p->>'dueDate')::date;
 questions integer:=(p->>'targetQuestions')::integer; minutes integer:=(p->>'targetMinutes')::integer;
 lo integer:=(p->>'startPage')::integer; hi integer:=(p->>'endPage')::integer;
 key text:=(p->>'requestId')::uuid::text; req_key text; prior public.homework_write_requests;
 batch uuid; roster jsonb; assignment jsonb; rows jsonb; output jsonb; legacy jsonb; student text; task public.tasks;
 selection_mode text:=coalesce(p->>'selectionMode','ALL');
 selected jsonb:=p->'testSelections'; book_lo integer; book_hi integer; teacher_branch text;
BEGIN
 IF key IS NULL OR l IS NULL OR kind IS NULL OR start_day IS NULL OR due_day IS NULL OR start_day>due_day
   OR length(coalesce(instruction,''))>500 OR jsonb_typeof(p->'studentIds') IS DISTINCT FROM 'array'
   OR jsonb_typeof(selected) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Geçersiz ödev' USING ERRCODE='22023'; END IF;
 SELECT array_agg(student_id ORDER BY student_id) INTO ids FROM education_private.portal_assignment_recipients(o,a,l,target);
 SELECT array_agg(v ORDER BY v) INTO expected FROM jsonb_array_elements_text(p->'studentIds') v;
 IF selection_mode NOT IN ('ALL','SELECTED') OR (selection_mode='SELECTED' AND v_class IS NULL)
   OR expected IS NULL OR cardinality(expected) NOT BETWEEN 1 AND 100
   OR cardinality(expected)<>(SELECT count(DISTINCT v) FROM unnest(expected) v)
   OR ids IS NULL OR cardinality(ids) NOT BETWEEN 1 AND 100
   OR (selection_mode='ALL' AND ids IS DISTINCT FROM expected)
   OR (selection_mode='SELECTED' AND NOT (expected<@ids)) THEN
   RAISE EXCEPTION 'Öğrenci kapsamı değişti' USING ERRCODE='42501';
 END IF;
 -- Verify whole roster, not merely the subset returned by a broken assignment.
 IF v_class IS NOT NULL AND EXISTS (SELECT 1 FROM public.students s JOIN public.users u
   ON u.id=s.user_id AND u.organization_id=o AND u.role='STUDENT' AND u.is_active
   WHERE s.organization_id=o AND s.class_id=v_class AND s.is_active AND (s.education_level<>l OR NOT s.id=ANY(ids))) THEN
   RAISE EXCEPTION 'Sınıf kapsamı değişti' USING ERRCODE='42501';
 END IF;
 -- Explicit selected mode may only narrow a verified class roster; absent mode retains full-class behavior.
 IF selection_mode='SELECTED' THEN ids:=expected; END IF;
 IF resource IS NOT NULL THEN
   SELECT b.start_page,b.end_page INTO book_lo,book_hi FROM education_private.portal_assignment_books(o,a,l,target) b WHERE b.id=resource;
   IF NOT FOUND THEN RAISE EXCEPTION 'Kaynak yetkisi yok' USING ERRCODE='42501'; END IF;
 END IF;
 IF NOT coalesce(CASE kind
   WHEN 'FREE_TASK' THEN v_class IS NOT NULL AND resource IS NULL AND instruction IS NOT NULL AND questions IS NULL AND minutes IS NULL AND lo IS NULL AND hi IS NULL AND jsonb_array_length(selected)=0
   WHEN 'QUESTION_TARGET' THEN v_class IS NOT NULL AND resource IS NULL AND questions BETWEEN 1 AND 10000 AND minutes IS NULL AND lo IS NULL AND hi IS NULL AND jsonb_array_length(selected)=0
   WHEN 'DURATION_TARGET' THEN v_class IS NOT NULL AND resource IS NULL AND minutes BETWEEN 1 AND 1440 AND questions IS NULL AND lo IS NULL AND hi IS NULL AND jsonb_array_length(selected)=0
   WHEN 'PAGE_TARGET' THEN resource IS NOT NULL AND lo>=book_lo AND hi<=book_hi AND lo>0 AND hi>=lo AND questions IS NULL AND minutes IS NULL AND jsonb_array_length(selected)=0
   WHEN 'TEST_TARGET' THEN resource IS NOT NULL AND lo IS NULL AND hi IS NULL AND questions IS NULL AND minutes IS NULL AND jsonb_array_length(selected) BETWEEN 1 AND 100
   ELSE false END,false) THEN RAISE EXCEPTION 'Geçersiz ödev hedefi' USING ERRCODE='22023'; END IF;
 -- Scoped create only: receipts are never replayed across school/actor or changed payload.
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||a||':portal-assignment:'||key,0));
 SELECT * INTO prior FROM public.homework_write_requests w WHERE w.organization_id=o AND w.actor_id=a AND w.operation='portal-assignment' AND w.request_key=key;
 IF FOUND THEN
   IF prior.education_level<>l OR prior.request_body IS DISTINCT FROM p THEN RAISE EXCEPTION 'İstek değişti' USING ERRCODE='PT409'; END IF;
   RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF v_class IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||v_class,1)); END IF;
 -- Acquire the same page-overlap locks as existing assignment creation.
 IF kind='PAGE_TARGET' THEN
   FOREACH student IN ARRAY ids LOOP
     PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(o,student,resource)::text,2));
   END LOOP;
 END IF;
 IF kind='TEST_TARGET' THEN
   -- Existing scoped assessment RPC applies catalog revision/closed-topic and test uniqueness rules.
   SELECT branch_subject_id INTO teacher_branch FROM public.teachers WHERE organization_id=o AND education_level=l AND id=profile AND user_id=a AND is_active;
   IF teacher_branch IS DISTINCT FROM subject THEN RAISE EXCEPTION 'Test ödevi için branş eşleşmesi gerekli' USING ERRCODE='42501'; END IF;
   IF EXISTS (SELECT 1 FROM jsonb_array_elements(selected) v WHERE NOT EXISTS (
     SELECT 1 FROM public.resource_tests r JOIN public.resource_topics q ON q.id=r.resource_topic_id AND q.organization_id=o AND q.education_level=l AND q.resource_id=resource
     WHERE r.organization_id=o AND r.education_level=l AND r.resource_id=resource AND r.id::text=v->>'resourceTestId' AND r.state='PUBLISHED'
       AND r.revision::text=v->>'expectedRevision')) THEN RAISE EXCEPTION 'Test kataloğu değişti' USING ERRCODE='PT409'; END IF;
   legacy:=education_private.assessment_rpc(o,a,l,'test_homework_create',jsonb_build_object('key','portal-'||key,'input',
      jsonb_build_object('classId',v_class,'studentIds',ids,'resourceId',resource,'teacherId',profile,'taskDate',start_day,
        'dueDate',due_day,'description',instruction,'testSelections',selected,'assignmentKind',
        CASE WHEN v_class IS NULL AND EXISTS(SELECT 1 FROM public.students s WHERE s.organization_id=o AND s.education_level=l AND s.id=ids[1] AND s.class_id IS NOT NULL)
          THEN 'MAKEUP' ELSE 'INDIVIDUAL' END)));
   rows:=legacy->'tasks';
   IF legacy->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'İstek çakışması' USING ERRCODE='PT409'; END IF;
 ELSE
   IF EXISTS (SELECT 1 FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.student_id=ANY(ids) AND NOT t.is_deleted
     AND ((kind='PAGE_TARGET' AND t.resource_id=resource AND t.start_page<=hi AND t.end_page>=lo)
       OR (resource IS NULL AND t.resource_id IS NULL AND t.subject_id=subject AND t.task_date=start_day AND t.task_type=kind
        AND coalesce(t.target_question_count,0)=coalesce(questions,0) AND coalesce(t.target_duration_minutes,0)=coalesce(minutes,0)
        AND coalesce(t.title,'')=coalesce(instruction,'')))) THEN RAISE EXCEPTION 'Çakışan ödev' USING ERRCODE='PT409'; END IF;
   IF v_class IS NOT NULL THEN
     req_key:='portal-'||md5(a||':'||key);
     batch:=gen_random_uuid();
     assignment:=jsonb_build_array(jsonb_build_object('subjectId',subject,'resourceId',resource,'resourceTopicId',NULL,'taskDate',start_day,'dueDate',due_day,
        'taskType',kind,'targetQuestionCount',questions,'targetDurationMinutes',minutes,'startPage',lo,'endPage',hi,'description',instruction));
     SELECT jsonb_agg(jsonb_build_object('studentId',s.id,'membershipId',m.id,'joinedAt',m.joined_at,'membershipVerificationStatus',coalesce(m.verification_status,'NEEDS_REVIEW')) ORDER BY s.id)
       INTO roster FROM public.students s LEFT JOIN public.student_class_memberships m ON m.organization_id=o AND m.class_id=v_class AND m.student_id=s.id AND m.left_at IS NULL
       WHERE s.organization_id=o AND s.education_level=l AND s.id=ANY(ids);
     INSERT INTO public.class_task_assignment_requests(organization_id,education_level,idempotency_key,request_hash,response)
       VALUES(o,l,req_key,md5(p::text),'{}');
     INSERT INTO public.class_task_assignment_batches(id,organization_id,education_level,idempotency_key,request_hash,class_id,teacher_id,subject_id,assigned_at,roster_snapshot,assignment_snapshot)
       VALUES(batch,o,l,req_key,md5(p::text),v_class,profile,subject,clock_timestamp(),roster,assignment);
   END IF;
   rows:='[]'::jsonb;
   FOREACH student IN ARRAY ids LOOP
     INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,resource_id,title,task_date,due_date,task_type,
       target_question_count,target_duration_minutes,start_page,end_page,status,assignment_kind,class_assignment_batch_id,is_completed,verification_status,is_deleted)
     VALUES('task-'||gen_random_uuid()::text,o,l,student,profile,subject,resource,instruction,start_day,due_day,kind,questions,minutes,lo,hi,'PLANNED',
       CASE WHEN batch IS NOT NULL THEN 'CLASS' ELSE 'INDIVIDUAL' END,batch,false,'PENDING',false) RETURNING * INTO task;
     rows:=rows||to_jsonb(task);
   END LOOP;
   IF v_class IS NOT NULL THEN
     UPDATE public.class_task_assignment_requests SET response=jsonb_build_object('tasks',rows,'studentCount',cardinality(ids),'createdCount',cardinality(ids),
       'replayed',false,'classId',v_class,'classAssignmentBatchId',batch,'rosterSnapshot',roster,'assignmentSnapshot',assignment)
       WHERE organization_id=o AND education_level=l AND idempotency_key=req_key;
   END IF;
 END IF;
 -- Never return an unscoped legacy result; verify actual identities and level before committing.
 IF jsonb_array_length(rows) IS DISTINCT FROM cardinality(ids)
   OR (SELECT array_agg(v->>'student_id' ORDER BY v->>'student_id') FROM jsonb_array_elements(rows) v) IS DISTINCT FROM ids
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(rows) v WHERE v->>'organization_id' IS DISTINCT FROM o
      OR v->>'education_level' IS DISTINCT FROM l::text OR v->>'teacher_id' IS DISTINCT FROM profile
      OR v->>'subject_id' IS DISTINCT FROM subject OR v->>'resource_id' IS DISTINCT FROM resource) THEN
   RAISE EXCEPTION 'Ödev kapsamı doğrulanamadı' USING ERRCODE='42501';
 END IF;
 INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
 SELECT 'notification-'||gen_random_uuid()::text,o,s.user_id,l,s.id,r->>'id','NEW_TASK','Yeni ödev','Yeni bir ödevin var.'
 FROM jsonb_array_elements(rows) r JOIN public.students s ON s.organization_id=o AND s.education_level=l AND s.id=r->>'student_id';
 output:=jsonb_build_object('educationLevel',l,'requestId',key,'studentCount',cardinality(ids),'createdCount',cardinality(ids),'replayed',false);
 INSERT INTO public.homework_write_requests(organization_id,education_level,actor_id,operation,request_key,request_body,result)
 VALUES(o,l,a,'portal-assignment',key,p,output);
 RETURN output;
END;
$$;

-- Active recipient at the selected school; teacher grants are assignment derived.
CREATE OR REPLACE FUNCTION education_private.school_notification_access(o text,a text,l public.education_level)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO ''
AS $$
 SELECT l IS NOT NULL AND EXISTS(
  SELECT 1 FROM public.users u WHERE u.organization_id=o AND u.id=a AND u.is_active AND
  CASE WHEN u.role='TEACHER' THEN l=ANY(education_private.teacher_assignment_levels(o,a))
   WHEN u.role IN ('ADMIN','STUDENT') THEN EXISTS(
     SELECT 1 FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=a AND g.education_level=l AND g.revoked_at IS NULL
   ) AND (u.role='ADMIN' OR EXISTS(
     SELECT 1 FROM public.students s LEFT JOIN public.classes c ON c.id=s.class_id AND c.organization_id=o AND c.education_level=l AND c.is_active
      AND ((l='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12))
     WHERE s.organization_id=o AND s.user_id=a AND s.education_level=l AND s.is_active AND (s.class_id IS NULL OR c.id IS NOT NULL)
   )) ELSE false END
 )
$$;
CREATE OR REPLACE FUNCTION education_private.school_notification_visible(o text,a text,l public.education_level)
RETURNS SETOF public.notifications LANGUAGE sql STABLE SET search_path TO ''
AS $$
 SELECT n.* FROM public.notifications n JOIN public.users u ON u.id=a AND u.organization_id=o AND u.is_active
 WHERE n.organization_id=o AND n.user_id=a AND n.education_level=l
 AND n.type IN ('NEW_TASK','TASK_COMPLETED','TASK_OVERDUE','STUDY_RECORD_ENTERED','ANNOUNCEMENT')
 AND education_private.school_notification_access(o,a,l)
 AND (n.related_student_id IS NULL OR
   (u.role='TEACHER' AND EXISTS(SELECT 1 FROM education_private.portal_learning_students(o,a,l) s WHERE s.id=n.related_student_id))
   OR (u.role='STUDENT' AND EXISTS(SELECT 1 FROM public.students s WHERE s.organization_id=o AND s.education_level=l AND s.id=n.related_student_id AND s.user_id=a AND s.is_active))
   OR u.role='ADMIN')
 AND (n.related_task_id IS NULL OR
   (u.role='TEACHER' AND EXISTS(SELECT 1 FROM education_private.portal_visible_homework(o,a,l) t WHERE t.task_id=n.related_task_id))
   OR (u.role='STUDENT' AND EXISTS(SELECT 1 FROM public.tasks t JOIN public.students s ON s.id=t.student_id AND s.organization_id=o AND s.education_level=l AND s.user_id=a AND s.is_active
      WHERE t.id=n.related_task_id AND t.organization_id=o AND t.education_level=l AND NOT t.is_deleted))
   OR u.role='ADMIN')
$$;
CREATE OR REPLACE FUNCTION education_private.school_notifications_list(o text,a text,l public.education_level)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE result jsonb;
BEGIN
 IF NOT education_private.school_notification_access(o,a,l) THEN RAISE EXCEPTION 'School notification access required' USING ERRCODE='42501'; END IF;
 WITH v AS MATERIALIZED(SELECT * FROM education_private.school_notification_visible(o,a,l)),
 p AS (SELECT * FROM v ORDER BY created_at DESC,id LIMIT 200)
 SELECT jsonb_build_object('educationLevel',l,'notificationCount',(SELECT count(*) FROM v),'unreadCount',(SELECT count(*) FROM v WHERE NOT is_read),
 'notifications',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'userId',user_id,'type',type,'title',title,'message',coalesce(message,''),'isRead',is_read,'createdAt',created_at) ORDER BY created_at DESC,id) FROM p),'[]'::jsonb))
 INTO result;
 RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION education_private.school_notifications_mark(o text,a text,l public.education_level,p_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE affected integer;
BEGIN
 IF NOT education_private.school_notification_access(o,a,l) THEN RAISE EXCEPTION 'School notification access required' USING ERRCODE='42501'; END IF;
 IF p_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM education_private.school_notification_visible(o,a,l) n WHERE n.id=p_id) THEN
   RAISE EXCEPTION 'Notification not visible' USING ERRCODE='42501'; END IF;
 UPDATE public.notifications n SET is_read=true,read_at=coalesce(n.read_at,now())
  WHERE n.organization_id=o AND n.user_id=a AND n.education_level=l AND NOT n.is_read
   AND (p_id IS NULL OR n.id=p_id) AND EXISTS(SELECT 1 FROM education_private.school_notification_visible(o,a,l) v WHERE v.id=n.id);
 GET DIAGNOSTICS affected=ROW_COUNT;
 RETURN jsonb_build_object('educationLevel',l,'updatedCount',affected);
END
$$;

-- Announcement preview is an identity hash, not a list of names. Send verifies it again.
CREATE TABLE IF NOT EXISTS education_private.school_announcement_receipts(
 organization_id text NOT NULL REFERENCES public.organizations(id),
 education_level public.education_level NOT NULL,
 request_key uuid NOT NULL,
 actor_id text NOT NULL REFERENCES public.users(id),
 payload_hash text NOT NULL,
 sent_count integer NOT NULL CHECK(sent_count BETWEEN 1 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,request_key)
);
ALTER TABLE education_private.school_announcement_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE education_private.school_announcement_receipts FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
CREATE OR REPLACE FUNCTION education_private.school_announcement_recipients(o text,a text,l public.education_level,p_role text)
RETURNS text[] LANGUAGE plpgsql STABLE SET search_path TO ''
AS $$
DECLARE ids text[];
BEGIN
 IF NOT education_private.school_notification_access(o,a,l) OR NOT EXISTS(SELECT 1 FROM public.users WHERE organization_id=o AND id=a AND is_active AND role='ADMIN')
 THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 IF p_role IS NULL OR p_role NOT IN ('TEACHER','STUDENT') THEN RAISE EXCEPTION 'Invalid audience' USING ERRCODE='22023'; END IF;
 SELECT coalesce(array_agg(u.id ORDER BY u.id),ARRAY[]::text[]) INTO ids FROM public.users u
  WHERE u.organization_id=o AND u.is_active AND u.role=p_role AND education_private.school_notification_access(o,u.id,l);
 RETURN ids;
END
$$;
CREATE OR REPLACE FUNCTION education_private.school_announcement_preview(o text,a text,l public.education_level,p_role text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE ids text[]:=education_private.school_announcement_recipients(o,a,l,p_role);
BEGIN
 RETURN jsonb_build_object('educationLevel',l,'audience',p_role,'recipientCount',cardinality(ids),'rosterToken',encode(sha256(convert_to(to_jsonb(ids)::text,'UTF8')),'hex'));
END
$$;
CREATE OR REPLACE FUNCTION education_private.school_announcement_send(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE key uuid:=(p->>'requestId')::uuid; ids text[]; receipt education_private.school_announcement_receipts;
 h text:=encode(sha256(convert_to(p::text,'UTF8')),'hex'); message_title text:=btrim(p->>'title'); msg text:=btrim(p->>'message');
BEGIN
 IF NOT education_private.school_notification_access(o,a,l) OR NOT EXISTS(SELECT 1 FROM public.users WHERE organization_id=o AND id=a AND is_active AND role='ADMIN')
 THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 IF key IS NULL OR message_title IS NULL OR length(message_title) NOT BETWEEN 1 AND 120 OR msg IS NULL OR length(msg) NOT BETWEEN 1 AND 1000
  OR p->>'audience' IS NULL OR p->>'audience' NOT IN ('TEACHER','STUDENT')
  OR coalesce(p->>'rosterToken','')!~'^[a-f0-9]{64}$' OR coalesce(p->>'recipientCount','')!~'^[0-9]{1,4}$'
 THEN RAISE EXCEPTION 'Invalid announcement' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':announcement:'||key::text,0));
 SELECT * INTO receipt FROM education_private.school_announcement_receipts WHERE organization_id=o AND request_key=key;
 IF FOUND THEN
  IF receipt.actor_id<>a OR receipt.education_level<>l OR receipt.payload_hash<>h THEN RAISE EXCEPTION 'Changed announcement' USING ERRCODE='PT409'; END IF;
  RETURN jsonb_build_object('educationLevel',l,'requestId',key,'sentCount',receipt.sent_count,'replayed',true);
 END IF;
 ids:=education_private.school_announcement_recipients(o,a,l,p->>'audience');
 IF cardinality(ids) NOT BETWEEN 1 AND 1000 OR cardinality(ids)<>(p->>'recipientCount')::integer
  OR encode(sha256(convert_to(to_jsonb(ids)::text,'UTF8')),'hex')<>p->>'rosterToken' THEN RAISE EXCEPTION 'Audience changed' USING ERRCODE='PT409'; END IF;
 INSERT INTO public.notifications(id,organization_id,user_id,education_level,type,title,message)
  SELECT 'notification-'||gen_random_uuid()::text,o,id,l,'ANNOUNCEMENT',message_title,msg FROM unnest(ids) id;
 INSERT INTO education_private.school_announcement_receipts(organization_id,education_level,request_key,actor_id,payload_hash,sent_count)
  VALUES(o,l,key,a,h,cardinality(ids));
 INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
  VALUES(o,a,'SCHOOL_ANNOUNCEMENT_SENT','NOTIFICATION',key::text,jsonb_build_object('educationLevel',l,'audience',p->>'audience','recipientCount',cardinality(ids)));
 RETURN jsonb_build_object('educationLevel',l,'requestId',key,'sentCount',cardinality(ids),'replayed',false);
END
$$;

CREATE OR REPLACE FUNCTION public.education_school_notifications_list(o text,a text,l public.education_level)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.school_notifications_list(o,a,l) $$;
CREATE OR REPLACE FUNCTION public.education_school_notifications_mark(o text,a text,l public.education_level,p_id text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.school_notifications_mark(o,a,l,p_id) $$;
CREATE OR REPLACE FUNCTION public.education_school_announcement_preview(o text,a text,l public.education_level,p_role text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.school_announcement_preview(o,a,l,p_role) $$;
CREATE OR REPLACE FUNCTION public.education_school_announcement_send(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.school_announcement_send(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.school_notification_access(text,text,public.education_level),education_private.school_notification_visible(text,text,public.education_level),
 education_private.school_announcement_recipients(text,text,public.education_level,text),
 education_private.school_notifications_list(text,text,public.education_level),public.education_school_notifications_list(text,text,public.education_level),
 education_private.school_notifications_mark(text,text,public.education_level,text),public.education_school_notifications_mark(text,text,public.education_level,text),
 education_private.school_announcement_preview(text,text,public.education_level,text),public.education_school_announcement_preview(text,text,public.education_level,text),
 education_private.school_announcement_send(text,text,public.education_level,jsonb),public.education_school_announcement_send(text,text,public.education_level,jsonb)
 FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.school_notifications_list(text,text,public.education_level),public.education_school_notifications_list(text,text,public.education_level),
 education_private.school_notifications_mark(text,text,public.education_level,text),public.education_school_notifications_mark(text,text,public.education_level,text),
 education_private.school_announcement_preview(text,text,public.education_level,text),public.education_school_announcement_preview(text,text,public.education_level,text),
 education_private.school_announcement_send(text,text,public.education_level,jsonb),public.education_school_announcement_send(text,text,public.education_level,jsonb) TO service_role;
