-- Staging after school_homework_package_management.sql
CREATE OR REPLACE FUNCTION education_private.package_targets(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE k uuid:=(p->>'packageId')::uuid; h education_private.homework_packages;
 original jsonb; revised jsonb; prior jsonb; part jsonb; i int; next_id uuid; recipients jsonb;
BEGIN
 IF (l=ANY(education_private.teacher_assignment_levels(o,a))) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO h FROM education_private.homework_packages WHERE organization_id=o AND actor_id=a AND education_level=l AND id=k FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 SELECT request_body INTO original FROM public.homework_write_requests WHERE organization_id=o AND education_level=l AND actor_id=a AND operation='school-package' AND request_key=k::text;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF EXISTS(SELECT FROM education_private.homework_package_items x WHERE x.organization_id=o AND x.education_level=l AND x.package_id=k AND NOT EXISTS(
 SELECT FROM education_private.portal_visible_homework(o,a,l) v WHERE v.task_id=x.task_id AND v.student_id=x.student_id))
 THEN RAISE EXCEPTION 'Package no longer available' USING ERRCODE='PT409'; END IF;
 SELECT jsonb_agg(DISTINCT x.student_id ORDER BY x.student_id) INTO recipients FROM education_private.homework_package_items x WHERE x.organization_id=o AND x.education_level=l AND x.package_id=k;
 IF recipients IS NULL THEN RAISE insufficient_privilege; END IF;
 IF p->>'operation'='READ' THEN
  RETURN jsonb_build_object('parts',original->'parts','target',original->'target','studentCount',jsonb_array_length(recipients));
 END IF;
 revised:=p->'parts';
 IF p->>'operation' IS DISTINCT FROM 'REPLACE' OR jsonb_array_length(revised) IS DISTINCT FROM h.part_count OR revised=original->'parts' THEN RAISE invalid_parameter_value; END IF;
 FOR i IN 0..h.part_count-1 LOOP
  prior:=original->'parts'->i; part:=revised->i;
  IF part IS NOT DISTINCT FROM prior THEN CONTINUE; END IF;
  IF prior->>'kind' NOT IN ('PAGE','TEST','QUESTIONS') OR
   (prior - (CASE prior->>'kind' WHEN 'PAGE' THEN ARRAY['startPage','endPage'] WHEN 'TEST' THEN ARRAY['testSelections'] ELSE ARRAY['amount'] END))
   IS DISTINCT FROM (part - (CASE prior->>'kind' WHEN 'PAGE' THEN ARRAY['startPage','endPage'] WHEN 'TEST' THEN ARRAY['testSelections'] ELSE ARRAY['amount'] END))
  THEN RAISE invalid_parameter_value; END IF;
 END LOOP;
 -- The server generates a fresh key so a replay can never substitute another package.
 next_id:=gen_random_uuid();
 PERFORM education_private.manage_package(o,a,l,p||jsonb_build_object('operation','DELETE'));
 RETURN education_private.teacher_homework_package_create(o,a,l,original||jsonb_build_object(
 'requestId',next_id,'parts',revised,'title',h.title,'taskDate',h.task_date,'dueDate',h.due_date,
 'studentIds',recipients,'selectionMode',CASE WHEN original->'target'->>'recipientType'='CLASS' THEN 'SELECTED' ELSE 'ALL' END));
END $$;
CREATE OR REPLACE FUNCTION public.education_package_targets(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT education_private.package_targets(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.package_targets(text,text,public.education_level,jsonb),public.education_package_targets(text,text,public.education_level,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION education_private.package_targets(text,text,public.education_level,jsonb),public.education_package_targets(text,text,public.education_level,jsonb) TO service_role;
