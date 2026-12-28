-- 146: atomic rollback 6,4,3,2,1. Keep 20261228223000. Never run its inverse here.
-- Manual package, outside automatic migrations. Stop and drain writers first.
-- P7147: incompatible source or result. Never suppress or retry blindly.
DO $keep146$
DECLARE
  saved_path text := current_setting('search_path');
  stamp text;
  phase integer;
  fingerprint text;
  fn_read regprocedure;
  ddl text;
  patch record;
BEGIN
  PERFORM set_config('search_path','pg_catalog,pg_temp',true);
  IF current_user <> 'postgres' OR (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)
     OR NOT pg_try_advisory_xact_lock(20261228114602) THEN
    RAISE EXCEPTION '146: wrong executor or busy' USING ERRCODE='P7147';
  END IF;

  -- Only the 074 safety checks. Neither the 074 definitions nor its decisions are reversed.
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION '074: require a fresh read committed transaction';
  END IF;
  LOCK TABLE public.tasks IN SHARE ROW EXCLUSIVE MODE NOWAIT;
  -- A pre-101 writer could resume after this transaction and write a stale decision.
  IF EXISTS (
    SELECT FROM (VALUES
      ('education_private.teacher_homework_approval(text,text,public.education_level,text,text,boolean)'),
      ('education_private.teacher_homework_create(text,text,public.education_level,jsonb)')
    ) AS required(sig)
    LEFT JOIN pg_catalog.pg_proc p ON p.oid=pg_catalog.to_regprocedure(required.sig)
    WHERE coalesce(pg_catalog.strpos(p.prosrc,'-- 101: locked writer'),0)=0
  ) THEN
    RAISE EXCEPTION '074: install writer protection before reversal' USING ERRCODE='P7101';
  END IF;
  IF pg_catalog.row_security_active('public.tasks'::regclass) THEN
    RAISE EXCEPTION '074: cannot verify all teacher decisions';
  END IF;
  IF EXISTS (SELECT FROM public.tasks
             WHERE pg_catalog.starts_with(verification_note, 'DIRECT_074:')) THEN
    RAISE EXCEPTION '074: protected teacher decisions exist' USING ERRCODE='P7099';
  END IF;

  FOR phase IN 1..2 LOOP
    -- Pin the exact private objects, including view defaults. Never remove later edits.
  SELECT encode(sha256(convert_to(string_agg(entry, E'\n' ORDER BY entry COLLATE "C"),'UTF8')),'hex')
    INTO stamp FROM (
      SELECT jsonb_build_array(p.proname,pg_get_functiondef(p.oid),p.proowner,p.proacl)::text AS entry
      FROM pg_proc p WHERE pronamespace='education_private'::regnamespace AND starts_with(proname,'hw146_')
      UNION ALL
      SELECT jsonb_build_array(c.relname,pg_get_viewdef(c.oid),c.relowner,c.relacl,c.reloptions,
        (SELECT jsonb_agg(pg_get_expr(d.adbin,d.adrelid) ORDER BY d.adnum) FROM pg_attrdef d WHERE d.adrelid=c.oid))::text
      FROM pg_class c WHERE relnamespace='education_private'::regnamespace AND starts_with(relname,'hw146_') AND relkind='v'
    ) AS created;
  IF stamp IS NULL OR stamp IS DISTINCT FROM obj_description(
      'education_private.hw146_assessment_rpc(text,text,public.education_level,text,jsonb)'::regprocedure,'pg_proc') THEN
    RAISE EXCEPTION '146 scoped object drift' USING ERRCODE='P7146';
  END IF;
    SELECT encode(sha256(convert_to(string_agg(
      jsonb_build_array(n.nspname,p.proname,pg_get_functiondef(p.oid),pg_get_userbyid(p.proowner),
        ARRAY(SELECT has_function_privilege(r,p.oid,'EXECUTE') FROM unnest(
          ARRAY['postgres','service_role','authenticated','anon','lgs_education_runtime']::name[]) r ORDER BY r::text COLLATE "C")
      )::text,E'
' ORDER BY n.nspname COLLATE "C",p.proname COLLATE "C",pg_get_functiondef(p.oid) COLLATE "C"),'UTF8')),'hex') INTO fingerprint
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE (n.nspname='public' AND p.proname IN ('education_student_weekly_page','education_teacher_weekly_page'))
       OR (n.nspname='education_private' AND (starts_with(p.proname,'hw146_') OR p.proname IN
         ('teacher_assignment_options','student_weekly_page','teacher_weekly_page','teacher_resource_preview',
          'teacher_exam_preview','student_portal_snapshot','teacher_assignment_create','student_portal_write',
          'teacher_homework_manage','teacher_homework_approval','assessment_rpc')));
    IF fingerprint IS DISTINCT FROM (CASE phase
        WHEN 1 THEN '607fbeae505dcfb788a602399f004b27b003107631ab7df34e048691cc527077'
        ELSE '472788e60cbfb6ac7adb193a0f92d8b255f3022ef5db7271167b54ab6717f1f2'
        END) THEN
      RAISE EXCEPTION '146: unexpected rollback state at phase %',phase USING ERRCODE='P7147';
    END IF;
    EXIT WHEN phase=2;

    -- 6. Exact previous catalog definition, from rollback-20261228163900.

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
  IF current_hash IS DISTINCT FROM 'fef5e055ec8f25c799b034c46520b55fb1835e125f6b201bc8dc49c1bd99dd60' THEN
    RAISE EXCEPTION 'Unexpected teacher_assignment_options version';
  END IF;
  EXECUTE replace($definition$
CREATE OR REPLACE FUNCTION education_private.teacher_assignment_options(o text, a text, l public.education_level, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb; recipients jsonb; book text:=p->>'resourceId'; target jsonb:=p->'target';
BEGIN
 IF l IS NULL OR NOT (l=ANY(education_private.teacher_assignment_levels(o,a))) THEN RAISE EXCEPTION 'Kademe yetkisi yok' USING ERRCODE='42501'; END IF;
 IF target IS NULL OR target='null'::jsonb THEN
   WITH t AS MATERIALIZED (SELECT * FROM education_private.portal_homework_targets(o,a,l)), options AS (
     SELECT DISTINCT 'CLASS' AS kind,c.id,c.name,t.teacher_id,t.subject_id,t.subject_name
     FROM t JOIN public.students s ON s.id=t.student_id AND s.organization_id=o AND s.education_level=l
     JOIN public.classes c ON c.id=s.class_id AND c.organization_id=o AND c.education_level=l AND c.is_active
     UNION ALL SELECT 'STUDENT',student_id,student_name,teacher_id,subject_id,subject_name FROM t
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
   'books',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'startPage',b.start_page,'endPage',b.end_page) ORDER BY b.name,b.id)
     FROM (SELECT * FROM education_private.portal_assignment_books(o,a,l,target) ORDER BY name,id LIMIT 500) b),'[]'::jsonb),
   'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'topicName',r.topic_name,'number',r.test_number,'questions',r.question_count,'revision',r.revision)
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
  IF (SELECT encode(sha256(convert_to(prosrc,'UTF8')),'hex') FROM pg_proc WHERE oid=fn) IS DISTINCT FROM 'a836da5a4749464b74e750f3cef07472c8b70ba05b2bbe4930f050024d6978c9' THEN
    RAISE EXCEPTION 'Catalog verification failed';
  END IF;
END;

    -- 4,3,2. Undo the pinned reader patches without a session-local DDL cache.
    FOR patch IN SELECT * FROM (VALUES
      (4,$count_new$(SELECT count(*) FROM (
         SELECT x.resource_test_id FROM public.student_test_progress p
         JOIN public.task_tests x ON x.id=p.task_test_id AND x.organization_id=o AND x.education_level=l AND x.student_id=s.student_id AND x.task_id=p.task_id AND x.inactive_at IS NULL
         JOIN tests rt ON rt.id=x.resource_test_id
         JOIN public.study_records r ON r.id=p.study_record_id AND r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.task_id=p.task_id AND r.resource_id=book.id AND NOT r.is_deleted
         WHERE p.organization_id=o AND p.education_level=l AND p.student_id=s.student_id AND p.withdrawn_at IS NULL
         UNION
         SELECT ca.test_id FROM education_private.catalogue_attempts ca
         JOIN tests rt ON rt.id=ca.test_id AND rt.revision=ca.revision
         WHERE ca.organization_id=o AND ca.education_level=l AND ca.student_id=s.student_id
       ) AS solved)$count_new$,$count_old$(SELECT count(DISTINCT x.resource_test_id) FROM public.student_test_progress p
         JOIN public.task_tests x ON x.id=p.task_test_id AND x.organization_id=o AND x.education_level=l AND x.student_id=s.student_id AND x.task_id=p.task_id AND x.inactive_at IS NULL
         JOIN tests rt ON rt.id=x.resource_test_id
         JOIN public.study_records r ON r.id=p.study_record_id AND r.organization_id=o AND r.education_level=l AND r.student_id=s.student_id AND r.task_id=p.task_id AND r.resource_id=book.id AND NOT r.is_deleted
         WHERE p.organization_id=o AND p.education_level=l AND p.student_id=s.student_id AND p.withdrawn_at IS NULL)$count_old$),
      (3,$yks_new$'id',r.id,'examType',r.exam_type,'title',r.title,
     'yksPoints',(SELECT ep.points
                 FROM education_private.reported_exam_points ep
                 WHERE ep.org=o AND ep.level=l AND ep.student_id=r.student_id
                   AND ep.result_id=r.id::text AND ep.digest=md5(r.scores::text))$yks_new$,$yks_old$'id',r.id,'examType',r.exam_type,'title',r.title$yks_old$),
      (2,$lgs_new$'id',r.id,'examType','LGS','title',r.title,
     'lgsPoint',(SELECT ep.points->'LGS'
                 FROM education_private.reported_exam_points ep
                 WHERE ep.org=o AND ep.level=l AND ep.student_id=r.student_id
                   AND ep.result_id=r.id::text AND ep.digest=md5(r.subject_scores::text))$lgs_new$,$lgs_old$'id',r.id,'examType','LGS','title',r.title$lgs_old$)
    ) AS changes(step,after_text,before_text) ORDER BY step DESC LOOP
      FOREACH fn_read IN ARRAY (CASE WHEN patch.step=4 THEN ARRAY[
        'education_private.teacher_resource_preview(text,text,public.education_level,text)'::regprocedure
      ] ELSE ARRAY[
        'education_private.teacher_exam_preview(text,text,public.education_level,text)'::regprocedure,
        'education_private.student_portal_snapshot(text,text,public.education_level)'::regprocedure
      ] END) LOOP
        ddl:=pg_get_functiondef(fn_read);
        IF cardinality(string_to_array(ddl,patch.after_text)) IS DISTINCT FROM 2 THEN
          RAISE EXCEPTION '146: unexpected projection %',fn_read USING ERRCODE='P7147';
        END IF;
        EXECUTE replace(ddl,patch.after_text,patch.before_text);
      END LOOP;
    END LOOP;

    -- 1. Restrict removal to the four added signatures. Dependencies must block the transaction.
    DROP FUNCTION public.education_student_weekly_page(text,text,public.education_level,date,integer) RESTRICT;
    DROP FUNCTION public.education_teacher_weekly_page(text,text,public.education_level,text,date,integer) RESTRICT;
    DROP FUNCTION education_private.student_weekly_page(text,text,public.education_level,date,integer) RESTRICT;
    DROP FUNCTION education_private.teacher_weekly_page(text,text,public.education_level,text,date,integer) RESTRICT;
  END LOOP;
  PERFORM set_config('search_path',saved_path,true);
END
$keep146$;
