-- Atomic resource CSV imports. Reuse the existing validated, level-scoped single-row writes.
CREATE OR REPLACE FUNCTION education_private.admin_school_resource_import(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE k uuid:=(p->>'requestId')::uuid; h text:=encode(sha256(convert_to(p::text,'UTF8')),'hex');
 receipt education_private.admin_school_write_receipts; r jsonb; first_row jsonb; row_result jsonb; result jsonb; op text; ids uuid[]:=ARRAY[]::uuid[]; child uuid;
BEGIN
 IF l IS NULL OR NOT(l=ANY(education_private.admin_school_levels(o,a))) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 IF k IS NULL OR p->>'operation' IS DISTINCT FROM 'IMPORT_RESOURCE_ROWS' OR jsonb_typeof(p->'rows') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid import' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p->'rows') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid import count' USING ERRCODE='22023'; END IF;
 first_row:=p->'rows'->0;op:=first_row->>'operation';
 IF op IS NULL OR op NOT IN ('CREATE_RESOURCE','CREATE_RESOURCE_UNIT','CREATE_RESOURCE_TOPIC','SAVE_RESOURCE_TEST') THEN RAISE EXCEPTION 'Invalid import type' USING ERRCODE='22023'; END IF;
 ids:=array_append(ids,k);
 FOR r IN SELECT value FROM jsonb_array_elements(p->'rows') LOOP
  child:=(r->>'requestId')::uuid;
  IF child IS NULL OR child=ANY(ids) OR r->>'operation' IS DISTINCT FROM op OR
    (op<>'CREATE_RESOURCE' AND (r->>'resourceId' IS DISTINCT FROM first_row->>'resourceId' OR r->>'expectedVersion' IS DISTINCT FROM first_row->>'expectedVersion')) OR
    (op='SAVE_RESOURCE_TEST' AND (r->>'testId' IS NOT NULL OR r->>'expectedRevision' IS NOT NULL)) THEN
   RAISE EXCEPTION 'Invalid import row' USING ERRCODE='22023';
  END IF;
  ids:=array_append(ids,child);
 END LOOP;
 -- Lock request identities in stable order before any writes; receipts make retries safe.
 FOR child IN SELECT unnest(ids) ORDER BY 1 LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(o||':admin-school:'||child::text,0));
 END LOOP;
 SELECT * INTO receipt FROM education_private.admin_school_write_receipts WHERE organization_id=o AND request_id=k;
 IF FOUND THEN
  IF receipt.actor_id<>a OR receipt.education_level<>l OR receipt.payload_hash<>h THEN RAISE EXCEPTION 'Changed request' USING ERRCODE='PT409'; END IF;
  RETURN receipt.result||jsonb_build_object('replayed',true);
 END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(p->'rows') LOOP
  row_result:=education_private.admin_school_resource_mutate(o,a,l,r);
  IF row_result->>'replayed'<>'false' OR row_result->>'changed'<>'true' THEN RAISE EXCEPTION 'Import row already used' USING ERRCODE='PT409'; END IF;
 END LOOP;
 result:=jsonb_build_object('educationLevel',l,'requestId',k,'operation','IMPORT_RESOURCE_ROWS','entityId',k,'changed',true,'replayed',false);
 INSERT INTO education_private.admin_school_write_receipts(organization_id,request_id,actor_id,education_level,payload_hash,result) VALUES(o,k,a,l,h,result);
 RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION public.education_admin_school_resource_import(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.admin_school_resource_import(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.admin_school_resource_import(text,text,public.education_level,jsonb),public.education_admin_school_resource_import(text,text,public.education_level,jsonb) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.admin_school_resource_import(text,text,public.education_level,jsonb),public.education_admin_school_resource_import(text,text,public.education_level,jsonb) TO service_role;
