-- Staging, after advanced_school_homework.sql
CREATE OR REPLACE FUNCTION education_private.manage_package(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 prior_flag text:=current_setting('app.test_homework_task_write',true);
 k uuid:=(p->>'packageId')::uuid; h education_private.homework_packages;
 removing boolean:=(p->>'operation')='DELETE'; ids text[]; n int; students int;
 new_title text:=btrim(p->>'title'); starts date:=(p->>'taskDate')::date; ends date:=(p->>'dueDate')::date;
BEGIN
 IF (l=ANY(education_private.teacher_assignment_levels(o,a))) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO h FROM education_private.homework_packages WHERE organization_id=o AND education_level=l AND actor_id=a AND id=k FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF removing IS NULL OR p->>'operation' NOT IN ('EDIT','DELETE') OR
   (NOT removing AND (new_title IS NULL OR length(new_title) NOT BETWEEN 1 AND 120 OR starts IS NULL OR ends IS NULL OR starts>ends))
 THEN RAISE invalid_parameter_value; END IF;
 IF h.title IS DISTINCT FROM p->>'oldTitle' OR h.task_date IS DISTINCT FROM (p->>'oldStart')::date OR h.due_date IS DISTINCT FROM (p->>'oldDue')::date
 THEN RAISE EXCEPTION 'Stale package' USING ERRCODE='PT409'; END IF;
 SELECT array_agg(task_id ORDER BY task_id),count(DISTINCT student_id) INTO ids,students
 FROM education_private.homework_package_items WHERE organization_id=o AND education_level=l AND package_id=k;
 PERFORM t.id FROM public.tasks t WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids) ORDER BY t.id FOR UPDATE;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n=0 OR n<>students*h.part_count OR n<>cardinality(ids) OR EXISTS(
   SELECT FROM education_private.homework_package_items i
   WHERE i.organization_id=o AND i.education_level=l AND i.package_id=k AND NOT EXISTS(
    SELECT FROM education_private.portal_visible_homework(o,a,l) v WHERE v.task_id=i.task_id AND v.student_id=i.student_id))
 THEN RAISE insufficient_privilege; END IF;
 PERFORM set_config('app.test_homework_task_write','on',true);
 UPDATE public.tasks t SET
  title=CASE WHEN removing THEN t.title ELSE new_title||substring(t.title FROM length(h.title)+1) END,
  task_date=CASE WHEN removing THEN t.task_date ELSE starts END,
  due_date=CASE WHEN removing THEN t.due_date ELSE ends END,
  is_deleted=removing,deleted_at=CASE WHEN removing THEN now() ELSE NULL END,updated_at=now()
 WHERE t.organization_id=o AND t.education_level=l AND t.id=ANY(ids) AND NOT t.is_deleted
 AND t.task_date=h.task_date AND t.due_date=h.due_date AND left(t.title,length(h.title))=h.title
 AND t.status='PLANNED' AND NOT t.is_completed AND t.student_completed_at IS NULL
 AND t.verification_status='PENDING' AND t.weekly_plan_id IS NULL
 AND NOT EXISTS(SELECT FROM public.study_records s WHERE s.organization_id=o AND s.education_level=l AND s.task_id=t.id AND NOT s.is_deleted)
 AND NOT EXISTS(SELECT FROM public.student_test_progress r WHERE r.organization_id=o AND r.education_level=l AND r.task_id=t.id)
 AND NOT EXISTS(SELECT FROM public.class_task_prejoin_task_evaluations e WHERE e.organization_id=o AND e.task_id=t.id);
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>cardinality(ids) THEN RAISE EXCEPTION 'Locked package' USING ERRCODE='PT409'; END IF;
 IF removing THEN
  UPDATE public.task_tests SET inactive_at=now() WHERE organization_id=o AND education_level=l AND task_id=ANY(ids) AND inactive_at IS NULL;
 ELSE
  UPDATE education_private.homework_packages SET title=new_title,task_date=starts,due_date=ends WHERE organization_id=o AND education_level=l AND id=k;
 END IF;
 PERFORM set_config('app.test_homework_task_write',coalesce(prior_flag,'off'),true);
 RETURN jsonb_build_object('packageId',k,'students',students,'tasks',n,'operation',p->>'operation','educationLevel',l);
END $$;
CREATE OR REPLACE FUNCTION public.education_teacher_manage_package(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT education_private.manage_package(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.manage_package(text,text,public.education_level,jsonb),public.education_teacher_manage_package(text,text,public.education_level,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION education_private.manage_package(text,text,public.education_level,jsonb),public.education_teacher_manage_package(text,text,public.education_level,jsonb) TO service_role;
