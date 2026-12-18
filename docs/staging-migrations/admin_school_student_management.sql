-- Active student record administration, with verified school and preserved class history.
CREATE OR REPLACE FUNCTION education_private.admin_student_version(s public.students,u public.users)
RETURNS text LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT encode(sha256(convert_to(jsonb_build_array(s.id,s.class_id,s.student_number,s.phone,s.parent_phone,s.notes,s.is_active,s.updated_at,u.display_name,u.email,u.is_active,u.updated_at)::text,'UTF8')),'hex')
$$;
CREATE OR REPLACE FUNCTION education_private.admin_student_single_school(o text,l public.education_level,u text)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM public.students s WHERE s.organization_id=o AND s.user_id=u AND s.education_level<>l AND s.is_active)
 AND NOT EXISTS(SELECT 1 FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=u AND g.education_level<>l AND g.revoked_at IS NULL)
$$;
CREATE OR REPLACE FUNCTION education_private.admin_student_class_move_allowed(o text,l public.education_level,s text)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM public.teacher_student_relations r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=s AND r.relation_type='INSTITUTIONAL' AND r.is_active)
$$;
CREATE OR REPLACE FUNCTION education_private.admin_school_student_directory(o text,a text,l public.education_level)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE grants public.education_level[]:=education_private.admin_school_levels(o,a); result jsonb;
BEGIN
 IF l IS NULL OR NOT(l=ANY(grants)) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 WITH cls AS MATERIALIZED (SELECT * FROM education_private.admin_school_classes(o,l)),
 cp AS (SELECT * FROM cls ORDER BY grade_level,name,academic_year,id LIMIT 500),
 stu AS MATERIALIZED (
 SELECT s.id,u.display_name name,s.student_number,s.class_id,c.name class_name,c.grade_level,
 u.email,s.phone,s.parent_phone,s.notes,education_private.admin_student_version(s,u) version,
 education_private.admin_student_single_school(o,l,u.id) "singleSchool",
 education_private.admin_student_class_move_allowed(o,l,s.id) "canMove"
 FROM public.students s JOIN public.users u ON u.organization_id=o AND u.id=s.user_id AND u.role='STUDENT' AND u.is_active
 LEFT JOIN cls c ON c.id=s.class_id
 WHERE s.organization_id=o AND s.education_level=l AND s.is_active AND (s.class_id IS NULL OR c.id IS NOT NULL)),
 sp AS (SELECT * FROM stu ORDER BY name,id LIMIT 1000)
 SELECT jsonb_build_object('educationLevel',l,'kind','STUDENTS','allowedLevels',grants,
 'teachers','[]'::jsonb,'teacherCount',0,'subjects','[]'::jsonb,'subjectCount',0,'resources','[]'::jsonb,'resourceCount',0,
 'classes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'gradeLevel',grade_level,'academicYear',academic_year) ORDER BY grade_level,name,academic_year,id) FROM cp),'[]'::jsonb),
 'classCount',(SELECT count(*) FROM cls),
 'students',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'studentNumber',student_number,'classId',class_id,'className',class_name,'gradeLevel',grade_level,
 'edit',jsonb_build_object('email',email,'phone',phone,'parentPhone',parent_phone,'notes',notes,'version',version,'singleSchool',"singleSchool",'canMove',"canMove")) ORDER BY name,id) FROM sp),'[]'::jsonb),
 'studentCount',(SELECT count(*) FROM stu)) INTO result;
 RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION education_private.admin_school_student_mutate(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE k uuid:=(p->>'requestId')::uuid; op text:=p->>'operation'; grants public.education_level[]:=education_private.admin_school_levels(o,a);
 h text:=encode(sha256(convert_to((p-'passwordHash')::text,'UTF8')),'hex'); receipt education_private.admin_school_write_receipts;
 entity text; uid text; name_value text:=btrim(p->>'name'); email_value text:=lower(btrim(p->>'email'));
 pw text:=p->>'passwordHash'; fingerprint text:=p->>'credentialFingerprint';
 target text:=nullif(btrim(p->>'classId'),''); number_value text:=nullif(btrim(p->>'studentNumber'),''); phone_value text:=nullif(btrim(p->>'phone'),'');
 parent_value text:=nullif(btrim(p->>'parentPhone'),''); notes_value text:=nullif(btrim(p->>'notes'),'');
 s public.students; u public.users; result jsonb; changed boolean:=true; old_class text;
BEGIN
 IF l IS NULL OR NOT(l=ANY(grants)) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 IF k IS NULL OR op IS NULL OR op NOT IN ('CREATE_STUDENT','UPDATE_STUDENT','DEACTIVATE_STUDENT') THEN RAISE EXCEPTION 'Invalid student operation' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':admin-school:'||k::text,0));
 SELECT * INTO receipt FROM education_private.admin_school_write_receipts WHERE organization_id=o AND request_id=k;
 IF FOUND THEN
  IF receipt.actor_id<>a OR receipt.education_level<>l OR receipt.payload_hash<>h THEN RAISE EXCEPTION 'Changed request' USING ERRCODE='PT409'; END IF;
  RETURN receipt.result||jsonb_build_object('replayed',true);
 END IF;
 IF op<>'DEACTIVATE_STUDENT' THEN
  IF name_value IS NULL OR length(name_value) NOT BETWEEN 2 AND 120 OR length(number_value)>50 OR length(phone_value)>40 OR length(parent_value)>40 OR length(notes_value)>1000
   OR NOT(p ?& ARRAY['classId','studentNumber','phone','parentPhone','notes']) THEN RAISE EXCEPTION 'Invalid student fields' USING ERRCODE='22023'; END IF;
  IF target IS NOT NULL THEN
   PERFORM 1 FROM public.classes WHERE organization_id=o AND education_level=l AND id=target AND is_active
    AND ((l='MIDDLE_SCHOOL' AND grade_level BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND grade_level BETWEEN 9 AND 12)) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Class outside scope' USING ERRCODE='42501'; END IF;
  END IF;
 END IF;
 IF op='CREATE_STUDENT' THEN
  IF email_value IS NULL OR length(email_value)>254 OR email_value!~'^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$'
   OR pw IS NULL OR pw!~'^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$' OR fingerprint IS NULL OR fingerprint!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid account' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('education-email:'||email_value,0));
  IF EXISTS(SELECT 1 FROM public.users WHERE lower(email)=email_value) THEN RAISE EXCEPTION 'Email unavailable' USING ERRCODE='PT409'; END IF;
  uid:='student-user-'||k::text;entity:='student-school-'||k::text;
  INSERT INTO public.users(id,organization_id,email,display_name,role,is_active) VALUES(uid,o,email_value,name_value,'STUDENT',true);
  INSERT INTO public.auth_credentials(user_id,password_hash,must_change_password) VALUES(uid,pw,true);
  -- The legacy users trigger grants middle school by default. Remove that implicit grant from a new high-school account in the same transaction.
  UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=uid AND education_level<>l AND revoked_at IS NULL;
  INSERT INTO public.user_education_level_access(organization_id,user_id,education_level,granted_by) VALUES(o,uid,l,a)
   ON CONFLICT(organization_id,user_id,education_level) DO UPDATE SET revoked_at=NULL,granted_by=a,granted_at=now();
  INSERT INTO public.students(id,organization_id,user_id,education_level,class_id,student_number,phone,parent_phone,notes)
   VALUES(entity,o,uid,l,target,number_value,phone_value,parent_value,notes_value);
 ELSE
  SELECT * INTO s FROM public.students WHERE organization_id=o AND education_level=l AND id=p->>'studentId' AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student unavailable' USING ERRCODE='42501'; END IF;
  SELECT * INTO u FROM public.users WHERE organization_id=o AND id=s.user_id AND role='STUDENT' AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student account unavailable' USING ERRCODE='42501'; END IF;
  IF education_private.admin_student_version(s,u) IS DISTINCT FROM p->>'expectedVersion' THEN RAISE EXCEPTION 'Student changed' USING ERRCODE='PT409'; END IF;
  entity:=s.id;uid:=u.id;old_class:=s.class_id;
  IF op='UPDATE_STUDENT' THEN
   IF name_value IS DISTINCT FROM u.display_name AND NOT education_private.admin_student_single_school(o,l,uid) THEN RAISE EXCEPTION 'Shared account name locked' USING ERRCODE='PT409'; END IF;
   IF target IS DISTINCT FROM s.class_id AND NOT education_private.admin_student_class_move_allowed(o,l,entity) THEN RAISE EXCEPTION 'Review institutional relation before class change' USING ERRCODE='PT409'; END IF;
   changed:=ROW(name_value,target,number_value,phone_value,parent_value,notes_value) IS DISTINCT FROM ROW(u.display_name,s.class_id,s.student_number,s.phone,s.parent_phone,s.notes);
   IF changed THEN
    IF name_value IS DISTINCT FROM u.display_name THEN UPDATE public.users SET display_name=name_value,updated_at=now() WHERE organization_id=o AND id=uid; END IF;
    UPDATE public.students SET class_id=target,student_number=number_value,phone=phone_value,parent_phone=parent_value,notes=notes_value,updated_at=now()
    WHERE organization_id=o AND education_level=l AND id=entity;
   END IF;
  ELSE
   IF NOT education_private.admin_student_single_school(o,l,uid) THEN RAISE EXCEPTION 'Shared student account locked' USING ERRCODE='PT409'; END IF;
   -- Retain class and task references, close membership interval and active direct relations.
   IF old_class IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||old_class,1)); END IF;
   UPDATE public.students SET is_active=false,updated_at=now() WHERE organization_id=o AND education_level=l AND id=entity;
   UPDATE public.users SET is_active=false,updated_at=now() WHERE organization_id=o AND id=uid;
   UPDATE public.student_class_memberships SET left_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND student_id=entity AND left_at IS NULL;
   UPDATE public.teacher_student_relations SET is_active=false,updated_at=now() WHERE organization_id=o AND education_level=l AND student_id=entity AND is_active;
   UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=uid AND education_level=l AND revoked_at IS NULL;
   UPDATE public.auth_sessions SET revoked_at=now() WHERE user_id=uid AND revoked_at IS NULL;
  END IF;
 END IF;
 IF changed THEN INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
  VALUES(o,a,'ADMIN_SCHOOL_'||op,'STUDENT',entity,jsonb_build_object('educationLevel',l,'requestId',k,'previousClassId',old_class,'classId',CASE WHEN op='DEACTIVATE_STUDENT' THEN old_class ELSE target END)); END IF;
 result:=jsonb_build_object('educationLevel',l,'requestId',k,'operation',op,'entityId',entity,'changed',changed,'replayed',false);
 INSERT INTO education_private.admin_school_write_receipts(organization_id,request_id,actor_id,education_level,payload_hash,result) VALUES(o,k,a,l,h,result);
 RETURN result;
END
$$;
CREATE OR REPLACE FUNCTION public.education_admin_school_student_directory(o text,a text,l public.education_level)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.admin_school_student_directory(o,a,l) $$;
CREATE OR REPLACE FUNCTION public.education_admin_school_student_mutate(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.admin_school_student_mutate(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.admin_student_version(public.students,public.users),education_private.admin_student_single_school(text,public.education_level,text),education_private.admin_student_class_move_allowed(text,public.education_level,text),education_private.admin_school_student_directory(text,text,public.education_level),education_private.admin_school_student_mutate(text,text,public.education_level,jsonb),public.education_admin_school_student_directory(text,text,public.education_level),public.education_admin_school_student_mutate(text,text,public.education_level,jsonb) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.admin_school_student_directory(text,text,public.education_level),education_private.admin_school_student_mutate(text,text,public.education_level,jsonb),public.education_admin_school_student_directory(text,text,public.education_level),public.education_admin_school_student_mutate(text,text,public.education_level,jsonb) TO service_role;
