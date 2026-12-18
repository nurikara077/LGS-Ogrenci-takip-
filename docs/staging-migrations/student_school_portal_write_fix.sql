CREATE OR REPLACE FUNCTION education_private.student_portal_write(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.students:=education_private.student_portal_identity(o,a,l); t public.tasks; b record;
 key text:=(p->>'requestId')::uuid::text; op text:=p->>'operation'; prior public.homework_write_requests;
 n integer:=(p->>'questions')::integer; mins integer:=(p->>'minutes')::integer; lo integer:=(p->>'startPage')::integer; hi integer:=(p->>'endPage')::integer;
 today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date; rid text; sub text; result jsonb; done boolean; was_done boolean; raw jsonb; v_task text:=p->>'taskId';
BEGIN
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
