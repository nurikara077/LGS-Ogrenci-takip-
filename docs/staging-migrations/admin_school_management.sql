-- Staging only, same authenticated admin account and same teacher user across school levels.
CREATE OR REPLACE FUNCTION education_private.admin_school_levels(o text,a text)
RETURNS public.education_level[] LANGUAGE sql STABLE SET search_path TO ''
AS $$
 SELECT ARRAY(SELECT DISTINCT g.education_level FROM public.user_education_level_access g
 JOIN public.users u ON u.id=g.user_id AND u.organization_id=g.organization_id AND u.role='ADMIN' AND u.is_active
 WHERE g.organization_id=o AND g.user_id=a AND g.revoked_at IS NULL ORDER BY g.education_level)
$$;
CREATE OR REPLACE FUNCTION education_private.admin_school_access(o text,a text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE organization_id=o AND id=a AND role='ADMIN' AND is_active) THEN
  RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('allowedLevels',education_private.admin_school_levels(o,a));
END
$$;
-- Active school entities only. Explicit school level is authoritative; never infer private pupil level.
CREATE OR REPLACE FUNCTION education_private.admin_school_classes(o text,l public.education_level)
RETURNS SETOF public.classes LANGUAGE sql STABLE SET search_path TO ''
AS $$
 SELECT c.* FROM public.classes c WHERE c.organization_id=o AND c.education_level=l AND c.is_active
 AND ((l='MIDDLE_SCHOOL' AND c.grade_level BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND c.grade_level BETWEEN 9 AND 12))
$$;
CREATE OR REPLACE FUNCTION education_private.admin_school_students(o text,l public.education_level)
RETURNS TABLE(id text,name text,student_number text,class_id text,class_name text,grade_level integer)
LANGUAGE sql STABLE SET search_path TO ''
AS $$
 SELECT s.id,u.display_name,s.student_number,s.class_id,c.name,c.grade_level FROM public.students s
 JOIN public.users u ON u.id=s.user_id AND u.organization_id=o AND u.role='STUDENT' AND u.is_active
 LEFT JOIN education_private.admin_school_classes(o,l) c ON c.id=s.class_id
 WHERE s.organization_id=o AND s.education_level=l AND s.is_active AND (s.class_id IS NULL OR c.id IS NOT NULL)
$$;
-- A branch with any existing work or relation history is not rewritten to a different subject.
CREATE OR REPLACE FUNCTION education_private.admin_teacher_branch_editable(o text,l public.education_level,p text)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO ''
AS $$
 SELECT NOT EXISTS(SELECT 1 FROM public.teacher_class_relations WHERE organization_id=o AND education_level=l AND teacher_id=p)
  AND NOT EXISTS(SELECT 1 FROM public.teacher_student_relations WHERE organization_id=o AND education_level=l AND teacher_id=p)
  AND NOT EXISTS(SELECT 1 FROM public.tasks WHERE organization_id=o AND education_level=l AND teacher_id=p)
$$;
CREATE OR REPLACE FUNCTION education_private.admin_school_directory(o text,a text,l public.education_level,p_kind text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE grants public.education_level[]:=education_private.admin_school_levels(o,a); result jsonb;
BEGIN
 IF l IS NULL OR NOT(l=ANY(grants)) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('TEACHERS','CLASSES','STUDENTS','RESOURCES') THEN RAISE EXCEPTION 'Invalid directory' USING ERRCODE='22023'; END IF;
 WITH cls AS MATERIALIZED (SELECT * FROM education_private.admin_school_classes(o,l) WHERE p_kind IN ('TEACHERS','CLASSES')),
 clp AS (SELECT * FROM cls ORDER BY grade_level,name,id LIMIT 500),
 stu AS MATERIALIZED (SELECT * FROM education_private.admin_school_students(o,l) WHERE p_kind IN ('TEACHERS','STUDENTS')),
 stp AS (SELECT * FROM stu ORDER BY name,id LIMIT 1000),
 sub AS MATERIALIZED (SELECT id,name,code FROM public.subjects WHERE organization_id=o AND education_level=l AND is_active AND p_kind IN ('TEACHERS','RESOURCES')),
 sbp AS (SELECT * FROM sub ORDER BY name,id LIMIT 500),
 res AS MATERIALIZED (SELECT r.id,r.name,r.grade_level,r.subject_id,s.name AS subject_name,r.total_pages FROM public.resources r
  LEFT JOIN public.subjects s ON s.organization_id=o AND s.education_level=l AND s.id=r.subject_id
  WHERE p_kind='RESOURCES' AND r.organization_id=o AND r.education_level=l AND NOT r.is_deleted AND NOT r.is_archived
   AND ((l='MIDDLE_SCHOOL' AND r.grade_level BETWEEN 5 AND 8) OR (l='HIGH_SCHOOL' AND r.grade_level BETWEEN 9 AND 12))
   AND (r.subject_id IS NULL OR s.id IS NOT NULL)),
 rsp AS (SELECT * FROM res ORDER BY grade_level,name,id LIMIT 1000),
 accounts AS MATERIALIZED (SELECT u.id,u.display_name,u.email,t.id AS profile_id,t.branch_subject_id
 FROM public.users u LEFT JOIN public.teachers t ON t.organization_id=o AND t.user_id=u.id AND t.education_level=l AND t.is_active
 WHERE p_kind='TEACHERS' AND u.organization_id=o AND u.role='TEACHER' AND u.is_active),
 acp AS (SELECT * FROM accounts ORDER BY display_name,id LIMIT 500),
 tc AS MATERIALIZED (SELECT t.id,t.teacher_id,t.class_id AS target_id,c.name AS target_name,t.subject_id,s.name AS subject_name
 FROM public.teacher_class_relations t JOIN acp u ON u.profile_id=t.teacher_id
 JOIN public.classes c ON c.id=t.class_id AND c.organization_id=o AND c.education_level=l
 JOIN public.subjects s ON s.id=t.subject_id AND s.organization_id=o AND s.education_level=l
 WHERE t.organization_id=o AND t.education_level=l AND t.is_active),
 ts AS MATERIALIZED (SELECT t.id,t.teacher_id,t.student_id AS target_id,u.display_name AS target_name,t.relation_type
 FROM public.teacher_student_relations t JOIN acp ac ON ac.profile_id=t.teacher_id
 JOIN public.students s ON s.id=t.student_id AND s.organization_id=o AND s.education_level=l
 JOIN public.users u ON u.id=s.user_id AND u.organization_id=o
 WHERE t.organization_id=o AND t.education_level=l AND t.is_active AND t.relation_type IN ('PRIVATE_TUTOR','INSTITUTIONAL'))
 SELECT jsonb_build_object('educationLevel',l,'kind',p_kind,
  'allowedLevels',grants,
  'teachers',coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'name',x.display_name,'email',x.email,
   'profileId',x.profile_id,'branchId',x.branch_subject_id,'branchEditable',x.profile_id IS NULL OR education_private.admin_teacher_branch_editable(o,l,x.profile_id),
   'assignedLevels',ARRAY(SELECT z FROM unnest(education_private.teacher_assignment_levels(o,x.id)) z WHERE z=ANY(grants) ORDER BY z),
   'assignmentCount',(SELECT count(*) FROM tc WHERE teacher_id=x.profile_id)+(SELECT count(*) FROM ts WHERE teacher_id=x.profile_id),
   'assignments',coalesce((SELECT jsonb_agg(v ORDER BY v->>'kind',v->>'name',v->>'id') FROM (
    SELECT jsonb_build_object('id',t.id,'kind','CLASS','targetId',t.target_id,'name',t.target_name,'subjectId',t.subject_id,'subjectName',t.subject_name) v FROM tc t WHERE teacher_id=x.profile_id
    UNION ALL SELECT jsonb_build_object('id',t.id,'kind',CASE WHEN t.relation_type='PRIVATE_TUTOR' THEN 'PRIVATE_STUDENT' ELSE 'INSTITUTIONAL_STUDENT' END,'targetId',t.target_id,'name',t.target_name,'subjectId',NULL,'subjectName',NULL) FROM ts t WHERE teacher_id=x.profile_id
    ORDER BY v LIMIT 500) q),'[]'::jsonb)) ORDER BY x.display_name,x.id) FROM acp x),'[]'::jsonb),
  'teacherCount',(SELECT count(*) FROM accounts),
  'classes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'gradeLevel',grade_level) ORDER BY grade_level,name,id) FROM clp),'[]'::jsonb),'classCount',(SELECT count(*) FROM cls),
  'students',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'studentNumber',student_number,'classId',class_id,'className',class_name,'gradeLevel',grade_level) ORDER BY name,id) FROM stp),'[]'::jsonb),'studentCount',(SELECT count(*) FROM stu),
  'subjects',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'code',code) ORDER BY name,id) FROM sbp),'[]'::jsonb),'subjectCount',(SELECT count(*) FROM sub),
  'resources',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'gradeLevel',grade_level,'subjectId',subject_id,'subjectName',subject_name,'totalPages',total_pages) ORDER BY grade_level,name,id) FROM rsp),'[]'::jsonb),'resourceCount',(SELECT count(*) FROM res))
 INTO result; RETURN result;
END
$$;

CREATE TABLE IF NOT EXISTS education_private.admin_school_write_receipts(
 organization_id text NOT NULL REFERENCES public.organizations(id),
 request_id uuid NOT NULL, actor_id text NOT NULL REFERENCES public.users(id), education_level public.education_level NOT NULL,
 payload_hash text NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(organization_id,request_id)
);
ALTER TABLE education_private.admin_school_write_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE education_private.admin_school_write_receipts FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
CREATE OR REPLACE FUNCTION education_private.admin_school_mutate(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE key uuid:=(p->>'requestId')::uuid; op text:=p->>'operation'; account text:=p->>'teacherUserId';
 expected_profile text:=p->>'expectedProfileId'; expected_branch text:=p->>'expectedBranchId'; chosen_branch text:=p->>'branchId';
 target text:=p->>'targetId'; rel_id text:=p->>'relationId'; rel_kind text:=p->>'kind';
 name_value text:=btrim(p->>'name'); code_value text:=upper(btrim(p->>'code'));
 profile public.teachers; h text:=encode(sha256(convert_to(p::text,'UTF8')),'hex'); receipt education_private.admin_school_write_receipts;
 result jsonb; entity_id text; changed boolean:=true;
BEGIN
 IF l IS NULL OR NOT(l=ANY(education_private.admin_school_levels(o,a))) THEN RAISE EXCEPTION 'Admin school access required' USING ERRCODE='42501'; END IF;
 IF key IS NULL OR op IS NULL OR op NOT IN ('CREATE_SUBJECT','SET_BRANCH','ASSIGN','REVOKE') THEN RAISE EXCEPTION 'Invalid operation' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':admin-school:'||key::text,0));
 SELECT * INTO receipt FROM education_private.admin_school_write_receipts WHERE organization_id=o AND request_id=key;
 IF FOUND THEN
  IF receipt.actor_id<>a OR receipt.education_level<>l OR receipt.payload_hash<>h THEN RAISE EXCEPTION 'Changed request' USING ERRCODE='PT409'; END IF;
  RETURN receipt.result||jsonb_build_object('replayed',true);
 END IF;
 IF op='CREATE_SUBJECT' THEN
  IF name_value IS NULL OR length(name_value) NOT BETWEEN 1 AND 100 OR code_value IS NULL OR code_value!~'^[A-Z0-9_-]{1,20}$' THEN RAISE EXCEPTION 'Invalid subject' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(o||':school-subject:'||l::text,0));
  IF EXISTS(SELECT 1 FROM public.subjects WHERE organization_id=o AND education_level=l AND (lower(btrim(name))=lower(name_value) OR upper(btrim(code))=code_value)) THEN
   RAISE EXCEPTION 'Subject already exists' USING ERRCODE='PT409'; END IF;
  entity_id:='subject-school-'||key::text;
  INSERT INTO public.subjects(id,organization_id,education_level,name,code) VALUES(entity_id,o,l,name_value,code_value);
 ELSE
  -- Serialize profile/assignment edits for this same account; do not create a new login.
  PERFORM 1 FROM public.users WHERE organization_id=o AND id=account AND role='TEACHER' AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Teacher account unavailable' USING ERRCODE='42501'; END IF;
  SELECT * INTO profile FROM public.teachers WHERE organization_id=o AND education_level=l AND user_id=account AND is_active FOR UPDATE;
  IF profile.id IS DISTINCT FROM expected_profile OR profile.branch_subject_id IS DISTINCT FROM expected_branch THEN
   RAISE EXCEPTION 'Profile changed' USING ERRCODE='PT409'; END IF;
  IF op='SET_BRANCH' THEN
   IF NOT EXISTS(SELECT 1 FROM public.subjects WHERE organization_id=o AND education_level=l AND id=chosen_branch AND is_active) THEN
    RAISE EXCEPTION 'Subject outside scope' USING ERRCODE='42501'; END IF;
   IF profile.id IS NULL THEN
    entity_id:='teacher-school-'||key::text;
    INSERT INTO public.teachers(id,organization_id,education_level,user_id,branch_subject_id) VALUES(entity_id,o,l,account,chosen_branch);
   ELSIF profile.branch_subject_id IS NOT DISTINCT FROM chosen_branch THEN entity_id:=profile.id;changed:=false;
   ELSE
    IF NOT education_private.admin_teacher_branch_editable(o,l,profile.id) THEN RAISE EXCEPTION 'Branch locked by history' USING ERRCODE='PT409'; END IF;
    UPDATE public.teachers SET branch_subject_id=chosen_branch,updated_at=now() WHERE id=profile.id AND organization_id=o AND education_level=l;
    entity_id:=profile.id;
   END IF;
  ELSE
   IF profile.id IS NULL THEN RAISE EXCEPTION 'Profile required' USING ERRCODE='42501'; END IF;
   IF op='ASSIGN' THEN
    IF NOT EXISTS(SELECT 1 FROM public.subjects WHERE organization_id=o AND education_level=l AND id=profile.branch_subject_id AND is_active)
      OR target IS NULL OR rel_kind IS NULL OR rel_kind NOT IN ('CLASS','PRIVATE_STUDENT') THEN RAISE EXCEPTION 'Branch or target required' USING ERRCODE='22023'; END IF;
    IF rel_kind='CLASS' THEN
     IF NOT EXISTS(SELECT 1 FROM education_private.admin_school_classes(o,l) WHERE id=target) THEN RAISE EXCEPTION 'Class outside scope' USING ERRCODE='42501'; END IF;
     SELECT id INTO entity_id FROM public.teacher_class_relations WHERE organization_id=o AND education_level=l AND teacher_id=profile.id AND class_id=target AND subject_id=profile.branch_subject_id AND is_active;
     IF FOUND THEN changed:=false; ELSE
      entity_id:='teacher-class-'||key::text;
      INSERT INTO public.teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id) VALUES(entity_id,o,l,profile.id,target,profile.branch_subject_id);
     END IF;
    ELSE
     IF NOT EXISTS(SELECT 1 FROM education_private.admin_school_students(o,l) WHERE id=target) THEN RAISE EXCEPTION 'Pupil outside scope' USING ERRCODE='42501'; END IF;
     SELECT id INTO entity_id FROM public.teacher_student_relations WHERE organization_id=o AND education_level=l AND teacher_id=profile.id AND student_id=target AND relation_type='PRIVATE_TUTOR' AND is_active ORDER BY id LIMIT 1;
     IF FOUND THEN changed:=false; ELSE
      entity_id:='teacher-student-'||key::text;
      INSERT INTO public.teacher_student_relations(id,organization_id,education_level,teacher_id,student_id,relation_type) VALUES(entity_id,o,l,profile.id,target,'PRIVATE_TUTOR');
     END IF;
    END IF;
   ELSE
    IF rel_id IS NULL OR target IS NULL OR rel_kind IS NULL OR rel_kind NOT IN ('CLASS','PRIVATE_STUDENT','INSTITUTIONAL_STUDENT') THEN RAISE EXCEPTION 'Invalid relation' USING ERRCODE='22023'; END IF;
    IF rel_kind='CLASS' THEN
     UPDATE public.teacher_class_relations SET is_active=false,updated_at=now() WHERE id=rel_id AND organization_id=o AND education_level=l AND teacher_id=profile.id AND class_id=target AND is_active RETURNING id INTO entity_id;
    ELSE
     UPDATE public.teacher_student_relations SET is_active=false,updated_at=now() WHERE id=rel_id AND organization_id=o AND education_level=l AND teacher_id=profile.id AND student_id=target
      AND relation_type=CASE WHEN rel_kind='PRIVATE_STUDENT' THEN 'PRIVATE_TUTOR' ELSE 'INSTITUTIONAL' END AND is_active RETURNING id INTO entity_id;
    END IF;
    IF entity_id IS NULL THEN RAISE EXCEPTION 'Assignment changed or out of scope' USING ERRCODE='PT409'; END IF;
   END IF;
  END IF;
 END IF;
 IF changed THEN
  INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
   VALUES(o,a,'ADMIN_SCHOOL_'||op,CASE WHEN op='CREATE_SUBJECT' THEN 'SUBJECT' ELSE 'TEACHER_ASSIGNMENT' END,entity_id,
    jsonb_build_object('educationLevel',l,'teacherUserId',account,'targetId',target,'branchId',chosen_branch,'kind',rel_kind,'requestId',key));
 END IF;
 result:=jsonb_build_object('educationLevel',l,'requestId',key,'operation',op,'entityId',entity_id,'changed',changed,'replayed',false);
 INSERT INTO education_private.admin_school_write_receipts(organization_id,request_id,actor_id,education_level,payload_hash,result) VALUES(o,key,a,l,h,result);
 RETURN result;
END
$$;

CREATE OR REPLACE FUNCTION public.education_admin_school_access(o text,a text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.admin_school_access(o,a) $$;
CREATE OR REPLACE FUNCTION public.education_admin_school_directory(o text,a text,l public.education_level,p_kind text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.admin_school_directory(o,a,l,p_kind) $$;
CREATE OR REPLACE FUNCTION public.education_admin_school_mutate(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.admin_school_mutate(o,a,l,p) $$;
REVOKE ALL ON FUNCTION education_private.admin_school_levels(text,text),education_private.admin_school_access(text,text),education_private.admin_school_classes(text,public.education_level),
 education_private.admin_school_students(text,public.education_level),education_private.admin_teacher_branch_editable(text,public.education_level,text),
 education_private.admin_school_directory(text,text,public.education_level,text),education_private.admin_school_mutate(text,text,public.education_level,jsonb),
 public.education_admin_school_access(text,text),public.education_admin_school_directory(text,text,public.education_level,text),public.education_admin_school_mutate(text,text,public.education_level,jsonb)
 FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.admin_school_access(text,text),education_private.admin_school_directory(text,text,public.education_level,text),education_private.admin_school_mutate(text,text,public.education_level,jsonb),
 public.education_admin_school_access(text,text),public.education_admin_school_directory(text,text,public.education_level,text),public.education_admin_school_mutate(text,text,public.education_level,jsonb) TO service_role;
