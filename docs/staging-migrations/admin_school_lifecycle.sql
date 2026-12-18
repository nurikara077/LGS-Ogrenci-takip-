-- Staging only: service-only, school-scoped account lifecycle, transfer and class archive.
-- School history remains on its original student/profile/class IDs. No history is deleted.
CREATE OR REPLACE FUNCTION education_private.admin_lifecycle_version(o text,k text,entity text)
RETURNS text LANGUAGE sql STABLE SET search_path TO '' AS $$
 SELECT encode(sha256(convert_to(CASE k
 WHEN 'TEACHERS' THEN (SELECT jsonb_build_array(u.id,u.email,u.display_name,u.is_active,u.updated_at,
   (SELECT jsonb_agg(jsonb_build_array(t.id,t.is_active,t.updated_at) ORDER BY t.id) FROM public.teachers t WHERE t.organization_id=o AND t.user_id=u.id)) FROM public.users u WHERE u.organization_id=o AND u.id=entity AND u.role='TEACHER')
 WHEN 'STUDENTS' THEN (SELECT jsonb_build_array(s.id,u.id,u.display_name,u.email,u.is_active,u.updated_at,s.class_id,s.student_number,s.is_active,s.updated_at,
   (SELECT jsonb_agg(jsonb_build_array(x.id,x.education_level,x.is_active,x.updated_at) ORDER BY x.id) FROM public.students x WHERE x.organization_id=o AND x.user_id=u.id),
   (SELECT jsonb_agg(jsonb_build_array(g.education_level,g.revoked_at,g.granted_at) ORDER BY g.education_level) FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=u.id))
   FROM public.students s JOIN public.users u ON u.organization_id=o AND u.id=s.user_id AND u.role='STUDENT' WHERE s.organization_id=o AND s.id=entity)
 WHEN 'CLASSES' THEN (SELECT jsonb_build_array(c.id,c.name,c.grade_level,c.academic_year,c.is_active,c.updated_at,
   (SELECT count(*) FROM public.students s WHERE s.organization_id=o AND s.education_level=c.education_level AND s.class_id=c.id AND s.is_active),
   (SELECT count(*) FROM public.student_class_memberships m WHERE m.organization_id=o AND m.education_level=c.education_level AND m.class_id=c.id AND m.left_at IS NULL))
   FROM public.classes c WHERE c.organization_id=o AND c.id=entity) END::text,'UTF8')),'hex')
$$;

CREATE OR REPLACE FUNCTION education_private.admin_lifecycle_directory(o text,a text,l public.education_level,p_kind text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE grants public.education_level[]:=education_private.admin_school_levels(o,a); has_both boolean; result jsonb;
BEGIN
 IF l IS NULL OR NOT(l=ANY(grants)) OR p_kind NOT IN ('TEACHERS','STUDENTS','CLASSES') THEN RAISE EXCEPTION 'Admin scope required' USING ERRCODE='42501'; END IF;
 has_both:=grants @> ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[];
 WITH entries AS MATERIALIZED (
 SELECT u.id,u.display_name name,u.email info,u.is_active active,u.is_active account_active,education_private.admin_lifecycle_version(o,'TEACHERS',u.id) version,
   null::text class_id, null::text student_number,
   CASE WHEN NOT has_both THEN ARRAY[]::text[] WHEN u.is_active THEN ARRAY['RESET_TEACHER_PASSWORD'] ELSE ARRAY['REACTIVATE_TEACHER'] END ops
 FROM public.users u WHERE p_kind='TEACHERS' AND has_both AND u.organization_id=o AND u.role='TEACHER'
 UNION ALL
 SELECT s.id,u.display_name,coalesce(c.name,'Bireysel öğrenci'),s.is_active,u.is_active,education_private.admin_lifecycle_version(o,'STUDENTS',s.id),s.class_id,s.student_number,
   CASE WHEN s.is_active AND u.is_active AND education_private.admin_student_single_school(o,l,u.id) AND EXISTS(SELECT 1 FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=u.id AND g.education_level=l AND g.revoked_at IS NULL)
     THEN ARRAY['RESET_STUDENT_PASSWORD']||CASE WHEN has_both THEN ARRAY['TRANSFER_STUDENT'] ELSE ARRAY[]::text[] END
   WHEN s.is_active AND u.is_active AND has_both AND NOT education_private.admin_student_single_school(o,l,u.id) AND (s.class_id IS NULL OR c.is_active) THEN ARRAY['RESOLVE_STUDENT_LEVEL']
   WHEN NOT s.is_active AND NOT u.is_active AND NOT EXISTS(SELECT 1 FROM public.students x WHERE x.organization_id=o AND x.user_id=u.id AND x.is_active)
     AND NOT EXISTS(SELECT 1 FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=u.id AND g.revoked_at IS NULL)
     AND (has_both OR NOT EXISTS(SELECT 1 FROM public.students x WHERE x.organization_id=o AND x.user_id=u.id AND x.education_level<>l))
     THEN ARRAY['REACTIVATE_STUDENT']
   ELSE ARRAY[]::text[] END
 FROM public.students s JOIN public.users u ON u.organization_id=o AND u.id=s.user_id AND u.role='STUDENT'
 LEFT JOIN public.classes c ON c.organization_id=o AND c.education_level=l AND c.id=s.class_id
 WHERE p_kind='STUDENTS' AND s.organization_id=o AND s.education_level=l
 UNION ALL
 SELECT c.id,c.name,c.grade_level::text||'. sınıf · '||c.academic_year,c.is_active,c.is_active,
   education_private.admin_lifecycle_version(o,'CLASSES',c.id),NULL,NULL,
   CASE WHEN EXISTS(SELECT 1 FROM public.students s WHERE s.organization_id=o AND s.education_level=l AND s.class_id=c.id AND s.is_active)
      OR EXISTS(SELECT 1 FROM public.student_class_memberships m WHERE m.organization_id=o AND m.education_level=l AND m.class_id=c.id AND m.left_at IS NULL)
     THEN ARRAY[]::text[] WHEN c.is_active THEN ARRAY['ARCHIVE_CLASS'] ELSE ARRAY['RESTORE_CLASS'] END
 FROM public.classes c WHERE p_kind='CLASSES' AND c.organization_id=o AND c.education_level=l
 ), pg AS (SELECT * FROM entries ORDER BY name,id LIMIT 1000),
 dest AS MATERIALIZED (SELECT c.id,c.name,c.education_level,c.grade_level,c.academic_year FROM public.classes c WHERE p_kind='STUDENTS' AND c.organization_id=o AND c.education_level=ANY(grants) AND c.is_active),
 dp AS (SELECT * FROM dest ORDER BY education_level,grade_level,name,id LIMIT 1000)
 SELECT jsonb_build_object('educationLevel',l,'kind',p_kind,'allowedLevels',grants,'entryCount',(SELECT count(*) FROM entries),
 'entries',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'info',info,'active',active,'accountActive',account_active,'version',version,'classId',class_id,'studentNumber',student_number,'operations',ops) ORDER BY name,id) FROM pg),'[]'::jsonb),
 'destinationCount',(SELECT count(*) FROM dest),'destinations',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'educationLevel',education_level,'gradeLevel',grade_level,'academicYear',academic_year) ORDER BY education_level,grade_level,name,id) FROM dp),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

-- Close an old student episode, preserving its class pointer and its historical records.
CREATE OR REPLACE FUNCTION education_private.admin_close_student_episode(o text,l public.education_level,s text)
RETURNS void LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE cid text;
BEGIN
 SELECT class_id INTO cid FROM public.students WHERE organization_id=o AND education_level=l AND id=s FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Student unavailable' USING ERRCODE='42501'; END IF;
 IF cid IS NOT NULL THEN PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||cid,1)); END IF;
 UPDATE public.students SET is_active=false,updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND id=s;
 UPDATE public.student_class_memberships SET left_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND student_id=s AND left_at IS NULL;
 UPDATE public.teacher_student_relations SET is_active=false,updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND student_id=s AND is_active;
 UPDATE public.student_resource_assignments SET is_active=false,updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND student_id=s AND is_active;
END $$;

CREATE OR REPLACE FUNCTION education_private.admin_lifecycle_mutate(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE k uuid:=(p->>'requestId')::uuid; op text:=p->>'operation'; entity text:=p->>'entityId';
 grants public.education_level[]:=education_private.admin_school_levels(o,a); has_both boolean;
 h text:=encode(sha256(convert_to((p-'passwordHash')::text,'UTF8')),'hex'); receipt education_private.admin_school_write_receipts;
 u public.users; s public.students; c public.classes; other public.students; category text; uid text; result jsonb;
 target_level public.education_level; target_class text:=nullif(btrim(p->>'targetClassId'),''); new_number text:=nullif(btrim(p->>'studentNumber'),'');
 new_id text; pw text:=p->>'passwordHash'; fp text:=p->>'credentialFingerprint';
BEGIN
 IF l IS NULL OR NOT(l=ANY(grants)) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 has_both:=grants @> ARRAY['MIDDLE_SCHOOL','HIGH_SCHOOL']::public.education_level[];
 IF k IS NULL OR entity IS NULL OR op IS NULL OR op NOT IN ('RESET_TEACHER_PASSWORD','REACTIVATE_TEACHER','RESET_STUDENT_PASSWORD','REACTIVATE_STUDENT','TRANSFER_STUDENT','RESOLVE_STUDENT_LEVEL','ARCHIVE_CLASS','RESTORE_CLASS')
  OR coalesce(p->>'expectedVersion','')!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid operation' USING ERRCODE='22023'; END IF;
 IF op IN ('RESET_TEACHER_PASSWORD','REACTIVATE_TEACHER','TRANSFER_STUDENT','RESOLVE_STUDENT_LEVEL') AND NOT has_both THEN RAISE EXCEPTION 'Both schools required' USING ERRCODE='42501'; END IF;
 IF op IN ('RESET_TEACHER_PASSWORD','REACTIVATE_TEACHER','RESET_STUDENT_PASSWORD','REACTIVATE_STUDENT')
 AND (pw IS NULL OR pw!~'^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$' OR fp IS NULL OR fp!~'^[0-9a-f]{64}$') THEN RAISE EXCEPTION 'Invalid credential' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':admin-school:'||k::text,0));
 SELECT * INTO receipt FROM education_private.admin_school_write_receipts WHERE organization_id=o AND request_id=k;
 IF FOUND THEN
  IF receipt.actor_id<>a OR receipt.education_level<>l OR receipt.payload_hash<>h THEN RAISE EXCEPTION 'Changed request' USING ERRCODE='PT409'; END IF;
  RETURN receipt.result||jsonb_build_object('replayed',true);
 END IF;
 IF op IN ('ARCHIVE_CLASS','RESTORE_CLASS') THEN
  category:='CLASSES';
  PERFORM pg_advisory_xact_lock(hashtextextended(o||':school-class:'||l::text,0));
  SELECT * INTO c FROM public.classes WHERE organization_id=o AND education_level=l AND id=entity FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Class unavailable' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||entity,1));
  IF education_private.admin_lifecycle_version(o,category,entity) IS DISTINCT FROM p->>'expectedVersion'
  OR c.is_active IS DISTINCT FROM (op='ARCHIVE_CLASS') OR EXISTS(SELECT 1 FROM public.students x WHERE x.organization_id=o AND x.education_level=l AND x.class_id=entity AND x.is_active)
  OR EXISTS(SELECT 1 FROM public.student_class_memberships m WHERE m.organization_id=o AND m.education_level=l AND m.class_id=entity AND m.left_at IS NULL) THEN RAISE EXCEPTION 'Class changed or has active students' USING ERRCODE='PT409'; END IF;
  IF op='RESTORE_CLASS' AND EXISTS(SELECT 1 FROM public.classes x WHERE x.organization_id=o AND x.education_level=l AND x.academic_year=c.academic_year AND x.grade_level=c.grade_level AND lower(btrim(x.name))=lower(btrim(c.name)) AND x.id<>entity AND x.is_active) THEN RAISE EXCEPTION 'Class already exists' USING ERRCODE='PT409'; END IF;
  UPDATE public.teacher_class_relations SET is_active=false,updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND class_id=entity AND is_active;
  UPDATE public.class_resource_assignments SET is_active=false,updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND class_id=entity AND is_active;
  UPDATE public.classes SET is_active=(op='RESTORE_CLASS'),updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND id=entity;
 ELSIF op IN ('RESET_TEACHER_PASSWORD','REACTIVATE_TEACHER') THEN
  category:='TEACHERS';uid:=entity;
  SELECT * INTO u FROM public.users WHERE organization_id=o AND id=uid AND role='TEACHER' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Teacher unavailable' USING ERRCODE='42501'; END IF;
  IF education_private.admin_lifecycle_version(o,category,entity) IS DISTINCT FROM p->>'expectedVersion' OR u.is_active IS DISTINCT FROM (op='RESET_TEACHER_PASSWORD') THEN RAISE EXCEPTION 'Teacher changed' USING ERRCODE='PT409'; END IF;
  IF op='REACTIVATE_TEACHER' THEN
   -- Never revive old grants; the administrator explicitly chooses branch, class and student again.
   UPDATE public.teacher_class_relations r SET is_active=false,updated_at=clock_timestamp() WHERE r.organization_id=o AND r.is_active AND EXISTS(SELECT 1 FROM public.teachers t WHERE t.organization_id=o AND t.user_id=uid AND t.id=r.teacher_id);
   UPDATE public.teacher_student_relations r SET is_active=false,updated_at=clock_timestamp() WHERE r.organization_id=o AND r.is_active AND EXISTS(SELECT 1 FROM public.teachers t WHERE t.organization_id=o AND t.user_id=uid AND t.id=r.teacher_id);
   UPDATE public.teacher_resource_assignments r SET is_active=false,updated_at=clock_timestamp() WHERE r.organization_id=o AND r.is_active AND EXISTS(SELECT 1 FROM public.teachers t WHERE t.organization_id=o AND t.user_id=uid AND t.id=r.teacher_id);
   UPDATE public.teachers SET is_active=false,updated_at=clock_timestamp() WHERE organization_id=o AND user_id=uid AND is_active;
   UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=uid AND revoked_at IS NULL;
   UPDATE public.users SET is_active=true,updated_at=clock_timestamp() WHERE organization_id=o AND id=uid;
  END IF;
 ELSE
  category:='STUDENTS';
  SELECT * INTO s FROM public.students WHERE organization_id=o AND education_level=l AND id=entity FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student unavailable' USING ERRCODE='42501'; END IF;
  uid:=s.user_id;SELECT * INTO u FROM public.users WHERE organization_id=o AND id=uid AND role='STUDENT' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student user unavailable' USING ERRCODE='42501'; END IF;
  IF education_private.admin_lifecycle_version(o,category,entity) IS DISTINCT FROM p->>'expectedVersion' THEN RAISE EXCEPTION 'Student changed' USING ERRCODE='PT409'; END IF;
  IF op='REACTIVATE_STUDENT' THEN
   IF s.is_active OR u.is_active OR EXISTS(SELECT 1 FROM public.students x WHERE x.organization_id=o AND x.user_id=uid AND x.is_active)
    OR EXISTS(SELECT 1 FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=uid AND g.revoked_at IS NULL) THEN RAISE EXCEPTION 'Account not inactive or already linked' USING ERRCODE='PT409'; END IF;
   IF NOT has_both AND EXISTS(SELECT 1 FROM public.students x WHERE x.organization_id=o AND x.user_id=uid AND x.education_level<>l) THEN RAISE EXCEPTION 'Both schools required for historical account' USING ERRCODE='42501'; END IF;
   target_level:=l;
  ELSIF op='RESOLVE_STUDENT_LEVEL' THEN
   IF NOT s.is_active OR NOT u.is_active OR education_private.admin_student_single_school(o,l,uid) OR (s.class_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.classes cx WHERE cx.organization_id=o AND cx.education_level=l AND cx.id=s.class_id AND cx.is_active)) THEN RAISE EXCEPTION 'Conflict changed' USING ERRCODE='PT409'; END IF;
   target_level:=l;
   FOR other IN SELECT * FROM public.students x WHERE x.organization_id=o AND x.user_id=uid AND x.is_active AND x.id<>entity ORDER BY x.id FOR UPDATE LOOP
    PERFORM education_private.admin_close_student_episode(o,other.education_level,other.id);
   END LOOP;
  ELSE
   IF NOT s.is_active OR NOT u.is_active OR NOT education_private.admin_student_single_school(o,l,uid) OR NOT EXISTS(SELECT 1 FROM public.user_education_level_access g WHERE g.organization_id=o AND g.user_id=uid AND g.education_level=l AND g.revoked_at IS NULL) THEN RAISE EXCEPTION 'Student scope changed' USING ERRCODE='PT409'; END IF;
   target_level:=CASE WHEN op='TRANSFER_STUDENT' AND l='MIDDLE_SCHOOL' THEN 'HIGH_SCHOOL' WHEN op='TRANSFER_STUDENT' THEN 'MIDDLE_SCHOOL' ELSE l END;
  END IF;
  IF op IN ('TRANSFER_STUDENT','REACTIVATE_STUDENT') THEN
   IF p->>'targetLevel' IS DISTINCT FROM target_level::text OR length(new_number)>50 OR NOT (p ?& ARRAY['targetClassId','studentNumber']) THEN RAISE EXCEPTION 'Wrong destination' USING ERRCODE='22023'; END IF;
   IF target_class IS NOT NULL THEN
    SELECT * INTO c FROM public.classes WHERE organization_id=o AND education_level=target_level AND id=target_class AND is_active FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Destination class not active' USING ERRCODE='42501'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(o||':'||target_class,1));
   END IF;
   IF new_number IS NOT NULL AND EXISTS(SELECT 1 FROM public.students x WHERE x.organization_id=o AND x.education_level=target_level AND x.is_active AND x.id<>entity AND lower(btrim(x.student_number))=lower(new_number)) THEN RAISE EXCEPTION 'Student number used' USING ERRCODE='PT409'; END IF;
   PERFORM education_private.admin_close_student_episode(o,l,entity);
   IF op='TRANSFER_STUDENT' THEN
    new_id:='student-transfer-'||k::text;
    INSERT INTO public.students(id,organization_id,user_id,education_level,class_id,student_number,phone,parent_phone,notes,is_active) VALUES(new_id,o,uid,target_level,target_class,new_number,s.phone,s.parent_phone,s.notes,true);
   ELSE
    new_id:=entity;
    UPDATE public.students SET class_id=target_class,student_number=new_number,is_active=true,updated_at=clock_timestamp() WHERE organization_id=o AND education_level=l AND id=entity;
    -- A same-class reactivation does not fire the class-change trigger.
    IF target_class IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.student_class_memberships m WHERE m.organization_id=o AND m.education_level=l AND m.student_id=entity AND m.left_at IS NULL) THEN
     INSERT INTO public.student_class_memberships(organization_id,education_level,student_id,class_id,joined_at,verification_status,evidence,verified_by,verified_at)
       VALUES(o,l,entity,target_class,clock_timestamp(),'VERIFIED','ADMIN_STUDENT_REACTIVATED',a,clock_timestamp());
    END IF;
    UPDATE public.users SET is_active=true,updated_at=clock_timestamp() WHERE organization_id=o AND id=uid;
   END IF;
  END IF;
  IF op IN ('TRANSFER_STUDENT','REACTIVATE_STUDENT','RESOLVE_STUDENT_LEVEL') THEN
   UPDATE public.user_education_level_access SET revoked_at=now() WHERE organization_id=o AND user_id=uid AND education_level<>target_level AND revoked_at IS NULL;
   INSERT INTO public.user_education_level_access(organization_id,user_id,education_level,granted_by) VALUES(o,uid,target_level,a)
    ON CONFLICT(organization_id,user_id,education_level) DO UPDATE SET revoked_at=NULL,granted_by=a,granted_at=now();
  END IF;
 END IF;
 IF uid IS NOT NULL THEN
  IF op IN ('RESET_TEACHER_PASSWORD','REACTIVATE_TEACHER','RESET_STUDENT_PASSWORD','REACTIVATE_STUDENT') THEN
   INSERT INTO public.auth_credentials(user_id,password_hash,must_change_password) VALUES(uid,pw,true)
    ON CONFLICT(user_id) DO UPDATE SET password_hash=excluded.password_hash,must_change_password=true;
  END IF;
  -- Invalidate existing sessions even on transfers or ambiguity repair.
  UPDATE public.auth_sessions SET revoked_at=now() WHERE user_id=uid AND revoked_at IS NULL;
  UPDATE public.users SET updated_at=clock_timestamp() WHERE organization_id=o AND id=uid;
 END IF;
 INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
 VALUES(o,a,'ADMIN_SCHOOL_'||op,CASE category WHEN 'TEACHERS' THEN 'TEACHER_ACCOUNT' WHEN 'STUDENTS' THEN 'STUDENT' ELSE 'CLASS' END,entity,
 jsonb_build_object('educationLevel',l,'requestId',k,'targetLevel',target_level,'targetClassId',target_class,'newStudentId',new_id));
 result:=jsonb_build_object('educationLevel',l,'requestId',k,'operation',op,'entityId',entity,'newStudentId',new_id,'replayed',false);
 INSERT INTO education_private.admin_school_write_receipts(organization_id,request_id,actor_id,education_level,payload_hash,result) VALUES(o,k,a,l,h,result);
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION public.education_admin_lifecycle_directory(o text,a text,l public.education_level,p_kind text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path TO '' AS $$ SELECT education_private.admin_lifecycle_directory(o,a,l,p_kind) $$;
CREATE OR REPLACE FUNCTION public.education_admin_lifecycle_mutate(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SET search_path TO '' AS $$ SELECT education_private.admin_lifecycle_mutate(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.admin_lifecycle_version(text,text,text),education_private.admin_lifecycle_directory(text,text,public.education_level,text),education_private.admin_close_student_episode(text,public.education_level,text),education_private.admin_lifecycle_mutate(text,text,public.education_level,jsonb),public.education_admin_lifecycle_directory(text,text,public.education_level,text),public.education_admin_lifecycle_mutate(text,text,public.education_level,jsonb) FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.admin_lifecycle_directory(text,text,public.education_level,text),education_private.admin_lifecycle_mutate(text,text,public.education_level,jsonb),public.education_admin_lifecycle_directory(text,text,public.education_level,text),public.education_admin_lifecycle_mutate(text,text,public.education_level,jsonb) TO service_role;
