CREATE TABLE IF NOT EXISTS education_private.reported_exam_points (
 org text NOT NULL,level public.education_level NOT NULL,result_id text NOT NULL,student_id text NOT NULL,
 digest text NOT NULL,points jsonb NOT NULL,PRIMARY KEY(org,level,result_id));
REVOKE ALL ON education_private.reported_exam_points FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION education_private.save_exam_points(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rid text:=p->>'id'; sid text:=p->>'studentId'; typ text; hash text; prior jsonb; item record; pts jsonb:=p->'points';
BEGIN
 IF (l=ANY(education_private.admin_school_levels(o,a))) IS NOT TRUE OR NOT EXISTS(SELECT FROM public.users WHERE id=a AND organization_id=o AND role='ADMIN' AND is_active)
 OR NOT EXISTS(SELECT FROM education_private.admin_school_students(o,l) WHERE id=sid) THEN RAISE insufficient_privilege; END IF;
 IF l='MIDDLE_SCHOOL' THEN
  SELECT 'LGS',md5(r.subject_scores::text) INTO typ,hash FROM public.student_exam_results r WHERE r.organization_id=o AND r.education_level=l AND r.student_id=sid AND r.id::text=rid FOR UPDATE;
 ELSE
  SELECT r.exam_type,md5(r.scores::text) INTO typ,hash FROM education_private.yks_exam_results r WHERE r.organization_id=o AND r.student_id=sid AND r.id::text=rid FOR UPDATE;
 END IF;
 IF typ IS NULL THEN RAISE insufficient_privilege; END IF;
 SELECT points INTO prior FROM education_private.reported_exam_points WHERE org=o AND level=l AND result_id=rid AND student_id=sid AND digest=hash FOR UPDATE;
 IF hash IS DISTINCT FROM p->>'revision' OR coalesce(prior,'{}'::jsonb) IS DISTINCT FROM p->'expected' THEN RAISE EXCEPTION 'Stale' USING ERRCODE='PT409'; END IF;
 IF jsonb_typeof(pts) IS DISTINCT FROM 'object' THEN RAISE invalid_parameter_value; END IF;
 FOR item IN SELECT * FROM jsonb_each(pts) LOOP
  IF NOT (CASE typ WHEN 'LGS' THEN item.key='LGS' WHEN 'TYT' THEN item.key='TYT' WHEN 'YDT' THEN item.key='DİL' WHEN 'AYT' THEN item.key IN ('SAY','EA','SÖZ') ELSE false END)
   OR jsonb_typeof(item.value)<>'number' OR item.value::text!~'^[0-9]{1,3}([.][0-9]{1,5})?$' OR item.value::text::numeric>500 THEN RAISE invalid_parameter_value;END IF;
 END LOOP;
 INSERT INTO education_private.reported_exam_points VALUES(o,l,rid,sid,hash,pts)
 ON CONFLICT(org,level,result_id) DO UPDATE SET digest=excluded.digest,points=excluded.points,student_id=excluded.student_id;
 INSERT INTO public.audit_logs(organization_id,user_id,action,entity_type,entity_id,payload)
 VALUES(o,a,'EXAM_POINTS_UPDATED','EXAM_RESULT',rid,jsonb_build_object('before',prior,'after',pts,'level',l));
 RETURN jsonb_build_object('id',rid,'educationLevel',l);
END $$;
CREATE OR REPLACE FUNCTION public.education_save_exam_points(o text,a text,l public.education_level,p jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT education_private.save_exam_points(o,a,l,p) $$;
REVOKE ALL ON FUNCTION public.education_save_exam_points(text,text,public.education_level,jsonb),education_private.save_exam_points(text,text,public.education_level,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.education_save_exam_points(text,text,public.education_level,jsonb),education_private.save_exam_points(text,text,public.education_level,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION education_private.school_exam_analytics(o text, a text, l education_level, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor_role text; typ text:=p->>'examType'; date_from date:=(p->>'from')::date; date_to date:=(p->>'to')::date;
 class_filter text:=p->>'classId'; private_only boolean:=(p->>'privateOnly')::boolean; output jsonb;
BEGIN
 SELECT u.role::text INTO actor_role FROM public.users u WHERE u.organization_id=o AND u.id=a AND u.is_active;
 IF l IS NULL OR actor_role IS NULL OR NOT (
  (actor_role='ADMIN' AND l=ANY(education_private.admin_school_levels(o,a))) OR
  (actor_role='TEACHER' AND l=ANY(education_private.teacher_assignment_levels(o,a)))) THEN
  RAISE EXCEPTION 'School analytics access required' USING ERRCODE='42501';
 END IF;
 IF typ IS NULL OR NOT ((l='MIDDLE_SCHOOL' AND typ='LGS') OR (l='HIGH_SCHOOL' AND typ IN ('TYT','AYT','YDT')))
 OR date_from IS NULL OR date_to IS NULL OR date_from<'2000-01-01' OR date_to>'2100-01-01' OR date_to<date_from OR date_to-date_from>366
 OR private_only IS NULL OR (private_only AND class_filter IS NOT NULL) THEN RAISE EXCEPTION 'Invalid analytics filter' USING ERRCODE='22023'; END IF;
 WITH roster AS MATERIALIZED (
  SELECT s.id,s.name,s.class_id,s.class_name FROM education_private.admin_school_students(o,l) s
  WHERE actor_role='ADMIN' OR EXISTS(SELECT 1 FROM education_private.portal_learning_students(o,a,l) t WHERE t.id=s.id)
 ), groups AS MATERIALIZED (
  SELECT class_id,class_name,count(*) n FROM roster GROUP BY class_id,class_name
 ), cohort AS MATERIALIZED (
  SELECT * FROM roster WHERE (class_filter IS NULL OR class_id=class_filter) AND (NOT private_only OR class_id IS NULL)
 ), raw_results AS MATERIALIZED (
  SELECT r.id::text id,r.student_id,c.name,c.class_id,c.class_name,r.title,r.exam_date,r.subject_scores scores
  FROM public.student_exam_results r JOIN cohort c ON c.id=r.student_id
  JOIN public.exam_result_imports i ON i.id=r.import_id AND i.organization_id=o AND i.education_level=l
  WHERE l='MIDDLE_SCHOOL' AND r.organization_id=o AND r.education_level=l AND r.exam_date BETWEEN date_from AND date_to
  UNION ALL
  SELECT r.id::text,r.student_id,c.name,c.class_id,c.class_name,r.title,r.exam_date,r.scores
  FROM education_private.yks_exam_results r JOIN cohort c ON c.id=r.student_id
  WHERE l='HIGH_SCHOOL' AND r.organization_id=o AND r.education_level=l AND r.exam_type=typ AND r.exam_date BETWEEN date_from AND date_to
 ), stats AS (SELECT count(*) n FROM raw_results), page AS (
  SELECT r.* FROM raw_results r,stats WHERE stats.n<=2000 ORDER BY r.exam_date,r.id
 )
 SELECT jsonb_build_object('educationLevel',l,'filter',p,
  'classCount',(SELECT count(*) FROM groups),
  'classes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',class_id,'name',coalesce(class_name,'Bireysel'),'studentCount',n) ORDER BY class_name NULLS LAST,class_id) FROM (SELECT * FROM groups ORDER BY class_name NULLS LAST,class_id LIMIT 500) g),'[]'::jsonb),
  'cohortCount',(SELECT count(*) FROM cohort),'resultCount',(SELECT n FROM stats),
  'rows',coalesce((SELECT jsonb_agg(jsonb_build_object('studentId',r.student_id,'name',r.name,'classId',r.class_id,'className',r.class_name,'result',
   jsonb_build_object('id',r.id,'revision',md5(r.scores::text),'points',coalesce((SELECT ep.points FROM education_private.reported_exam_points ep WHERE ep.org=o AND ep.level=l AND ep.student_id=r.student_id AND ep.result_id=r.id AND ep.digest=md5(r.scores::text)),'{}'::jsonb),'examType',typ,'title',r.title,'examDate',r.exam_date,'scores',
    coalesce((SELECT jsonb_agg(CASE WHEN l='MIDDLE_SCHOOL' THEN jsonb_build_object('section',x->>'subject_name','correct',x->'correct','incorrect',x->'incorrect','questionCount',x->'question_count')
    ELSE jsonb_build_object('section',x->>'section','correct',x->'correct','incorrect',x->'incorrect','questionCount',education_private.yks_section_limit(typ,x->>'section')) END ORDER BY ord)
    FROM jsonb_array_elements(r.scores) WITH ORDINALITY t(x,ord)),'[]'::jsonb))) ORDER BY r.exam_date,r.id) FROM page r),'[]'::jsonb))
 INTO output;
 -- Invalid class ids must not become a silent unfiltered request.
 IF class_filter IS NOT NULL AND (output->>'cohortCount')::integer=0 THEN RAISE EXCEPTION 'Class outside scope' USING ERRCODE='42501'; END IF;
 RETURN output;
END
$function$
;