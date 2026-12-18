CREATE OR REPLACE FUNCTION education_private.student_portal_write(o text, a text, l education_level, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE rec text; rt public.resource_tests; e jsonb:=p->'entry'; s public.students:=education_private.student_portal_identity(o,a,l); t public.tasks; b record;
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
  IF e IS NOT NULL AND e<>'null'::jsonb THEN
   SELECT * INTO rt FROM public.resource_tests x WHERE x.organization_id=o AND x.education_level=l AND x.resource_id=b.id AND x.id=(e->>'taskTestId')::uuid AND x.state='PUBLISHED'
    AND (x.start_page IS NULL OR x.start_page>=b.start_page) AND (x.end_page IS NULL OR x.end_page<=b.end_page) FOR SHARE;
   IF NOT FOUND OR rt.revision IS DISTINCT FROM (e->>'expectedRevision')::int THEN RAISE EXCEPTION 'Catalogue changed' USING ERRCODE='PT409'; END IF;
   IF lo IS NOT NULL OR v_task IS NOT NULL OR NOT coalesce((e->>'correct')::int>=0 AND (e->>'incorrect')::int>=0 AND (e->>'blank')::int>=0
    AND n=(e->>'correct')::int+(e->>'incorrect')::int AND n>0 AND n+(e->>'blank')::int=rt.question_count,false) THEN RAISE invalid_parameter_value; END IF;
  END IF;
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
   VALUES('student-portal-'||gen_random_uuid(),o,l,s.id,rid,sub,CASE WHEN op='TASK' THEN v_task ELSE NULL END,today,lo,hi,mins,n,p->>'notes') RETURNING id INTO rec;
  IF rt.id IS NOT NULL THEN
   INSERT INTO education_private.catalogue_attempts VALUES(rec,o,l,s.id,rt.id,rt.revision,(e->>'correct')::int,(e->>'incorrect')::int,(e->>'blank')::int) ON CONFLICT DO NOTHING;
   IF NOT FOUND THEN RAISE EXCEPTION 'Already submitted' USING ERRCODE='PT409'; END IF;
  END IF;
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
 IF op='STUDY' OR NOT coalesce(done,false) THEN
  INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
  SELECT DISTINCT 'study-'||md5(jsonb_build_array(o,l,s.id,key,u.id)::text),o,u.id,l,s.id,CASE WHEN op='STUDY' THEN NULL ELSE v_task END,
    'STUDY_RECORD_ENTERED','Yeni çalışma kaydı',CASE WHEN op='STUDY' THEN 'Öğrenciniz kaynak çalışması kaydetti.' ELSE 'Öğrenciniz ödevinde ilerleme kaydetti.' END
  FROM public.teachers tp JOIN public.users u ON u.id=tp.user_id AND u.organization_id=o AND u.is_active AND u.role='TEACHER'
  WHERE tp.organization_id=o AND tp.education_level=l AND tp.is_active AND
  ((op='STUDY' AND EXISTS(SELECT FROM education_private.portal_learning_students(o,u.id,l) v WHERE v.id=s.id))
   OR (op<>'STUDY' AND tp.id=t.teacher_id AND EXISTS(SELECT FROM education_private.portal_visible_homework(o,u.id,l) v WHERE v.task_id=v_task AND v.student_id=s.id)))
  ON CONFLICT DO NOTHING;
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
END $function$
;
CREATE OR REPLACE FUNCTION education_private.school_notifications_list(o text, a text, l education_level)
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
 IF NOT education_private.school_notification_access(o,a,l) THEN RAISE EXCEPTION 'School notification access required' USING ERRCODE='42501'; END IF;
 INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
 SELECT 'late-'||md5(jsonb_build_array(o,l,a,t.id,t.due_date)::text),o,a,l,t.student_id,t.id,'TASK_OVERDUE','Teslim tarihi geçti',
 left(coalesce(t.title,'Ödev'),140)||' · '||to_char(t.due_date,'DD.MM.YYYY')
 FROM public.tasks t JOIN public.students s ON s.id=t.student_id AND s.organization_id=o AND s.education_level=l AND s.is_active
 JOIN public.users u ON u.id=a AND u.organization_id=o AND u.is_active
 WHERE t.organization_id=o AND t.education_level=l AND NOT t.is_deleted AND NOT t.is_completed AND t.verification_status='PENDING'
 AND t.due_date<(now() AT TIME ZONE 'Europe/Istanbul')::date AND t.due_date>=(now() AT TIME ZONE 'Europe/Istanbul')::date-7
 AND ((u.role='STUDENT' AND s.user_id=a) OR (u.role='TEACHER' AND t.id IN (SELECT task_id FROM education_private.portal_visible_homework(o,a,l))))
 AND NOT EXISTS(SELECT FROM public.notifications n WHERE n.organization_id=o AND n.education_level=l AND n.user_id=a AND n.related_task_id=t.id AND n.type='TASK_OVERDUE' AND n.created_at::date>t.due_date)
 ON CONFLICT DO NOTHING;
 WITH v AS MATERIALIZED(SELECT * FROM education_private.school_notification_visible(o,a,l)),
 p AS (SELECT * FROM v ORDER BY created_at DESC,id LIMIT 200)
 SELECT jsonb_build_object('educationLevel',l,'notificationCount',(SELECT count(*) FROM v),'unreadCount',(SELECT count(*) FROM v WHERE NOT is_read),
 'notifications',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'userId',user_id,'type',type,'title',title,'message',coalesce(message,''),'isRead',is_read,'createdAt',created_at) ORDER BY created_at DESC,id) FROM p),'[]'::jsonb))
 INTO result;
 RETURN result;
END
$function$
;
CREATE OR REPLACE FUNCTION public.education_school_notifications_list(o text, a text, l education_level)
 RETURNS jsonb
 LANGUAGE sql
 VOLATILE
 SET search_path TO ''
AS $function$ SELECT education_private.school_notifications_list(o,a,l) $function$
;