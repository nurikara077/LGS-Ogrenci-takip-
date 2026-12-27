-- 122. Add bounded weekly pages; leave the dashboard and progress totals untouched.
-- Roll back the client first, then drop the two public wrappers and their private functions.
DO $migration$
DECLARE
 student_sql text:= (SELECT prosrc FROM pg_proc WHERE oid='education_private.student_portal_snapshot(text,text,public.education_level)'::regprocedure);
 teacher_sql text:= (SELECT prosrc FROM pg_proc WHERE oid='education_private.teacher_weekly_preview(text,text,public.education_level,text,date)'::regprocedure);
BEGIN
 -- Preserve the installed actor/level checks and the task JSON, including test revisions.
 IF position('ORDER BY task_date DESC,id LIMIT 500' in student_sql)=0 OR
    position('ORDER BY task_date,task_id LIMIT 500' in teacher_sql)=0 OR
    position('student_portal_identity' in student_sql)=0 OR position('portal_learning_students' in teacher_sql)=0 THEN
   RAISE EXCEPTION 'Unexpected weekly source';
 END IF;
 student_sql:=replace(student_sql,'FROM education_private.student_portal_tasks(o,l,s.id)', $filter$FROM education_private.student_portal_tasks(o,l,s.id) wk
 WHERE wk.task_date<=p_start+6 AND (wk.task_date>=p_start
 OR (wk.start_page>0 AND wk.end_page>0 AND coalesce(wk.due_date,wk.task_date)>=p_start
 AND (wk.control_date IS NULL OR wk.control_date<wk.task_date OR wk.control_date>=p_start))
 OR wk.control_date BETWEEN p_start AND p_start+6)$filter$);
 IF position('wk.task_date<=p_start' in student_sql)=0 THEN RAISE EXCEPTION 'Missing week filter'; END IF;
 student_sql:=replace(student_sql,'ORDER BY task_date DESC,id LIMIT 500','ORDER BY task_date,id LIMIT 500 OFFSET p_offset');
 teacher_sql:=replace(teacher_sql,'ORDER BY task_date,task_id LIMIT 500','ORDER BY task_date,task_id LIMIT 500 OFFSET p_offset');
 EXECUTE format('CREATE FUNCTION education_private.student_week_page(o text,a text,p_level public.education_level,p_start date,p_offset int) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '''' AS %L',student_sql);
 EXECUTE format('CREATE FUNCTION education_private.teacher_week_page(o text,a text,l public.education_level,p_student text,p_start date,p_offset int) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '''' AS %L',teacher_sql);
END $migration$;

CREATE FUNCTION public.education_student_week_page(o text,a text,p_level public.education_level,p_start date,p_offset int)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO '' AS $$
DECLARE j jsonb;
BEGIN
 IF p_level IS NULL OR p_start IS NULL OR extract(isodow FROM p_start)<>1 OR p_start NOT BETWEEN '2000-01-01' AND '2100-01-01' OR p_offset IS NULL OR p_offset<0 OR p_offset%500<>0 THEN RAISE EXCEPTION 'Invalid week' USING ERRCODE='22023'; END IF;
 j:=education_private.student_week_page(o,a,p_level,p_start,p_offset);
 RETURN jsonb_build_object('educationLevel',j->'educationLevel','userId',j->'userId','studentId',j->'studentId','weekStart',p_start,'taskCount',j->'taskCount','tasks',j->'tasks');
END $$;
CREATE FUNCTION public.education_teacher_week_page(o text,a text,l public.education_level,p_student text,p_start date,p_offset int)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 IF p_offset IS NULL OR p_offset<0 OR p_offset%500<>0 THEN RAISE EXCEPTION 'Invalid offset' USING ERRCODE='22023'; END IF;
 RETURN education_private.teacher_week_page(o,a,l,p_student,p_start,p_offset);
END $$;
REVOKE ALL ON FUNCTION education_private.student_week_page(text,text,public.education_level,date,int),
 education_private.teacher_week_page(text,text,public.education_level,text,date,int),
 public.education_student_week_page(text,text,public.education_level,date,int),
 public.education_teacher_week_page(text,text,public.education_level,text,date,int) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION education_private.student_week_page(text,text,public.education_level,date,int),
 education_private.teacher_week_page(text,text,public.education_level,text,date,int),
 public.education_student_week_page(text,text,public.education_level,date,int),
 public.education_teacher_week_page(text,text,public.education_level,text,date,int) TO service_role;
