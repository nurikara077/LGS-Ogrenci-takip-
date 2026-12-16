-- Staging only. Keep LGS imports intact. YKS has explicit, independent test sections.
CREATE TABLE IF NOT EXISTS education_private.yks_exam_results (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id text NOT NULL REFERENCES public.organizations(id),
 education_level public.education_level NOT NULL DEFAULT 'HIGH_SCHOOL' CHECK(education_level='HIGH_SCHOOL'),
 student_id text NOT NULL,
 exam_type text NOT NULL CHECK(exam_type IN ('TYT','AYT','YDT')),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120),
 exam_date date NOT NULL,
 scores jsonb NOT NULL CHECK(jsonb_typeof(scores)='array' AND jsonb_array_length(scores) BETWEEN 1 AND 4),
 created_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 request_key uuid NOT NULL,
 FOREIGN KEY(organization_id,education_level,student_id) REFERENCES public.students(organization_id,education_level,id),
 UNIQUE(organization_id,student_id,exam_type,exam_date,title),
 UNIQUE(organization_id,request_key,student_id)
);
CREATE INDEX IF NOT EXISTS yks_exam_student_date_idx ON education_private.yks_exam_results(organization_id,student_id,exam_date DESC,id);
CREATE TABLE IF NOT EXISTS education_private.yks_import_receipts (
 organization_id text NOT NULL REFERENCES public.organizations(id),
 request_key uuid NOT NULL,
 actor_id text NOT NULL REFERENCES public.users(id),
 payload_hash text NOT NULL,
 saved_count integer NOT NULL CHECK(saved_count BETWEEN 1 AND 100),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,request_key)
);
ALTER TABLE education_private.yks_exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE education_private.yks_import_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE education_private.yks_exam_results,education_private.yks_import_receipts FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
CREATE OR REPLACE FUNCTION education_private.yks_section_limit(p_type text,p_section text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO ''
AS $$
 SELECT CASE
 WHEN p_type='TYT' AND p_section IN ('TURKISH','MATH') THEN 40
 WHEN p_type='TYT' AND p_section IN ('SOCIAL','SCIENCE') THEN 20
 WHEN p_type='AYT' AND p_section IN ('LITERATURE_SOCIAL1','SOCIAL2','MATH','SCIENCE') THEN 40
 WHEN p_type='YDT' AND p_section='LANGUAGE' THEN 80
 ELSE NULL END
$$;
CREATE OR REPLACE FUNCTION education_private.admin_yks_authorized(o text,a text)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO ''
AS $$
 SELECT EXISTS (SELECT 1 FROM public.users u JOIN public.user_education_level_access g ON g.organization_id=o AND g.user_id=u.id AND g.education_level='HIGH_SCHOOL' AND g.revoked_at IS NULL
  WHERE u.organization_id=o AND u.id=a AND u.role='ADMIN' AND u.is_active)
$$;
CREATE OR REPLACE FUNCTION education_private.admin_yks_students(o text,a text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE output jsonb;
BEGIN
 IF NOT education_private.admin_yks_authorized(o,a) THEN RAISE EXCEPTION 'Admin high school access required' USING ERRCODE='42501'; END IF;
 WITH v AS MATERIALIZED(SELECT s.id,u.display_name AS name,s.student_number,c.name AS class_name FROM public.students s
  JOIN public.users u ON u.id=s.user_id AND u.organization_id=o AND u.role='STUDENT' AND u.is_active
  LEFT JOIN public.classes c ON c.id=s.class_id AND c.organization_id=o AND c.education_level='HIGH_SCHOOL' AND c.is_active AND c.grade_level BETWEEN 9 AND 12
  WHERE s.organization_id=o AND s.education_level='HIGH_SCHOOL' AND s.is_active AND (s.class_id IS NULL OR c.id IS NOT NULL)),
 p AS (SELECT * FROM v ORDER BY name,id LIMIT 1000)
 SELECT jsonb_build_object('educationLevel','HIGH_SCHOOL','studentCount',(SELECT count(*) FROM v),
  'students',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'studentNumber',student_number,'className',class_name) ORDER BY name,id) FROM p),'[]'::jsonb))
 INTO output;
 RETURN output;
END
$$;
CREATE OR REPLACE FUNCTION education_private.admin_yks_create(o text,a text,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE key uuid:=(p->>'requestId')::uuid; kind text:=p->>'examType'; exam_title text:=btrim(p->>'title'); exam_day date:=(p->>'examDate')::date;
 row_data jsonb; scores jsonb; score jsonb; student text; lim integer; right_n integer; wrong_n integer;
 n integer; h text:=encode(sha256(convert_to(p::text,'UTF8')),'hex'); receipt education_private.yks_import_receipts; result_id uuid;
BEGIN
 IF NOT education_private.admin_yks_authorized(o,a) THEN RAISE EXCEPTION 'Admin high school access required' USING ERRCODE='42501'; END IF;
 IF key IS NULL OR kind IS NULL OR kind NOT IN ('TYT','AYT','YDT') OR exam_title IS NULL OR length(exam_title) NOT BETWEEN 1 AND 120
  OR exam_day IS NULL OR exam_day<'2000-01-01' OR exam_day>'2100-01-01' OR jsonb_typeof(p->'rows') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Invalid exam batch' USING ERRCODE='22023'; END IF;
 n:=jsonb_array_length(p->'rows');
 IF n NOT BETWEEN 1 AND 100 OR n<>(SELECT count(DISTINCT x->>'studentId') FROM jsonb_array_elements(p->'rows') x) THEN
  RAISE EXCEPTION 'Invalid student batch' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(o||':yks:'||key::text,0));
 SELECT * INTO receipt FROM education_private.yks_import_receipts WHERE organization_id=o AND request_key=key;
 IF FOUND THEN
  IF receipt.actor_id<>a OR receipt.payload_hash<>h THEN RAISE EXCEPTION 'Changed exam request' USING ERRCODE='PT409'; END IF;
  RETURN jsonb_build_object('educationLevel','HIGH_SCHOOL','requestId',key,'createdCount',receipt.saved_count,'replayed',true);
 END IF;
 FOR row_data IN SELECT x FROM jsonb_array_elements(p->'rows') x ORDER BY x->>'studentId' LOOP
  student:=row_data->>'studentId';scores:=row_data->'scores';
  IF NOT EXISTS(SELECT 1 FROM public.students s JOIN public.users u ON u.id=s.user_id AND u.organization_id=o AND u.role='STUDENT' AND u.is_active
    LEFT JOIN public.classes c ON c.id=s.class_id AND c.organization_id=o AND c.education_level='HIGH_SCHOOL' AND c.is_active AND c.grade_level BETWEEN 9 AND 12
    WHERE s.organization_id=o AND s.education_level='HIGH_SCHOOL' AND s.id=student AND s.is_active AND (s.class_id IS NULL OR c.id IS NOT NULL)
     AND u.display_name=row_data->>'expectedName' AND s.student_number IS NOT DISTINCT FROM row_data->>'expectedNumber') THEN
    RAISE EXCEPTION 'Student scope or identity changed' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(scores) IS DISTINCT FROM 'array' OR jsonb_array_length(scores) NOT BETWEEN 1 AND 4
   OR jsonb_array_length(scores)<>(SELECT count(DISTINCT x->>'section') FROM jsonb_array_elements(scores) x)
   OR (kind='TYT' AND jsonb_array_length(scores)<>4) OR (kind='YDT' AND jsonb_array_length(scores)<>1) THEN
   RAISE EXCEPTION 'Invalid exam score sections' USING ERRCODE='22023'; END IF;
  FOR score IN SELECT x FROM jsonb_array_elements(scores) x LOOP
   lim:=education_private.yks_section_limit(kind,score->>'section');
   IF lim IS NULL OR jsonb_typeof(score->'correct') IS DISTINCT FROM 'number' OR jsonb_typeof(score->'incorrect') IS DISTINCT FROM 'number'
    OR (score->>'correct')!~'^[0-9]{1,3}$' OR (score->>'incorrect')!~'^[0-9]{1,3}$' THEN
    RAISE EXCEPTION 'Invalid test result' USING ERRCODE='22023'; END IF;
   right_n:=(score->>'correct')::integer;wrong_n:=(score->>'incorrect')::integer;
   IF right_n+wrong_n>lim THEN RAISE EXCEPTION 'Test exceeds question count' USING ERRCODE='22023'; END IF;
  END LOOP;
  INSERT INTO education_private.yks_exam_results(organization_id,student_id,exam_type,title,exam_date,scores,created_by,request_key)
    VALUES(o,student,kind,exam_title,exam_day,scores,a,key) RETURNING id INTO result_id;
  INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
   VALUES(o,a,'YKS_RESULT_CREATED','EXAM_RESULT',result_id::text,jsonb_build_object('examType',kind,'examDate',exam_day,'requestId',key,'studentId',student));
 END LOOP;
 INSERT INTO education_private.yks_import_receipts(organization_id,request_key,actor_id,payload_hash,saved_count) VALUES(o,key,a,h,n);
 RETURN jsonb_build_object('educationLevel','HIGH_SCHOOL','requestId',key,'createdCount',n,'replayed',false);
END
$$;
CREATE OR REPLACE FUNCTION education_private.teacher_exam_preview(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE output jsonb;
BEGIN
 IF l IS NULL OR NOT(l=ANY(education_private.teacher_assignment_levels(o,a))) OR NOT EXISTS(
  SELECT 1 FROM education_private.portal_learning_students(o,a,l) s WHERE s.id=p_student) THEN RAISE EXCEPTION 'Student outside scope' USING ERRCODE='42501'; END IF;
 IF l='MIDDLE_SCHOOL' THEN
  WITH v AS MATERIALIZED(SELECT r.* FROM public.student_exam_results r
   JOIN public.exam_result_imports i ON i.id=r.import_id AND i.organization_id=o AND i.education_level=l
   WHERE r.organization_id=o AND r.education_level=l AND r.student_id=p_student),
   page AS (SELECT * FROM v ORDER BY exam_date DESC,created_at DESC,id LIMIT 200)
  SELECT jsonb_build_object('educationLevel',l,'studentId',p_student,'resultCount',(SELECT count(*) FROM v),'results',
   coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'examType','LGS','title',r.title,'examDate',r.exam_date,'scores',
     (SELECT jsonb_agg(jsonb_build_object('section',x->>'subject_name','correct',x->'correct','incorrect',x->'incorrect','questionCount',x->'question_count') ORDER BY ord)
      FROM jsonb_array_elements(r.subject_scores) WITH ORDINALITY t(x,ord))) ORDER BY r.exam_date DESC,r.created_at DESC,r.id) FROM page r),'[]'::jsonb))
  INTO output;
 ELSE
  WITH v AS MATERIALIZED(SELECT * FROM education_private.yks_exam_results r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=p_student),
   page AS (SELECT * FROM v ORDER BY exam_date DESC,created_at DESC,id LIMIT 200)
  SELECT jsonb_build_object('educationLevel',l,'studentId',p_student,'resultCount',(SELECT count(*) FROM v),'results',
   coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'examType',r.exam_type,'title',r.title,'examDate',r.exam_date,'scores',
     (SELECT jsonb_agg(jsonb_build_object('section',x->>'section','correct',x->'correct','incorrect',x->'incorrect','questionCount',
       education_private.yks_section_limit(r.exam_type,x->>'section')) ORDER BY ord) FROM jsonb_array_elements(r.scores) WITH ORDINALITY t(x,ord)))
    ORDER BY r.exam_date DESC,r.created_at DESC,r.id) FROM page r),'[]'::jsonb))
  INTO output;
 END IF;
 RETURN output;
END
$$;
CREATE OR REPLACE FUNCTION public.education_teacher_exam_preview(o text,a text,l public.education_level,p_student text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.teacher_exam_preview(o,a,l,p_student) $$;
CREATE OR REPLACE FUNCTION public.education_admin_yks_students(o text,a text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.admin_yks_students(o,a) $$;
CREATE OR REPLACE FUNCTION public.education_admin_yks_create(o text,a text,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO '' AS $$ SELECT education_private.admin_yks_create(o,a,p) $$;
REVOKE ALL ON FUNCTION education_private.yks_section_limit(text,text),education_private.admin_yks_authorized(text,text),
 education_private.teacher_exam_preview(text,text,public.education_level,text),public.education_teacher_exam_preview(text,text,public.education_level,text),
 education_private.admin_yks_students(text,text),public.education_admin_yks_students(text,text),education_private.admin_yks_create(text,text,jsonb),public.education_admin_yks_create(text,text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role,lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.teacher_exam_preview(text,text,public.education_level,text),public.education_teacher_exam_preview(text,text,public.education_level,text),
 education_private.admin_yks_students(text,text),public.education_admin_yks_students(text,text),education_private.admin_yks_create(text,text,jsonb),public.education_admin_yks_create(text,text,jsonb) TO service_role;
