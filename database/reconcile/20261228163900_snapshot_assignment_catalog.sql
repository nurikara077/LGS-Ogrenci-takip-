-- 146. Isolated 28 December snapshot only. Alternative to 20261228153300.
-- Refuse a different owner, execution mode or test projection.
DO $catalog$
DECLARE
  fn regprocedure := 'education_private.teacher_assignment_options(text,text,public.education_level,jsonb)'::regprocedure;
  current_hash text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc WHERE oid=fn AND proowner='postgres'::regrole
      AND prosecdef AND provolatile='s' AND prolang=(SELECT oid FROM pg_language WHERE lanname='plpgsql')
      AND proconfig=ARRAY['search_path=""']
  ) THEN
    RAISE EXCEPTION 'Unexpected catalog owner or security settings';
  END IF;
  SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') INTO current_hash FROM pg_proc WHERE oid=fn;
  IF current_hash = 'fef5e055ec8f25c799b034c46520b55fb1835e125f6b201bc8dc49c1bd99dd60' THEN RETURN; END IF;
  IF current_hash IS DISTINCT FROM 'a836da5a4749464b74e750f3cef07472c8b70ba05b2bbe4930f050024d6978c9' THEN
    RAISE EXCEPTION 'Unexpected teacher_assignment_options version';
  END IF;
  EXECUTE replace($definition$
CREATE OR REPLACE FUNCTION education_private.teacher_assignment_options(o text, a text, l public.education_level, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
-- 146: snapshot lineage, restore the original test projection on rollback.
DECLARE result jsonb; recipients jsonb; book text:=p->>'resourceId'; target jsonb:=p->'target';
BEGIN
 IF l IS NULL OR NOT (l=ANY(education_private.teacher_assignment_levels(o,a))) THEN RAISE EXCEPTION 'Kademe yetkisi yok' USING ERRCODE='42501'; END IF;
 IF target IS NULL OR target='null'::jsonb THEN
   WITH t AS MATERIALIZED (SELECT * FROM education_private.portal_homework_targets(o,a,l)), options AS (
     SELECT DISTINCT 'CLASS' AS kind,c.id,c.name,t.teacher_id,t.subject_id,t.subject_name
     FROM t JOIN public.students s ON s.id=t.student_id AND s.organization_id=o AND s.education_level=l
     JOIN public.classes c ON c.id=s.class_id AND c.organization_id=o AND c.education_level=l AND c.is_active
     UNION ALL SELECT 'STUDENT',student_id,student_name,teacher_id,subject_id,subject_name FROM t
     WHERE EXISTS (
       SELECT 1 FROM public.teacher_student_relations tr
       WHERE tr.organization_id=o AND tr.education_level=l AND tr.is_active
         AND tr.teacher_id=t.teacher_id AND tr.student_id=t.student_id AND tr.relation_type='PRIVATE_TUTOR'
     )
   )
   SELECT jsonb_build_object('educationLevel',l,'targets',coalesce(jsonb_agg(jsonb_build_object(
      'recipientType',kind,'recipientId',id,'name',name,'teacherId',teacher_id,'subjectId',subject_id,'subjectName',subject_name)
      ORDER BY kind,name,subject_name,id,teacher_id),'[]'::jsonb))
   INTO result FROM (SELECT * FROM options ORDER BY kind,name,subject_name,id,teacher_id LIMIT 1500) q;
   RETURN result;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',student_id,'name',student_name) ORDER BY student_id),'[]'::jsonb)
 INTO recipients FROM education_private.portal_assignment_recipients(o,a,l,target);
 IF jsonb_array_length(recipients) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Geçerli öğrenci veya sınıf gerekli (en çok 100)' USING ERRCODE='42501'; END IF;
 IF book IS NOT NULL AND NOT EXISTS (SELECT 1 FROM education_private.portal_assignment_books(o,a,l,target) b WHERE b.id=book) THEN
   RAISE EXCEPTION 'Kaynak yetkisi yok' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('educationLevel',l,'recipients',recipients,
   'books',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'startPage',b.start_page,'endPage',b.end_page,
       'publisher',nullif(btrim(rb.publisher),''),'assignedStudentIds',coalesce(history.ids,'[]'::jsonb)) ORDER BY b.name,rb.publisher,b.id)
     FROM (SELECT * FROM education_private.portal_assignment_books(o,a,l,target) ORDER BY name,id LIMIT 500) b
     JOIN public.resources rb ON rb.id=b.id AND rb.organization_id=o AND rb.education_level=l
     LEFT JOIN (
       SELECT ht.resource_id,jsonb_agg(DISTINCT ht.student_id ORDER BY ht.student_id) AS ids
       FROM public.tasks ht
       WHERE ht.organization_id=o AND ht.education_level=l AND NOT ht.is_deleted
         AND ht.subject_id=target->>'subjectId' AND ht.resource_id IS NOT NULL
         AND ht.student_id IN (SELECT person->>'id' FROM jsonb_array_elements(recipients) person)
       GROUP BY ht.resource_id
     ) history ON history.resource_id=b.id),'[]'::jsonb),
   'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'topicName',r.topic_name,'number',r.test_number,'questions',r.question_count,'revision',r.revision,
      'startPage',r.start_page,'endPage',r.end_page)
      ORDER BY r.sort_order,r.test_number,r.id) FROM (
       SELECT rt.*,q.name topic_name,q.sort_order FROM public.resource_tests rt
       JOIN public.resource_topics q ON q.organization_id=o AND q.education_level=l AND q.id=rt.resource_topic_id AND q.resource_id=book
       LEFT JOIN public.resource_units u ON u.id=q.resource_unit_id AND u.organization_id=o AND u.education_level=l
       WHERE rt.organization_id=o AND rt.education_level=l AND rt.resource_id=book AND rt.state='PUBLISHED'
       AND (q.resource_unit_id IS NULL OR (u.id IS NOT NULL AND u.archived_at IS NULL))
       ORDER BY q.sort_order,rt.test_number,rt.id LIMIT 2000
     ) r),'[]'::jsonb));
END;
$function$
$definition$,chr(13)||chr(10),chr(10));
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=fn) IS DISTINCT FROM 'fef5e055ec8f25c799b034c46520b55fb1835e125f6b201bc8dc49c1bd99dd60' THEN
    RAISE EXCEPTION 'Catalog verification failed';
  END IF;
END
$catalog$;
