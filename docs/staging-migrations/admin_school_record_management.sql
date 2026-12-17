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
CREATE OR REPLACE FUNCTION public.education_admin_school_record_mutate(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.admin_school_record_mutate(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.admin_school_record_mutate(text,text,public.education_level,jsonb),public.education_admin_school_record_mutate(text,text,public.education_level,jsonb) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.admin_school_record_mutate(text,text,public.education_level,jsonb),public.education_admin_school_record_mutate(text,text,public.education_level,jsonb) TO service_role;
