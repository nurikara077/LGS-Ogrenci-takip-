CREATE OR REPLACE FUNCTION education_private.student_portal_write(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.students:=education_private.student_portal_identity(o,a,l); t public.tasks; b record;
 key text:=(p->>'requestId')::uuid::text; op text:=p->>'operation'; prior public.homework_write_requests;
 n integer:=(p->>'questions')::integer; mins integer:=(p->>'minutes')::integer; lo integer:=(p->>'startPage')::integer; hi integer:=(p->>'endPage')::integer;
 today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date; rid text; sub text; result jsonb; done boolean; was_done boolean; raw jsonb; v_task text:=p->>'taskId';
BEGIN
 -- Lock the active profile and account in the same order as administration.
 PERFORM 1 FROM public.students x WHERE x.organization_id=o AND x.education_level=l AND x.id=s.id FOR SHARE;
 PERFORM 1 FROM public.users u WHERE u.organization_id=o AND u.id=a FOR SHARE;
 s:=education_private.student_portal_identity(o,a,l);
 IF l IS NULL OR key IS NULL OR op IS NULL OR op NOT IN ('STUDY','TASK','TEST') OR mins IS NULL OR mins NOT BETWEEN 0 AND 1440 OR n IS NULL OR n NOT BETWEEN 0 AND 10000
 OR length(coalesce(p->>'notes',''))>1000 OR num_nonnulls(lo,hi)=1 OR (lo IS NOT NULL AND (lo<1 OR hi<lo)) THEN RAISE EXCEPTION 'Invalid study' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||a||':student-portal:'||key,0));
 SELECT * INTO prior FROM public.homework_write_requests w WHERE w.organization_id=o AND w.actor_id=a AND w.operation='student-portal' AND w.request_key=key;
 IF FOUND THEN
  IF prior.education_level<>l OR prior.request_body IS DISTINCT FROM p THEN RAISE EXCEPTION 'Request changed' USING ERRCODE='PT409'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF op='STUDY' THEN
  SELECT * INTO b FROM education_private.student_portal_books(o,l,s.id) q WHERE q.id=p->>'resourceId';
  IF NOT FOUND THEN RAISE EXCEPTION 'Book not assigned' USING ERRCODE='42501'; END IF;
  IF (lo IS NOT NULL AND (lo<b.start_page OR hi>b.end_page)) OR (n=0 AND mins=0 AND lo IS NULL) THEN RAISE EXCEPTION 'Invalid range or empty study' USING ERRCODE='22023'; END IF;
  rid:=b.id;sub:=b.subject_id;
 ELSE
  SELECT x.* INTO t FROM public.tasks x WHERE x.organization_id=o AND x.education_level=l AND x.student_id=s.id AND x.id=v_task AND NOT x.is_deleted FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM education_private.student_portal_tasks(o,l,s.id) x WHERE x.id=v_task)
   OR EXISTS(SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.task_id=v_task) THEN RAISE EXCEPTION 'Task not assigned' USING ERRCODE='42501'; END IF;
  IF t.verification_status='VERIFIED' THEN RAISE EXCEPTION 'Task locked' USING ERRCODE='PT409'; END IF;
  rid:=t.resource_id;sub:=t.subject_id;was_done:=t.is_completed;
  IF rid IS NOT NULL THEN
   SELECT * INTO b FROM education_private.student_portal_books(o,l,s.id) q WHERE q.id=rid AND q.subject_id=sub;
   IF NOT FOUND OR (t.start_page IS NOT NULL AND t.start_page<b.start_page) OR (t.end_page IS NOT NULL AND t.end_page>b.end_page) THEN RAISE EXCEPTION 'Book not assigned' USING ERRCODE='42501'; END IF;
  END IF;
  IF op='TEST' THEN
   IF t.task_type<>'TEST_TARGET' OR n<>0 OR lo IS NOT NULL OR jsonb_typeof(p->'entry') IS DISTINCT FROM 'object' OR (SELECT count(*) FROM jsonb_object_keys(p->'entry'))<>5 OR NOT (p->'entry' ?& ARRAY['taskTestId','expectedRevision','correct','incorrect','blank']) OR (p->'entry'->>'correct') IS NULL OR (p->'entry'->>'incorrect') IS NULL OR (p->'entry'->>'blank') IS NULL THEN RAISE EXCEPTION 'Invalid test' USING ERRCODE='22023'; END IF;
   raw:=education_private.assessment_rpc(o,a,l,'test_homework_submit',jsonb_build_object('key','student-portal-'||key,'input',jsonb_build_object('taskId',v_task,'entries',jsonb_build_array(p->'entry'||jsonb_build_object('minutes',mins,'notes',p->>'notes')))));
   IF raw->'task'->>'id' IS DISTINCT FROM v_task OR raw->'task'->>'education_level' IS DISTINCT FROM l::text OR raw->'task'->>'student_id' IS DISTINCT FROM s.id THEN RAISE EXCEPTION 'Test scope mismatch' USING ERRCODE='42501'; END IF;
   done:=(raw->'task'->>'is_completed')::boolean;
  ELSE
   IF NOT coalesce(CASE t.task_type WHEN 'PAGE_TARGET' THEN lo>=t.start_page AND hi<=t.end_page WHEN 'QUESTION_TARGET' THEN lo IS NULL AND n>0 WHEN 'DURATION_TARGET' THEN lo IS NULL AND mins>0 WHEN 'FREE_TASK' THEN lo IS NULL ELSE false END,false) THEN RAISE EXCEPTION 'Invalid task progress' USING ERRCODE='22023'; END IF;
  END IF;
 END IF;
 IF op<>'TEST' THEN
  INSERT INTO public.study_records(id,organization_id,education_level,student_id,resource_id,subject_id,task_id,studied_on,start_page,end_page,duration_minutes,actual_question_count,notes)
   VALUES('student-portal-'||gen_random_uuid(),o,l,s.id,rid,sub,CASE WHEN op='TASK' THEN v_task ELSE NULL END,today,lo,hi,mins,n,p->>'notes');
  IF op='TASK' THEN
   SELECT CASE t.task_type WHEN 'PAGE_TARGET' THEN coalesce(range_agg(int8range(r.start_page::bigint,r.end_page::bigint+1,'[)')) FILTER(WHERE r.start_page>0 AND r.end_page>=r.start_page) @> int8range(t.start_page::bigint,t.end_page::bigint+1,'[)'),false)
    WHEN 'QUESTION_TARGET' THEN coalesce(sum(r.actual_question_count),0)>=t.target_question_count
    WHEN 'DURATION_TARGET' THEN coalesce(sum(r.duration_minutes),0)>=t.target_duration_minutes ELSE true END INTO done
    FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s.id AND r.task_id=v_task AND NOT r.is_deleted;
   UPDATE public.tasks SET is_completed=done,status=CASE WHEN done AND was_done THEN t.status WHEN done AND today>coalesce(t.due_date,t.task_date) THEN 'LATE_COMPLETED' WHEN done THEN 'COMPLETED' ELSE 'IN_PROGRESS' END,
    student_completed_at=CASE WHEN done THEN coalesce(t.student_completed_at,now()) ELSE NULL END,original_task_date=CASE WHEN done THEN coalesce(t.original_task_date,t.task_date) ELSE t.original_task_date END,
    verification_status='PENDING',verified_by=NULL,teacher_verified_at=NULL,verification_note=NULL,updated_at=now() WHERE organization_id=o AND education_level=l AND id=v_task AND student_id=s.id;
  END IF;
 END IF;
 IF op<>'STUDY' AND done AND NOT was_done THEN
  INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
  SELECT 'notification-'||gen_random_uuid(),o,u.id,l,s.id,v_task,'TASK_COMPLETED','Ödev teslim edildi','Bir öğrenciniz ödevini tamamladı.'
  FROM public.teachers tp JOIN public.users u ON u.id=tp.user_id AND u.organization_id=o AND u.is_active AND u.role='TEACHER'
  WHERE tp.id=t.teacher_id AND tp.organization_id=o AND tp.education_level=l AND tp.is_active AND EXISTS(SELECT 1 FROM education_private.portal_visible_homework(o,u.id,l) v WHERE v.task_id=v_task AND v.student_id=s.id);
 END IF;
 result:=jsonb_build_object('educationLevel',l,'requestId',key,'taskId',CASE WHEN op='STUDY' THEN NULL ELSE v_task END,'completed',coalesce(done,false),'replayed',false);
 INSERT INTO public.homework_write_requests(organization_id,actor_id,education_level,operation,request_key,request_body,result) VALUES(o,a,l,'student-portal',key,p,result);
 RETURN result;
END $$;


-- Scoped administration: shared account lifecycle and class creation/name correction.
CREATE OR REPLACE FUNCTION education_private.admin_school_record_mutate(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE k uuid:=(p->>'requestId')::uuid; op text:=p->>'operation'; grants public.education_level[]:=education_private.admin_school_levels(o,a);
 h text:=encode(sha256(convert_to((p-'passwordHash')::text,'UTF8')),'hex'); receipt education_private.admin_school_write_receipts;
 entity text; name_value text:=btrim(p->>'name'); email_value text:=lower(btrim(p->>'email'));
 pw text:=p->>'passwordHash'; fingerprint text:=p->>'credentialFingerprint'; g integer; yr text:=p->>'academicYear';
 cls public.classes; account public.users; result jsonb; changed boolean:=true;
BEGIN
 IF l IS NULL OR NOT(l=ANY(grants)) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 IF k IS NULL OR op IS NULL OR op NOT IN ('CREATE_TEACHER','DEACTIVATE_TEACHER','CREATE_CLASS','RENAME_CLASS') THEN RAISE EXCEPTION 'Invalid operation' USING ERRCODE='22023'; END IF;
 -- Deactivation is global, not a school assignment removal.
 IF op='DEACTIVATE_TEACHER' AND NOT(grants @> ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[]) THEN RAISE EXCEPTION 'Both schools required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':admin-school:'||k::text,0));
 SELECT * INTO receipt FROM education_private.admin_school_write_receipts WHERE organization_id=o AND request_id=k;
 IF FOUND THEN
  IF receipt.actor_id<>a OR receipt.education_level<>l OR receipt.payload_hash<>h THEN RAISE EXCEPTION 'Changed request' USING ERRCODE='PT409'; END IF;
  RETURN receipt.result||jsonb_build_object('replayed',true);
 END IF;
 IF op='CREATE_TEACHER' THEN
  IF name_value IS NULL OR length(name_value) NOT BETWEEN 2 AND 120 OR email_value IS NULL OR length(email_value)>254 OR email_value!~'^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$'
   OR pw IS NULL OR pw!~'^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$' OR fingerprint IS NULL OR fingerprint!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid account' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('education-email:'||email_value,0));
  IF EXISTS(SELECT 1 FROM public.users WHERE lower(email)=email_value) THEN RAISE EXCEPTION 'Email unavailable' USING ERRCODE='PT409'; END IF;
  entity:='teacher-user-'||k::text;
  INSERT INTO public.users(id,organization_id,email,display_name,role,is_active) VALUES(entity,o,email_value,name_value,'TEACHER',true);
  INSERT INTO public.auth_credentials(user_id,password_hash,must_change_password) VALUES(entity,pw,true);
  -- No profile or school permission until separately assigned.
 ELSIF op='DEACTIVATE_TEACHER' THEN
  SELECT * INTO account FROM public.users WHERE organization_id=o AND id=p->>'teacherUserId' AND role='TEACHER' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Teacher unavailable' USING ERRCODE='42501'; END IF;
  IF account.email IS DISTINCT FROM p->>'expectedEmail' OR NOT account.is_active THEN RAISE EXCEPTION 'Account changed' USING ERRCODE='PT409'; END IF;
  entity:=account.id;
  -- Keep historical profiles and relations, but disable every active route from this account.
  UPDATE public.users SET is_active=false,updated_at=now() WHERE organization_id=o AND id=entity;
  UPDATE public.teachers SET is_active=false,updated_at=now() WHERE organization_id=o AND user_id=entity AND is_active;
  UPDATE public.teacher_class_relations r SET is_active=false,updated_at=now() WHERE r.organization_id=o AND r.is_active
   AND EXISTS(SELECT 1 FROM public.teachers t WHERE t.organization_id=o AND t.user_id=entity AND t.id=r.teacher_id);
  UPDATE public.teacher_student_relations r SET is_active=false,updated_at=now() WHERE r.organization_id=o AND r.is_active
   AND EXISTS(SELECT 1 FROM public.teachers t WHERE t.organization_id=o AND t.user_id=entity AND t.id=r.teacher_id);
  UPDATE public.teacher_resource_assignments r SET is_active=false,updated_at=now() WHERE r.organization_id=o AND r.is_active
   AND EXISTS(SELECT 1 FROM public.teachers t WHERE t.organization_id=o AND t.user_id=entity AND t.id=r.teacher_id);
  UPDATE public.auth_sessions SET revoked_at=now() WHERE user_id=entity AND revoked_at IS NULL;
  UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=entity AND revoked_at IS NULL;
 ELSE
  IF name_value IS NULL OR length(name_value) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Invalid class name' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(o||':school-class:'||l::text,0));
  IF op='CREATE_CLASS' THEN
   g:=(p->>'gradeLevel')::integer;
   IF g IS NULL OR NOT((l='MIDDLE_SCHOOL' AND g BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND g BETWEEN 9 AND 12))
    OR yr IS NULL OR yr!~'^[0-9]{4}-[0-9]{4}$' THEN RAISE EXCEPTION 'Invalid class grade/year' USING ERRCODE='22023'; END IF;
   IF split_part(yr,'-',2)::integer<>split_part(yr,'-',1)::integer+1 OR split_part(yr,'-',1)::integer NOT BETWEEN 2000 AND 2100 THEN RAISE EXCEPTION 'Invalid academic year' USING ERRCODE='22023'; END IF;
   entity:='class-school-'||k::text;
  ELSE
   SELECT * INTO cls FROM public.classes WHERE organization_id=o AND education_level=l AND id=p->>'classId' AND is_active FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Class unavailable' USING ERRCODE='42501'; END IF;
   IF cls.name IS DISTINCT FROM p->>'expectedName' OR cls.grade_level IS DISTINCT FROM (p->>'expectedGradeLevel')::integer THEN RAISE EXCEPTION 'Class changed' USING ERRCODE='PT409'; END IF;
   g:=cls.grade_level;yr:=cls.academic_year;entity:=cls.id;
   IF NOT((l='MIDDLE_SCHOOL' AND g BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND g BETWEEN 9 AND 12)) THEN RAISE EXCEPTION 'Class outside scope' USING ERRCODE='42501'; END IF;
  END IF;
  IF EXISTS(SELECT 1 FROM public.classes WHERE organization_id=o AND education_level=l AND academic_year=yr AND grade_level=g AND lower(btrim(name))=lower(name_value) AND id<>entity) THEN RAISE EXCEPTION 'Class already exists' USING ERRCODE='PT409'; END IF;
  IF op='CREATE_CLASS' THEN INSERT INTO public.classes(id,organization_id,education_level,name,grade_level,academic_year) VALUES(entity,o,l,name_value,g,yr);
  ELSIF cls.name=name_value THEN changed:=false;
  ELSE UPDATE public.classes SET name=name_value,updated_at=now() WHERE organization_id=o AND education_level=l AND id=entity;
  END IF;
 END IF;
 IF changed THEN
  INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
  VALUES(o,a,'ADMIN_SCHOOL_'||op,CASE WHEN op IN ('CREATE_TEACHER','DEACTIVATE_TEACHER') THEN 'TEACHER_ACCOUNT' ELSE 'CLASS' END,entity,
   jsonb_build_object('educationLevel',l,'requestId',k));
 END IF;
 result:=jsonb_build_object('educationLevel',l,'requestId',k,'operation',op,'entityId',entity,'changed',changed,'replayed',false);
 INSERT INTO education_private.admin_school_write_receipts(organization_id,request_id,actor_id,education_level,payload_hash,result) VALUES(o,k,a,l,h,result);
 RETURN result;
END
$$;

CREATE OR REPLACE FUNCTION education_private.admin_school_student_mutate(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE k uuid:=(p->>'requestId')::uuid; op text:=p->>'operation'; grants public.education_level[]:=education_private.admin_school_levels(o,a);
 h text:=encode(sha256(convert_to((p-'passwordHash')::text,'UTF8')),'hex'); receipt education_private.admin_school_write_receipts;
 entity text; uid text; name_value text:=btrim(p->>'name'); email_value text:=lower(btrim(p->>'email'));
 pw text:=p->>'passwordHash'; fingerprint text:=p->>'credentialFingerprint';
 target text:=nullif(btrim(p->>'classId'),''); number_value text:=nullif(btrim(p->>'studentNumber'),''); phone_value text:=nullif(btrim(p->>'phone'),'');
 parent_value text:=nullif(btrim(p->>'parentPhone'),''); notes_value text:=nullif(btrim(p->>'notes'),'');
 s public.students; u public.users; result jsonb; changed boolean:=true; old_class text;
BEGIN
 IF l IS NULL OR NOT(l=ANY(grants)) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 IF k IS NULL OR op IS NULL OR op NOT IN ('CREATE_STUDENT','UPDATE_STUDENT','DEACTIVATE_STUDENT') THEN RAISE EXCEPTION 'Invalid student operation' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':admin-school:'||k::text,0));
 SELECT * INTO receipt FROM education_private.admin_school_write_receipts WHERE organization_id=o AND request_id=k;
 IF FOUND THEN
  IF receipt.actor_id<>a OR receipt.education_level<>l OR receipt.payload_hash<>h THEN RAISE EXCEPTION 'Changed request' USING ERRCODE='PT409'; END IF;
  RETURN receipt.result||jsonb_build_object('replayed',true);
 END IF;
 IF op<>'DEACTIVATE_STUDENT' THEN
  IF name_value IS NULL OR length(name_value) NOT BETWEEN 2 AND 120 OR length(number_value)>50 OR length(phone_value)>40 OR length(parent_value)>40 OR length(notes_value)>1000
   OR NOT(p ?& ARRAY['classId','studentNumber','phone','parentPhone','notes']) THEN RAISE EXCEPTION 'Invalid student fields' USING ERRCODE='22023'; END IF;
  IF target IS NOT NULL THEN
   PERFORM 1 FROM public.classes WHERE organization_id=o AND education_level=l AND id=target AND is_active
    AND ((l='MIDDLE_SCHOOL' AND grade_level BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND grade_level BETWEEN 9 AND 12)) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Class outside scope' USING ERRCODE='42501'; END IF;
  END IF;
 END IF;
 IF op='CREATE_STUDENT' THEN
  IF email_value IS NULL OR length(email_value)>254 OR email_value!~'^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$'
   OR pw IS NULL OR pw!~'^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$' OR fingerprint IS NULL OR fingerprint!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid account' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('education-email:'||email_value,0));
  IF EXISTS(SELECT 1 FROM public.users WHERE lower(email)=email_value) THEN RAISE EXCEPTION 'Email unavailable' USING ERRCODE='PT409'; END IF;
  uid:='student-user-'||k::text;entity:='student-school-'||k::text;
  INSERT INTO public.users(id,organization_id,email,display_name,role,is_active) VALUES(uid,o,email_value,name_value,'STUDENT',true);
  INSERT INTO public.auth_credentials(user_id,password_hash,must_change_password) VALUES(uid,pw,true);
  -- The legacy users trigger grants middle school by default. Remove that implicit grant from a new high-school account in the same transaction.
  UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=uid AND education_level<>l AND revoked_at IS NULL;
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level,granted_by) VALUES(o,uid,l,a)
   ON CONFLICT(organization_id,user_id,education_level) DO UPDATE SET revoked_at=NULL,granted_by=a,granted_at=now();
  INSERT INTO public.students(id,organization_id,user_id,education_level,class_id,student_number,phone,parent_phone,notes)
   VALUES(entity,o,uid,l,target,number_value,phone_value,parent_value,notes_value);
 ELSE
  SELECT * INTO s FROM public.students WHERE organization_id=o AND education_level=l AND id=p->>'studentId' AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student unavailable' USING ERRCODE='42501'; END IF;
  SELECT * INTO u FROM public.users WHERE organization_id=o AND id=s.user_id AND role='STUDENT' AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student account unavailable' USING ERRCODE='42501'; END IF;
  IF education_private.admin_student_version(s,u) IS DISTINCT FROM p->>'expectedVersion' THEN RAISE EXCEPTION 'Student changed' USING ERRCODE='PT409'; END IF;
  entity:=s.id;uid:=u.id;old_class:=s.class_id;
  IF op='UPDATE_STUDENT' THEN
   IF name_value IS DISTINCT FROM u.display_name AND NOT education_private.admin_student_single_school(o,l,uid) THEN RAISE EXCEPTION 'Shared account name locked' USING ERRCODE='PT409'; END IF;
   IF target IS DISTINCT FROM s.class_id AND NOT education_private.admin_student_class_move_allowed(o,l,entity) THEN RAISE EXCEPTION 'Review institutional relation before class change' USING ERRCODE='PT409'; END IF;
   changed:=ROW(name_value,target,number_value,phone_value,parent_value,notes_value) IS DISTINCT FROM ROW(u.display_name,s.class_id,s.student_number,s.phone,s.parent_phone,s.notes);
   IF changed THEN
    IF name_value IS DISTINCT FROM u.display_name THEN UPDATE public.users SET display_name=name_value,updated_at=now() WHERE organization_id=o AND id=uid; END IF;
    UPDATE public.students SET class_id=target,student_number=number_value,phone=phone_value,parent_phone=parent_value,notes=notes_value,updated_at=now()
    WHERE organization_id=o AND education_level=l AND id=entity;
   END IF;
  ELSE
   IF NOT education_private.admin_student_single_school(o,l,uid) THEN RAISE EXCEPTION 'Shared student account locked' USING ERRCODE='PT409'; END IF;
   -- Retain class and task references, close membership interval and active direct relations.
   IF old_class IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||old_class,1)); END IF;
   UPDATE public.students SET is_active=false,updated_at=now() WHERE organization_id=o AND education_level=l AND id=entity;
   UPDATE public.users SET is_active=false,updated_at=now() WHERE organization_id=o AND id=uid;
   UPDATE public.student_class_memberships SET left_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND student_id=entity AND left_at IS NULL;
   UPDATE public.teacher_student_relations SET is_active=false,updated_at=now() WHERE organization_id=o AND education_level=l AND student_id=entity AND is_active;
   UPDATE public.student_resource_assignments SET is_active=false,updated_at=now() WHERE organization_id=o AND education_level=l AND student_id=entity AND is_active;
   UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=uid AND education_level=l AND revoked_at IS NULL;
   UPDATE public.auth_sessions SET revoked_at=now() WHERE user_id=uid AND revoked_at IS NULL;
  END IF;
 END IF;
 IF changed THEN INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
  VALUES(o,a,'ADMIN_SCHOOL_'||op,'STUDENT',entity,jsonb_build_object('educationLevel',l,'requestId',k,'previousClassId',old_class,'classId',CASE WHEN op='DEACTIVATE_STUDENT' THEN old_class ELSE target END)); END IF;
 result:=jsonb_build_object('educationLevel',l,'requestId',k,'operation',op,'entityId',entity,'changed',changed,'replayed',false);
 INSERT INTO education_private.admin_school_write_receipts(organization_id,request_id,actor_id,education_level,payload_hash,result) VALUES(o,k,a,l,h,result);
 RETURN result;
END
$$;
