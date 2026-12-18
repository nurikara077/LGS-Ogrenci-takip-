-- Staging only. Single active student profile, matched grant and active account.
CREATE OR REPLACE FUNCTION education_private.student_portal_identity(o text,a text,l public.education_level)
RETURNS public.students LANGUAGE plpgsql STABLE SET search_path TO '' AS $$
DECLARE s public.students;
BEGIN
 IF (SELECT count(*) FROM public.students x WHERE x.organization_id=o AND x.user_id=a AND x.is_active)<>1
 OR (SELECT count(*) FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=a AND g.revoked_at IS NULL)<>1 THEN
  RAISE EXCEPTION 'Student school not uniquely assigned' USING ERRCODE='42501';
 END IF;
 SELECT x.* INTO s FROM public.students x JOIN public.users u ON u.id=x.user_id AND u.organization_id=o AND u.is_active AND u.role='STUDENT'
 JOIN public.user_education_level_access g ON g.organization_id=o AND g.user_id=a AND g.education_level=x.education_level AND g.revoked_at IS NULL
 LEFT JOIN public.classes c ON c.id=x.class_id AND c.organization_id=o AND c.education_level=x.education_level AND c.is_active
 WHERE x.organization_id=o AND x.user_id=a AND x.is_active AND (l IS NULL OR x.education_level=l)
 AND (x.class_id IS NULL OR (c.id IS NOT NULL AND c.grade_level BETWEEN CASE WHEN x.education_level='HIGH_SCHOOL' THEN 9 ELSE 5 END AND CASE WHEN x.education_level='HIGH_SCHOOL' THEN 12 ELSE 8 END));
 IF NOT FOUND THEN RAISE EXCEPTION 'Student school not authorized' USING ERRCODE='42501'; END IF;
 RETURN s;
END $$;

CREATE OR REPLACE FUNCTION education_private.student_portal_books(o text,l public.education_level,s text)
RETURNS TABLE(id text,name text,subject_id text,subject_name text,start_page integer,end_page integer)
LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT r.id,r.name,r.subject_id,sub.name,CASE WHEN cgrant.ok THEN r.start_page ELSE greatest(r.start_page,ig.lo) END,
 CASE WHEN cgrant.ok THEN r.end_page ELSE least(r.end_page,ig.hi) END
 FROM public.students st JOIN public.resources r ON r.organization_id=o AND r.education_level=l AND NOT r.is_deleted AND NOT r.is_archived
 JOIN public.subjects sub ON sub.id=r.subject_id AND sub.organization_id=o AND sub.education_level=l AND sub.is_active
 LEFT JOIN public.classes c ON c.id=st.class_id AND c.organization_id=o AND c.education_level=l AND c.is_active
 CROSS JOIN LATERAL(SELECT EXISTS(SELECT 1 FROM public.class_resource_assignments g WHERE g.organization_id=o AND g.education_level=l AND g.class_id=c.id AND g.resource_id=r.id AND g.is_active) ok) cgrant
 CROSS JOIN LATERAL(SELECT count(*) n,max(g.assigned_start_page) lo,min(g.assigned_end_page) hi FROM public.student_resource_assignments g WHERE g.organization_id=o AND g.education_level=l AND g.student_id=st.id AND g.resource_id=r.id AND g.is_active AND g.status='ACTIVE') ig
 WHERE st.id=s AND st.organization_id=o AND st.education_level=l AND st.is_active AND (st.class_id IS NULL OR c.grade_level=r.grade_level)
 AND (cgrant.ok OR ig.n>0)
 AND r.start_page>0 AND r.end_page>=r.start_page
 AND (cgrant.ok OR greatest(r.start_page,ig.lo)<=least(r.end_page,ig.hi))
$$;
CREATE OR REPLACE FUNCTION education_private.student_portal_tasks(o text,l public.education_level,s text)
RETURNS SETOF public.tasks LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT t.* FROM public.tasks t JOIN public.subjects sub ON sub.id=t.subject_id AND sub.organization_id=o AND sub.education_level=l
 WHERE t.organization_id=o AND t.education_level=l AND t.student_id=s AND NOT t.is_deleted
 AND NOT EXISTS(SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.student_id=s AND e.task_id=t.id AND e.status='PRE_JOIN_EXEMPT')
$$;
CREATE OR REPLACE FUNCTION education_private.student_portal_snapshot(o text,a text,p_level public.education_level)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path TO '' AS $$
DECLARE s public.students:=education_private.student_portal_identity(o,a,p_level); l public.education_level:=s.education_level;
 result jsonb; exams jsonb;
BEGIN
 WITH tasks AS MATERIALIZED(SELECT * FROM education_private.student_portal_tasks(o,l,s.id)),
 page AS (SELECT * FROM tasks ORDER BY task_date DESC,id LIMIT 500),
 books AS MATERIALIZED(SELECT * FROM education_private.student_portal_books(o,l,s.id)),
 book_page AS (SELECT * FROM books ORDER BY name,id LIMIT 300),
 study AS MATERIALIZED(SELECT * FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s.id AND NOT r.is_deleted),
 study_page AS (SELECT * FROM study ORDER BY studied_on DESC,created_at DESC,id LIMIT 300)
 SELECT jsonb_build_object('educationLevel',l,'studentId',s.id,'userId',a,'today',(now() AT TIME ZONE 'Europe/Istanbul')::date,
 'name',(SELECT display_name FROM public.users WHERE id=a AND organization_id=o),
 'className',(SELECT name FROM public.classes WHERE id=s.class_id AND organization_id=o AND education_level=l),
 'taskCount',(SELECT count(*) FROM tasks),'resourceCount',(SELECT count(*) FROM books),'studyCount',(SELECT count(*) FROM study),
 'tasks',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'subjectName',sub.name,'resourceName',b.name,
 'kind',t.task_type,'taskDate',t.task_date,'dueDate',coalesce(t.due_date,t.task_date),'status',t.status,'verificationStatus',t.verification_status,
 'completed',t.is_completed,'startPage',t.start_page,'endPage',t.end_page,'targetQuestions',t.target_question_count,'targetMinutes',t.target_duration_minutes,
 'canSubmit',t.verification_status<>'VERIFIED' AND t.task_type IN ('FREE_TASK','QUESTION_TARGET','DURATION_TARGET','PAGE_TARGET','TEST_TARGET')
 AND (t.resource_id IS NULL OR EXISTS(SELECT 1 FROM books rb WHERE rb.id=t.resource_id AND rb.subject_id=t.subject_id AND (t.start_page IS NULL OR t.start_page>=rb.start_page) AND (t.end_page IS NULL OR t.end_page<=rb.end_page)))
 AND NOT EXISTS(SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.task_id=t.id),
 'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',tt.id,'label',coalesce(tt.snapshot->>'testNumber',tt.sort_order::text),'questions',tt.question_count,
 'revision',coalesce(p.revision,0),'submitted',p.task_test_id IS NOT NULL AND p.withdrawn_at IS NULL,'correct',p.correct_count,'incorrect',p.incorrect_count,'blank',p.blank_count) ORDER BY tt.sort_order)
 FROM public.task_tests tt LEFT JOIN public.student_test_progress p ON p.organization_id=o AND p.education_level=l AND p.student_id=s.id AND p.task_test_id=tt.id
 WHERE tt.organization_id=o AND tt.education_level=l AND tt.student_id=s.id AND tt.task_id=t.id AND tt.origin='ASSIGNED' AND tt.inactive_at IS NULL),'[]'::jsonb))
 ORDER BY t.task_date DESC,t.id) FROM page t JOIN public.subjects sub ON sub.id=t.subject_id AND sub.organization_id=o AND sub.education_level=l
 LEFT JOIN public.resources b ON b.id=t.resource_id AND b.organization_id=o AND b.education_level=l),'[]'::jsonb),
 'resources',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'subjectName',b.subject_name,'startPage',b.start_page,'endPage',b.end_page,
 'completedPages',coalesce((SELECT sum(upper(x)-lower(x)) FROM unnest((SELECT range_agg(int8range(greatest(r.start_page,b.start_page)::bigint,least(r.end_page,b.end_page)::bigint+1,'[)')) FROM study r WHERE r.resource_id=b.id AND r.start_page<=b.end_page AND r.end_page>=b.start_page AND r.end_page>=r.start_page)) x),0),
 'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',rt.id,'topic',q.name,'number',rt.test_number,'questions',rt.question_count,
 'completed',EXISTS(SELECT 1 FROM public.task_tests tt JOIN public.student_test_progress p ON p.organization_id=o AND p.education_level=l AND p.student_id=s.id AND p.task_test_id=tt.id AND p.withdrawn_at IS NULL WHERE tt.organization_id=o AND tt.education_level=l AND tt.student_id=s.id AND tt.resource_test_id=rt.id AND tt.inactive_at IS NULL))
 ORDER BY q.sort_order,rt.test_number,rt.id) FROM (SELECT * FROM public.resource_tests rt WHERE rt.organization_id=o AND rt.education_level=l AND rt.resource_id=b.id AND rt.state='PUBLISHED' AND (rt.start_page IS NULL OR rt.start_page>=b.start_page) AND (rt.end_page IS NULL OR rt.end_page<=b.end_page) ORDER BY rt.resource_topic_id,rt.test_number,rt.id LIMIT 1000) rt
 JOIN public.resource_topics q ON q.organization_id=o AND q.education_level=l AND q.id=rt.resource_topic_id AND q.resource_id=b.id),'[]'::jsonb))
 ORDER BY b.name,b.id) FROM book_page b),'[]'::jsonb),
 'study',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'date',r.studied_on,'subjectName',sub.name,'resourceName',b.name,'questions',r.actual_question_count,'minutes',coalesce(r.duration_minutes,0),'startPage',r.start_page,'endPage',r.end_page) ORDER BY r.studied_on DESC,r.created_at DESC,r.id)
 FROM study_page r LEFT JOIN public.resources b ON b.id=r.resource_id AND b.organization_id=o AND b.education_level=l
 LEFT JOIN public.subjects sub ON sub.id=coalesce(r.subject_id,b.subject_id) AND sub.organization_id=o AND sub.education_level=l),'[]'::jsonb))
 INTO result;
 IF l='HIGH_SCHOOL' THEN
 WITH v AS MATERIALIZED(SELECT * FROM education_private.yks_exam_results r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s.id),
 page AS (SELECT * FROM v ORDER BY exam_date DESC,id LIMIT 200)
 SELECT jsonb_build_object('educationLevel',l,'studentId',s.id,'resultCount',(SELECT count(*) FROM v),'results',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'examType',r.exam_type,'title',r.title,'examDate',r.exam_date,'scores',
 (SELECT jsonb_agg(jsonb_build_object('section',x->>'section','correct',x->'correct','incorrect',x->'incorrect','questionCount',education_private.yks_section_limit(r.exam_type,x->>'section')) ORDER BY ord) FROM jsonb_array_elements(r.scores) WITH ORDINALITY t(x,ord))) ORDER BY r.exam_date DESC,r.id) FROM page r),'[]'::jsonb)) INTO exams;
 ELSE
 WITH v AS MATERIALIZED(SELECT r.* FROM public.student_exam_results r JOIN public.exam_result_imports i ON i.id=r.import_id AND i.organization_id=o AND i.education_level=l WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s.id),
 page AS (SELECT * FROM v ORDER BY exam_date DESC,id LIMIT 200)
 SELECT jsonb_build_object('educationLevel',l,'studentId',s.id,'resultCount',(SELECT count(*) FROM v),'results',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'examType','LGS','title',r.title,'examDate',r.exam_date,'scores',
 (SELECT jsonb_agg(jsonb_build_object('section',x->>'subject_name','correct',x->'correct','incorrect',x->'incorrect','questionCount',x->'question_count') ORDER BY ord) FROM jsonb_array_elements(r.subject_scores) WITH ORDINALITY t(x,ord))) ORDER BY r.exam_date DESC,r.id) FROM page r),'[]'::jsonb)) INTO exams;
 END IF;
 RETURN result||jsonb_build_object('exams',exams);
END $$;

-- All writes have an idempotency receipt, and task submissions serialize with teacher approval.
CREATE OR REPLACE FUNCTION education_private.student_portal_write(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE s public.students:=education_private.student_portal_identity(o,a,l); t public.tasks; b record;
 key text:=(p->>'requestId')::uuid::text; op text:=p->>'operation'; prior public.homework_write_requests;
 n integer:=(p->>'questions')::integer; mins integer:=(p->>'minutes')::integer; lo integer:=(p->>'startPage')::integer; hi integer:=(p->>'endPage')::integer;
 today date:=(now() AT TIME ZONE 'Europe/Istanbul')::date; rid text; sub text; result jsonb; done boolean; was_done boolean; raw jsonb; task_id text:=p->>'taskId';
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
  SELECT x.* INTO t FROM public.tasks x WHERE x.organization_id=o AND x.education_level=l AND x.student_id=s.id AND x.id=task_id AND NOT x.is_deleted FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM education_private.student_portal_tasks(o,l,s.id) x WHERE x.id=task_id)
   OR EXISTS(SELECT 1 FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.task_id=task_id) THEN RAISE EXCEPTION 'Task not assigned' USING ERRCODE='42501'; END IF;
  IF t.verification_status='VERIFIED' THEN RAISE EXCEPTION 'Task locked' USING ERRCODE='PT409'; END IF;
  rid:=t.resource_id;sub:=t.subject_id;was_done:=t.is_completed;
  IF rid IS NOT NULL THEN
   SELECT * INTO b FROM education_private.student_portal_books(o,l,s.id) q WHERE q.id=rid AND q.subject_id=sub;
   IF NOT FOUND OR (t.start_page IS NOT NULL AND t.start_page<b.start_page) OR (t.end_page IS NOT NULL AND t.end_page>b.end_page) THEN RAISE EXCEPTION 'Book not assigned' USING ERRCODE='42501'; END IF;
  END IF;
  IF op='TEST' THEN
   IF t.task_type<>'TEST_TARGET' OR n<>0 OR lo IS NOT NULL OR jsonb_typeof(p->'entry') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid test' USING ERRCODE='22023'; END IF;
   raw:=education_private.assessment_rpc(o,a,l,'test_homework_submit',jsonb_build_object('key','student-portal-'||key,'input',jsonb_build_object('taskId',task_id,'entries',jsonb_build_array(p->'entry'||jsonb_build_object('minutes',mins,'notes',p->>'notes')))));
   IF raw->'task'->>'id' IS DISTINCT FROM task_id OR raw->'task'->>'education_level' IS DISTINCT FROM l::text OR raw->'task'->>'student_id' IS DISTINCT FROM s.id THEN RAISE EXCEPTION 'Test scope mismatch' USING ERRCODE='42501'; END IF;
   done:=(raw->'task'->>'is_completed')::boolean;
  ELSE
   IF NOT coalesce(CASE t.task_type WHEN 'PAGE_TARGET' THEN lo>=t.start_page AND hi<=t.end_page WHEN 'QUESTION_TARGET' THEN lo IS NULL AND n>0 WHEN 'DURATION_TARGET' THEN lo IS NULL AND mins>0 WHEN 'FREE_TASK' THEN lo IS NULL ELSE false END,false) THEN RAISE EXCEPTION 'Invalid task progress' USING ERRCODE='22023'; END IF;
  END IF;
 END IF;
 IF op<>'TEST' THEN
  INSERT INTO public.study_records(id,organization_id,education_level,student_id,resource_id,subject_id,task_id,studied_on,start_page,end_page,duration_minutes,actual_question_count,notes)
   VALUES('student-portal-'||gen_random_uuid(),o,l,s.id,rid,sub,CASE WHEN op='TASK' THEN task_id ELSE NULL END,today,lo,hi,mins,n,p->>'notes');
  IF op='TASK' THEN
   SELECT CASE t.task_type WHEN 'PAGE_TARGET' THEN coalesce(range_agg(int8range(r.start_page::bigint,r.end_page::bigint+1,'[)')) FILTER(WHERE r.start_page>0 AND r.end_page>=r.start_page) @> int8range(t.start_page::bigint,t.end_page::bigint+1,'[)'),false)
    WHEN 'QUESTION_TARGET' THEN coalesce(sum(r.actual_question_count),0)>=t.target_question_count
    WHEN 'DURATION_TARGET' THEN coalesce(sum(r.duration_minutes),0)>=t.target_duration_minutes ELSE true END INTO done
    FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s.id AND r.task_id=task_id AND NOT r.is_deleted;
   UPDATE public.tasks SET is_completed=done,status=CASE WHEN done AND was_done THEN t.status WHEN done AND today>coalesce(t.due_date,t.task_date) THEN 'LATE_COMPLETED' WHEN done THEN 'COMPLETED' ELSE 'IN_PROGRESS' END,
    student_completed_at=CASE WHEN done THEN coalesce(t.student_completed_at,now()) ELSE NULL END,original_task_date=CASE WHEN done THEN coalesce(t.original_task_date,t.task_date) ELSE t.original_task_date END,
    verification_status='PENDING',verified_by=NULL,teacher_verified_at=NULL,verification_note=NULL,updated_at=now() WHERE organization_id=o AND education_level=l AND id=task_id AND student_id=s.id;
  END IF;
 END IF;
 IF op<>'STUDY' AND done AND NOT was_done THEN
  INSERT INTO public.notifications(id,organization_id,user_id,education_level,related_student_id,related_task_id,type,title,message)
  SELECT 'notification-'||gen_random_uuid(),o,u.id,l,s.id,task_id,'TASK_COMPLETED','Ödev teslim edildi','Bir öğrenciniz ödevini tamamladı.'
  FROM public.teachers tp JOIN public.users u ON u.id=tp.user_id AND u.organization_id=o AND u.is_active AND u.role='TEACHER'
  WHERE tp.id=t.teacher_id AND tp.organization_id=o AND tp.education_level=l AND tp.is_active AND EXISTS(SELECT 1 FROM education_private.portal_visible_homework(o,u.id,l) v WHERE v.task_id=task_id AND v.student_id=s.id);
 END IF;
 result:=jsonb_build_object('educationLevel',l,'requestId',key,'taskId',CASE WHEN op='STUDY' THEN NULL ELSE task_id END,'completed',coalesce(done,false),'replayed',false);
 INSERT INTO public.homework_write_requests(organization_id,actor_id,education_level,operation,request_key,request_body,result) VALUES(o,a,l,'student-portal',key,p,result);
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION public.education_student_portal_snapshot(o text,a text,p_level public.education_level)
RETURNS jsonb LANGUAGE sql STABLE SET search_path TO '' AS $$ SELECT education_private.student_portal_snapshot(o,a,p_level) $$;
CREATE OR REPLACE FUNCTION public.education_student_portal_write(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SET search_path TO '' AS $$ SELECT education_private.student_portal_write(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.student_portal_identity(text,text,public.education_level),education_private.student_portal_books(text,public.education_level,text),education_private.student_portal_tasks(text,public.education_level,text),education_private.student_portal_snapshot(text,text,public.education_level),education_private.student_portal_write(text,text,public.education_level,jsonb),public.education_student_portal_snapshot(text,text,public.education_level),public.education_student_portal_write(text,text,public.education_level,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION education_private.student_portal_identity(text,text,public.education_level),education_private.student_portal_books(text,public.education_level,text),education_private.student_portal_tasks(text,public.education_level,text),education_private.student_portal_snapshot(text,text,public.education_level),education_private.student_portal_write(text,text,public.education_level,jsonb),public.education_student_portal_snapshot(text,text,public.education_level),public.education_student_portal_write(text,text,public.education_level,jsonb) TO service_role;
