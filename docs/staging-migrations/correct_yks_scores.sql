-- Apply after school exam analytics in staging.
CREATE OR REPLACE FUNCTION education_private.correct_yks_scores(o text,a text,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old_result education_private.yks_exam_results; updated jsonb:=p->'scores'; item jsonb; lim int;
BEGIN
 IF education_private.admin_yks_authorized(o,a) IS NOT TRUE THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO old_result FROM education_private.yks_exam_results r
 WHERE r.organization_id=o AND r.id::text=p->>'id' AND r.student_id=p->>'studentId'
 AND EXISTS(SELECT FROM education_private.admin_school_students(o,'HIGH_SCHOOL') s WHERE s.id=r.student_id)
 FOR UPDATE;
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF old_result.scores IS DISTINCT FROM p->'expected' OR old_result.title IS DISTINCT FROM p->>'title'
 OR old_result.exam_type IS DISTINCT FROM p->>'examType' OR old_result.exam_date IS DISTINCT FROM (p->>'examDate')::date
 THEN RAISE EXCEPTION 'Stale result' USING ERRCODE='PT409'; END IF;
 IF jsonb_typeof(updated) IS DISTINCT FROM 'array' OR jsonb_array_length(updated) NOT BETWEEN 1 AND 4
 OR jsonb_array_length(updated)<>(SELECT count(DISTINCT x->>'section') FROM jsonb_array_elements(updated) x)
 OR (old_result.exam_type='TYT' AND jsonb_array_length(updated)<>4)
 OR (old_result.exam_type='YDT' AND jsonb_array_length(updated)<>1) THEN RAISE invalid_parameter_value; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(updated) LOOP
  lim:=education_private.yks_section_limit(old_result.exam_type,item->>'section');
  IF lim IS NULL OR jsonb_typeof(item->'correct') IS DISTINCT FROM 'number' OR jsonb_typeof(item->'incorrect') IS DISTINCT FROM 'number'
  OR (item->>'correct')!~'^[0-9]{1,3}$' OR (item->>'incorrect')!~'^[0-9]{1,3}$'
  OR item-ARRAY['section','correct','incorrect']<>'{}'::jsonb
  OR (item->>'correct')::int+(item->>'incorrect')::int>lim THEN RAISE invalid_parameter_value; END IF;
 END LOOP;
 IF updated=old_result.scores THEN RAISE invalid_parameter_value; END IF;
 UPDATE education_private.yks_exam_results SET scores=updated WHERE organization_id=o AND id=old_result.id;
 INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
 VALUES(o,a,'YKS_RESULT_CORRECTED','EXAM_RESULT',old_result.id::text,jsonb_build_object('before',old_result.scores,'after',updated,'studentId',old_result.student_id));
 RETURN jsonb_build_object('id',old_result.id,'educationLevel','HIGH_SCHOOL');
END $$;
CREATE OR REPLACE FUNCTION public.education_correct_yks_scores(o text,a text,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT education_private.correct_yks_scores(o,a,p) $$;
REVOKE ALL ON FUNCTION public.education_correct_yks_scores(text,text,jsonb),education_private.correct_yks_scores(text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.education_correct_yks_scores(text,text,jsonb),education_private.correct_yks_scores(text,text,jsonb) TO service_role;