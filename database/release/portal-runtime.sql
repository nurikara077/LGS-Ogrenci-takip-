-- The four operations below run with RLS under a non-login, non-owner role.
CREATE FUNCTION education_private.assessment_rpc(p_org text,p_actor text,p_level public.education_level,p_operation text,p_args jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET row_security=on
SET lgs.catalog_scope='' SET lgs.assessment_scope='on' AS $body$
DECLARE k text:=p_args->>'key'; payload jsonb:=p_args->'input';
BEGIN
 PERFORM education_private.set_catalog_scope(p_org,p_actor,p_level);
 IF p_level='HIGH_SCHOOL' AND k IS NOT NULL THEN k:=md5('HIGH_SCHOOL:'||k); END IF;
 CASE p_operation
 WHEN 'test_homework_create' THEN RETURN education_private.test_homework_create(p_org,p_actor,k,payload);
 WHEN 'test_homework_submit' THEN RETURN education_private.test_homework_submit(p_org,p_actor,k,payload);
 WHEN 'test_homework_manage' THEN RETURN education_private.test_homework_manage(p_org,p_actor,payload);
 WHEN 'test_homework_approval' THEN RETURN education_private.test_homework_approval(p_org,p_actor,p_args->>'task_id',(p_args->>'approved')::boolean,p_args->>'expected');
 ELSE RAISE EXCEPTION 'Unsupported assessment operation' USING ERRCODE='42501';
 END CASE;
END $body$;
GRANT CREATE ON SCHEMA education_private TO lgs_education_runtime;
ALTER FUNCTION education_private.assessment_rpc(text,text,public.education_level,text,jsonb) OWNER TO lgs_education_runtime;
REVOKE CREATE ON SCHEMA education_private FROM lgs_education_runtime;
