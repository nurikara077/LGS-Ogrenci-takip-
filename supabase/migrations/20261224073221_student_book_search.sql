-- Read-only search over the same authorized books as the student snapshot.
CREATE FUNCTION education_private.student_book_search(
  o text, a text, l public.education_level, term text, subject_filter text, page_number integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  s public.students := education_private.student_portal_identity(o,a,l);
  needle text := lower(translate(trim(term),'IİıÇĞÖŞÜ','iiiçğöşü'));
BEGIN
  IF l IS NULL OR l IS DISTINCT FROM s.education_level OR term IS NULL OR length(term)>100
     OR page_number IS NULL OR page_number NOT BETWEEN 0 AND 100000 THEN
    RAISE EXCEPTION 'Invalid book search' USING ERRCODE='22023';
  END IF;
  RETURN (
    WITH books AS MATERIALIZED (
      SELECT b.*,r.publisher FROM education_private.student_portal_books(o,l,s.id) b
      JOIN public.resources r ON r.organization_id=o AND r.education_level=l AND r.id=b.id
    ), matches AS MATERIALIZED (
      SELECT * FROM books b WHERE (subject_filter IS NULL OR b.subject_id=subject_filter)
      AND (needle='' OR strpos(lower(translate(b.name,'IİıÇĞÖŞÜ','iiiçğöşü')),needle)>0
        OR strpos(lower(translate(b.publisher,'IİıÇĞÖŞÜ','iiiçğöşü')),needle)>0)
    ), book_page AS (
      SELECT * FROM matches ORDER BY name,id LIMIT 24 OFFSET page_number*24
    ), study AS (
      SELECT * FROM public.study_records r WHERE r.organization_id=o AND r.education_level=l
      AND r.student_id=s.id AND NOT r.is_deleted
    )
    SELECT jsonb_build_object(
      'educationLevel',l,'userId',a,'total',(SELECT count(*) FROM matches),
      'subjects',coalesce((SELECT jsonb_agg(jsonb_build_object('id',subject_id,'name',subject_name)
        ORDER BY subject_name,subject_id) FROM (SELECT DISTINCT subject_id,subject_name FROM books) q),'[]'::jsonb),
      'resources',coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id',b.id,'name',b.name,'publisher',b.publisher,'subjectName',b.subject_name,
        'startPage',b.start_page,'endPage',b.end_page,
        'completedPages',coalesce((SELECT sum(upper(x)-lower(x)) FROM unnest((
          SELECT range_agg(int8range(greatest(r.start_page,b.start_page)::bigint,least(r.end_page,b.end_page)::bigint+1,'[)'))
          FROM study r WHERE r.resource_id=b.id AND r.start_page<=b.end_page AND r.end_page>=b.start_page AND r.end_page>=r.start_page
        )) x),0),
        'tests',coalesce((SELECT jsonb_agg(jsonb_build_object(
          'id',rt.id,'revision',rt.revision,'topic',q.name,'number',rt.test_number,'questions',rt.question_count,
          'completed',EXISTS(SELECT FROM education_private.catalogue_attempts ca WHERE ca.organization_id=o
            AND ca.education_level=l AND ca.student_id=s.id AND ca.test_id=rt.id AND ca.revision=rt.revision)
          OR EXISTS(SELECT FROM public.task_tests tt JOIN public.student_test_progress p ON p.organization_id=o
            AND p.education_level=l AND p.student_id=s.id AND p.task_test_id=tt.id AND p.withdrawn_at IS NULL
            WHERE tt.organization_id=o AND tt.education_level=l AND tt.student_id=s.id
            AND tt.resource_test_id=rt.id AND tt.inactive_at IS NULL))
          ORDER BY q.sort_order,rt.test_number,rt.id)
          FROM (SELECT * FROM public.resource_tests rt WHERE rt.organization_id=o AND rt.education_level=l
            AND rt.resource_id=b.id AND rt.state='PUBLISHED' AND (rt.start_page IS NULL OR rt.start_page>=b.start_page)
            AND (rt.end_page IS NULL OR rt.end_page<=b.end_page)
            ORDER BY rt.resource_topic_id,rt.test_number,rt.id LIMIT 1000) rt
          JOIN public.resource_topics q ON q.organization_id=o AND q.education_level=l
            AND q.id=rt.resource_topic_id AND q.resource_id=b.id),'[]'::jsonb)
      ) ORDER BY b.name,b.id) FROM book_page b),'[]'::jsonb)
    )
  );
END $$;

CREATE FUNCTION public.education_student_book_search(
  o text, a text, l public.education_level, term text, subject_filter text, page_number integer
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT education_private.student_book_search(o,a,l,term,subject_filter,page_number)
$$;
REVOKE ALL ON FUNCTION education_private.student_book_search(text,text,public.education_level,text,text,integer),
  public.education_student_book_search(text,text,public.education_level,text,text,integer)
  FROM PUBLIC, anon, authenticated, lgs_education_runtime;
GRANT EXECUTE ON FUNCTION education_private.student_book_search(text,text,public.education_level,text,text,integer),
  public.education_student_book_search(text,text,public.education_level,text,text,integer) TO service_role;
