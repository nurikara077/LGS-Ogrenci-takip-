-- Salt okunur referans arşivi. Otomatik kurulum için kullanmayın.
BEGIN;
SET LOCAL search_path = public, extensions, pg_catalog;

CREATE OR REPLACE FUNCTION education_private.assessment_row_allowed(row_org text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT pg_catalog.current_setting('lgs.assessment_scope', true) = 'on'
    AND row_org = education_private.request_claim('lgs_organization_id')
    AND education_private.has_education_access()
$function$
;

CREATE OR REPLACE FUNCTION education_private.assessment_rpc(p_org text, p_actor text, p_level education_level, p_operation text, p_args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'on'
AS $function$
DECLARE
  old_scope text := pg_catalog.current_setting('lgs.catalog_scope', true);
  old_assessment text := pg_catalog.current_setting('lgs.assessment_scope', true);
  actor_role text;
  request_key text := p_args->>'key';
  payload jsonb := p_args->'input';
  result jsonb;
  import_id uuid;
  pdf_name text;
  topic_start integer;
  topic_end integer;
  class_id_value text := p_args->>'classId';
  teacher_user text := p_args->>'teacherUserId';
  resource_id_value text := p_args->>'resourceId';
  subject_id_value text;
  teacher_id_value text;
  teacher_subject_id text;
BEGIN
  PERFORM education_private.set_catalog_scope(p_org, p_actor, p_level);
  PERFORM pg_catalog.set_config('lgs.assessment_scope', 'on', true);
  actor_role := public.test_homework_actor_role(p_org, p_actor);
  IF p_level = 'HIGH_SCHOOL' AND request_key IS NOT NULL THEN
    request_key := md5('HIGH_SCHOOL:' || request_key);
  END IF;
  IF p_operation IN ('exam-import', 'exam-import-once', 'exam-approve', 'exam-metadata', 'homework-topic-create','homework-class-setup')
     AND actor_role IS DISTINCT FROM 'ADMIN' THEN
    RAISE EXCEPTION 'Administrator required' USING ERRCODE = '42501';
  END IF;

  CASE p_operation
  WHEN 'homework-workspace' THEN
    WITH visible_students AS MATERIALIZED (
      SELECT s.id, s.class_id, u.display_name FROM public.students s JOIN public.users u
        ON u.organization_id=s.organization_id AND u.id=s.user_id AND u.is_active AND u.role='STUDENT'
      WHERE s.is_active AND (actor_role='ADMIN' OR (actor_role='STUDENT' AND s.user_id=p_actor)
        OR (actor_role='TEACHER' AND EXISTS (
          SELECT 1 FROM public.teachers t WHERE t.user_id=p_actor AND t.is_active
            AND public.test_homework_teacher_scope(p_org,p_actor,t.id,s.id,t.branch_subject_id)
        )))
    ), visible_books AS MATERIALIZED (
      SELECT r.id, r.name, r.subject_id FROM public.resources r WHERE NOT r.is_archived AND NOT r.is_deleted
        AND (actor_role='ADMIN' OR (actor_role='TEACHER' AND public.test_homework_catalog_visible(p_org,p_actor,r.id)))
    )
    SELECT jsonb_build_object(
      'educationLevel',p_level,
      'students',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',display_name,'classId',class_id)
        ORDER BY display_name,id) FROM visible_students),'[]'::jsonb),
      'teachers',coalesce((SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',u.display_name,'subjectId',t.branch_subject_id)
        ORDER BY u.display_name,t.id) FROM public.teachers t JOIN public.users u
        ON u.id=t.user_id AND u.organization_id=t.organization_id AND u.is_active AND u.role='TEACHER'
        WHERE t.is_active AND (actor_role='ADMIN' OR (actor_role='TEACHER' AND t.user_id=p_actor))),'[]'::jsonb),
      'resources',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'subjectId',b.subject_id,
        'classIds',ARRAY(SELECT DISTINCT a.class_id FROM public.class_resource_assignments a
          WHERE a.organization_id=p_org AND a.resource_id=b.id AND a.is_active
            AND (actor_role='ADMIN' OR EXISTS (SELECT 1 FROM visible_students s WHERE s.class_id=a.class_id))),
        'studentIds',ARRAY(SELECT DISTINCT a.student_id FROM public.student_resource_assignments a
          JOIN visible_students s ON s.id=a.student_id WHERE a.organization_id=p_org AND a.resource_id=b.id AND a.is_active))
        ORDER BY b.name,b.id) FROM visible_books b),'[]'::jsonb),
      'topics',coalesce((SELECT jsonb_agg(jsonb_build_object('id',q.id,'title',q.name,'resourceId',q.resource_id)
        ORDER BY q.sort_order,q.id) FROM public.resource_topics q JOIN visible_books b ON b.id=q.resource_id
        WHERE actor_role='ADMIN'),'[]'::jsonb),
      'classes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY grade_level,name,id)
        FROM public.classes c WHERE c.is_active AND (actor_role='ADMIN' OR (actor_role='TEACHER'
          AND EXISTS (SELECT 1 FROM visible_students s WHERE s.class_id=c.id)))),'[]'::jsonb),
      'teacherAccounts',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',display_name) ORDER BY display_name,id)
        FROM public.users u WHERE actor_role='ADMIN' AND u.is_active AND u.role='TEACHER'
          AND education_private.assessment_teacher_has_level(u.id)),'[]'::jsonb),
      'tasks',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.task_date DESC,t.id) FROM (
        SELECT task.* FROM public.tasks task JOIN visible_students s ON s.id=task.student_id
        WHERE NOT task.is_deleted AND task.task_type::text='TEST_TARGET'
          AND (actor_role<>'TEACHER' OR public.test_homework_teacher_scope(p_org,p_actor,task.teacher_id,task.student_id,task.subject_id))
        ORDER BY task.task_date DESC,task.id LIMIT 100
      ) t),'[]'::jsonb)
    ) INTO result;
  WHEN 'homework-closed-topics' THEN
    IF actor_role IS NULL OR actor_role NOT IN ('ADMIN','TEACHER') THEN
      RAISE EXCEPTION 'Teacher or administrator required' USING ERRCODE='42501';
    END IF;
    IF actor_role='TEACHER' AND NOT EXISTS (
      SELECT 1 FROM public.teachers t
      JOIN public.teacher_class_relations l ON l.organization_id=t.organization_id AND l.teacher_id=t.id AND l.is_active
      JOIN public.resources r ON r.organization_id=t.organization_id AND r.id=resource_id_value
        AND r.subject_id=t.branch_subject_id AND r.subject_id=l.subject_id AND NOT r.is_archived AND NOT r.is_deleted
      WHERE t.organization_id=p_org AND t.user_id=p_actor AND t.is_active AND l.class_id=class_id_value
    ) THEN
      result := '[]'::jsonb;
    ELSE
      result := to_jsonb(public.test_homework_closed_topics(p_org,class_id_value,resource_id_value));
    END IF;
  WHEN 'test_homework_catalog_visible' THEN
    result := to_jsonb(public.test_homework_catalog_visible(p_org,p_actor,p_args->>'book'));
  WHEN 'test_homework_details' THEN
    result := public.test_homework_details(p_org, ARRAY(
      SELECT t.id FROM public.tasks t WHERE t.id IN (SELECT jsonb_array_elements_text(p_args->'ids'))
        AND (actor_role = 'ADMIN' OR (actor_role = 'STUDENT' AND EXISTS (
          SELECT 1 FROM public.students s WHERE s.id=t.student_id AND s.user_id=p_actor AND s.is_active
        )) OR (actor_role = 'TEACHER' AND public.test_homework_teacher_scope(p_org,p_actor,t.teacher_id,t.student_id,t.subject_id)))
    ));
  WHEN 'test_homework_catalog_save' THEN
    result := to_jsonb(public.test_homework_catalog_save(p_org,p_actor,payload));
  WHEN 'test_homework_create' THEN result := public.test_homework_create(p_org,p_actor,request_key,payload);
  WHEN 'test_homework_submit' THEN result := public.test_homework_submit(p_org,p_actor,request_key,payload);
  WHEN 'test_homework_manage' THEN result := public.test_homework_manage(p_org,p_actor,payload);
  WHEN 'test_homework_legacy_submit' THEN
    result := public.test_homework_legacy_submit(p_org,p_actor,request_key,payload);
  WHEN 'test_homework_approval' THEN
    result := public.test_homework_approval(p_org,p_actor,p_args->>'task_id',(p_args->>'approved')::boolean,p_args->>'expected');
  WHEN 'test_homework_legacy_preview' THEN result := public.test_homework_legacy_preview(p_org,p_actor,payload);
  WHEN 'test_homework_legacy_apply' THEN result := public.test_homework_legacy_apply(p_org,p_actor,request_key,payload);
  WHEN 'test_homework_legacy_revert' THEN
    result := public.test_homework_legacy_revert(p_org,p_actor,p_args->>'task_id',(p_args->>'conversion_id')::uuid);
  WHEN 'homework-topic-create' THEN
    topic_start := (p_args->>'startPage')::integer;
    topic_end := (p_args->>'endPage')::integer;
    IF NOT EXISTS (SELECT 1 FROM public.resources WHERE id=p_args->>'resourceId' AND NOT is_archived AND NOT is_deleted)
      OR length(btrim(coalesce(p_args->>'name',''))) NOT BETWEEN 1 AND 120
      OR topic_start IS NULL OR topic_end IS NULL OR topic_start < 1 OR topic_end < topic_start THEN
      RAISE EXCEPTION 'Invalid topic or resource' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.resource_topics (id, organization_id, resource_id, name, start_page, end_page, sort_order)
      VALUES ('topic-' || gen_random_uuid(),p_org,p_args->>'resourceId',btrim(p_args->>'name'),topic_start,topic_end,0)
      RETURNING jsonb_build_object('id',id) INTO result;
  WHEN 'homework-class-setup' THEN
    IF p_level <> 'HIGH_SCHOOL'
      OR NOT education_private.assessment_teacher_has_level(teacher_user)
      OR NOT EXISTS (SELECT 1 FROM public.users WHERE id=teacher_user AND role='TEACHER' AND is_active)
      OR NOT EXISTS (SELECT 1 FROM public.classes WHERE id=class_id_value AND is_active)
    THEN RAISE EXCEPTION 'Invalid teacher or class for this level' USING ERRCODE='22023'; END IF;
    SELECT subject_id INTO subject_id_value FROM public.resources
      WHERE id=resource_id_value AND NOT is_archived AND NOT is_deleted;
    IF subject_id_value IS NULL OR NOT EXISTS (SELECT 1 FROM public.subjects WHERE id=subject_id_value AND is_active) THEN
      RAISE EXCEPTION 'Invalid resource for this level' USING ERRCODE='22023';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org || ':' || teacher_user,1933));
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org || ':' || class_id_value || ':' || resource_id_value,1934));
    SELECT id,branch_subject_id INTO teacher_id_value,teacher_subject_id FROM public.teachers WHERE user_id=teacher_user AND is_active;
    IF teacher_id_value IS NULL THEN
      INSERT INTO public.teachers(id,organization_id,user_id,branch_subject_id,is_active)
        VALUES ('teacher-' || gen_random_uuid(),p_org,teacher_user,subject_id_value,true) RETURNING id INTO teacher_id_value;
    ELSIF teacher_subject_id IS DISTINCT FROM subject_id_value THEN
      RAISE EXCEPTION 'Teacher subject conflicts with the resource' USING ERRCODE='PT409';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.teacher_class_relations WHERE teacher_id=teacher_id_value
      AND class_id=class_id_value AND subject_id=subject_id_value AND is_active) THEN
      INSERT INTO public.teacher_class_relations(id,organization_id,teacher_id,class_id,subject_id,is_active)
        VALUES ('tc-' || gen_random_uuid(),p_org,teacher_id_value,class_id_value,subject_id_value,true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.class_resource_assignments WHERE class_id=class_id_value AND resource_id=resource_id_value AND is_active) THEN
      INSERT INTO public.class_resource_assignments(id,organization_id,class_id,resource_id,assigned_by,is_active)
        VALUES ('cra-' || gen_random_uuid(),p_org,class_id_value,resource_id_value,p_actor,true);
    END IF;
    result := jsonb_build_object('teacherId',teacher_id_value);
  WHEN 'exam-import', 'exam-import-once' THEN
    import_id := (p_args->>'p_import_id')::uuid;
    pdf_name := import_id::text || '.pdf';
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_args->'p_rows') r
      CROSS JOIN LATERAL jsonb_array_elements(r->'subject_scores') s
      WHERE NOT EXISTS (SELECT 1 FROM public.subjects subject
        WHERE subject.id = s->>'subject_id' AND subject.is_active)
    ) THEN
      RAISE EXCEPTION 'Exam subject is outside this education level' USING ERRCODE = '23503';
    END IF;
    IF p_operation = 'exam-import-once' THEN
      result := public.create_exam_result_import_once(p_args->>'p_preview_token_sha256',
        (p_args->>'p_preview_token_expires_at')::timestamptz,import_id,p_org,p_args->>'p_title',
        (p_args->>'p_exam_date')::date,pdf_name,p_args->>'p_pdf_sha256',p_actor,p_args->'p_rows');
    ELSE
      result := public.create_exam_result_import(import_id,p_org,p_args->>'p_title',(p_args->>'p_exam_date')::date,
        pdf_name,p_args->>'p_pdf_sha256',p_actor,p_args->'p_rows');
    END IF;
  WHEN 'exam-approve' THEN
    result := to_jsonb(public.approve_exam_result_import_row((p_args->>'p_row_id')::uuid,p_args->>'p_student_id',p_org));
  WHEN 'exam-metadata' THEN
    result := public.update_exam_result_import_metadata((p_args->>'p_import_id')::uuid,p_org,p_actor,p_args->>'p_title',(p_args->>'p_exam_date')::date);
  ELSE RAISE EXCEPTION 'Unknown assessment operation' USING ERRCODE = '22023';
  END CASE;

  PERFORM pg_catalog.set_config('lgs.assessment_scope',coalesce(old_assessment,''),true);
  PERFORM pg_catalog.set_config('lgs.catalog_scope',coalesce(old_scope,''),true);
  RETURN result;
END
$function$
;

CREATE OR REPLACE FUNCTION education_private.assessment_write_level()
 RETURNS education_level
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT CASE WHEN current_user = 'lgs_education_runtime'
     AND pg_catalog.current_setting('lgs.assessment_scope', true) = 'on'
     AND education_private.request_claim('lgs_education_level') = 'HIGH_SCHOOL'
    THEN 'HIGH_SCHOOL'::public.education_level ELSE 'MIDDLE_SCHOOL'::public.education_level END
$function$
;

CREATE OR REPLACE FUNCTION education_private.can_manage_account_access(p_org text, p_actor text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.users actor
    JOIN public.user_education_level_access access
      ON access.organization_id = actor.organization_id AND access.user_id = actor.id
    WHERE actor.organization_id = p_org AND actor.id = p_actor
      AND actor.role = 'ADMIN' AND actor.is_active AND access.revoked_at IS NULL
  )
$function$
;

CREATE OR REPLACE FUNCTION education_private.can_write_directory_row(row_org text, row_level education_level)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT row_org = education_private.request_claim('lgs_organization_id')
    AND row_level::text = education_private.request_claim('lgs_education_level')
    AND education_private.is_education_admin()
$function$
;

CREATE OR REPLACE FUNCTION education_private.create_catalog_class(p_org text, p_actor text, p_level education_level, p_name text, p_grade integer, p_year text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'on'
AS $function$
DECLARE
  previous_scope text := pg_catalog.current_setting('lgs.catalog_scope', true);
  class_id text := 'class-' || pg_catalog.gen_random_uuid();
  class_name text := pg_catalog.regexp_replace(pg_catalog.btrim(p_name), '\s+', ' ', 'g');
BEGIN
  PERFORM education_private.set_catalog_scope(p_org, p_actor, p_level);
  IF NOT education_private.is_education_admin() THEN
    RAISE EXCEPTION 'Education level administrator required' USING ERRCODE = '42501';
  END IF;
  IF class_name IS NULL OR pg_catalog.length(class_name) NOT BETWEEN 1 AND 100
    OR p_year IS NULL OR p_year !~ '^[0-9]{4}-[0-9]{4}$' OR p_grade IS NULL THEN
    RAISE EXCEPTION 'Invalid class details' USING ERRCODE = '22023';
  END IF;
  IF (p_level = 'MIDDLE_SCHOOL' AND p_grade NOT BETWEEN 5 AND 8)
    OR (p_level = 'HIGH_SCHOOL' AND p_grade NOT BETWEEN 9 AND 12) THEN
    RAISE EXCEPTION 'Grade does not belong to the education level' USING ERRCODE = '23514';
  END IF;

  -- Serialize name checks in the same organization, level and school year.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    pg_catalog.jsonb_build_array(p_org, p_level, p_year)::text, 1299
  ));
  IF EXISTS (
    SELECT 1 FROM public.classes c WHERE c.academic_year = p_year
      AND pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(c.name), '\s+', ' ', 'g'))
          = pg_catalog.lower(class_name)
  ) THEN
    RAISE EXCEPTION 'Class already exists in this education level and school year' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.classes (id, organization_id, education_level, name, grade_level, academic_year, is_active)
  VALUES (class_id, p_org, p_level, class_name, p_grade, p_year, true);

  PERFORM pg_catalog.set_config('lgs.catalog_scope', coalesce(previous_scope, ''), true);
  RETURN pg_catalog.jsonb_build_object('id', class_id, 'name', class_name, 'gradeLevel', p_grade,
    'academicYear', p_year, 'isActive', true);
END;
$function$
;

CREATE OR REPLACE FUNCTION education_private.directory_student_accounts()
 RETURNS TABLE(id text, display_name text, email text, eligible boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT u.id, u.display_name, u.email, u.is_active AND access.user_id IS NOT NULL
  FROM public.users u
  LEFT JOIN public.user_education_level_access access
    ON access.organization_id = u.organization_id AND access.user_id = u.id
    AND access.education_level::text = education_private.request_claim('lgs_education_level') AND access.revoked_at IS NULL
  WHERE education_private.is_education_admin()
    AND u.organization_id = education_private.request_claim('lgs_organization_id')
    AND u.role = 'STUDENT'
$function$
;

CREATE OR REPLACE FUNCTION education_private.is_education_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT education_private.has_education_access() AND EXISTS (
    SELECT 1
    FROM public.users account
    WHERE account.organization_id = education_private.request_claim('lgs_organization_id')
      AND account.id = education_private.request_claim('lgs_user_id')
      AND account.is_active
      AND account.role IN ('ADMIN', 'INSTITUTE_ADMIN')
  )
$function$
;

CREATE OR REPLACE FUNCTION education_private.prefix_high_school_exam_pdf()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.education_level='HIGH_SCHOOL' THEN
    NEW.pdf_path := 'high-school/' || md5(NEW.organization_id || ':' || NEW.created_by) || '/' || NEW.id::text || '.pdf';
  END IF;
  RETURN NEW;
END
$function$
;

CREATE OR REPLACE FUNCTION education_private.protect_high_school_assessments()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF current_user = 'service_role' AND (
    (TG_OP <> 'INSERT' AND OLD.education_level = 'HIGH_SCHOOL')
    OR (TG_OP <> 'DELETE' AND NEW.education_level = 'HIGH_SCHOOL')
  ) THEN
    RAISE EXCEPTION 'Use the scoped assessment transaction' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END
$function$
;

CREATE OR REPLACE FUNCTION education_private.read_catalog(p_org text, p_actor text, p_level education_level)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'on'
AS $function$
DECLARE
  previous_scope text := pg_catalog.current_setting('lgs.catalog_scope', true);
  catalog jsonb;
BEGIN
  PERFORM education_private.set_catalog_scope(p_org, p_actor, p_level);
  catalog := pg_catalog.jsonb_build_object(
    'educationLevel', p_level,
    'classes', coalesce((
      SELECT pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', c.id, 'name', c.name, 'gradeLevel', c.grade_level,
          'academicYear', c.academic_year, 'isActive', c.is_active)
        ORDER BY c.grade_level, c.name, c.id
      )
      FROM public.classes c
      WHERE c.is_active
    ), '[]'::jsonb),
    'subjectCount', (SELECT count(*) FROM public.subjects WHERE is_active),
    'resourceCount', (SELECT count(*) FROM public.resources WHERE NOT is_deleted AND NOT is_archived)
  );
  PERFORM pg_catalog.set_config('lgs.catalog_scope', coalesce(previous_scope, ''), true);
  RETURN catalog;
END;
$function$
;

CREATE OR REPLACE FUNCTION education_private.read_directory(p_org text, p_actor text, p_level education_level)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'on'
AS $function$
DECLARE
  previous_scope text := pg_catalog.current_setting('lgs.catalog_scope', true);
  result jsonb;
BEGIN
  PERFORM education_private.set_catalog_scope(p_org, p_actor, p_level);
  IF NOT education_private.is_education_admin() THEN
    RAISE EXCEPTION 'Directory administrator required' USING ERRCODE = '42501';
  END IF;

  WITH accounts AS MATERIALIZED (SELECT * FROM education_private.directory_student_accounts())
  SELECT jsonb_build_object(
    'educationLevel', p_level,
    'classes', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name,
      'gradeLevel', grade_level, 'academicYear', academic_year) ORDER BY grade_level, name, id)
      FROM public.classes WHERE is_active), '[]'::jsonb),
    'subjects', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name, 'code', code)
      ORDER BY name, id) FROM public.subjects WHERE is_active), '[]'::jsonb),
    'resources', coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name,
      'subjectId', subject_id, 'publisher', publisher, 'gradeLevel', grade_level,
      'totalPages', total_pages, 'startPage', start_page, 'endPage', end_page)
      ORDER BY name, id) FROM public.resources WHERE NOT is_archived AND NOT is_deleted), '[]'::jsonb),
    'students', coalesce((SELECT jsonb_agg(jsonb_build_object('id', s.id,
      'name', coalesce(a.display_name, s.student_number, s.id), 'classId', s.class_id,
      'studentNumber', s.student_number) ORDER BY a.display_name, s.id)
      FROM public.students s LEFT JOIN accounts a ON a.id = s.user_id WHERE s.is_active), '[]'::jsonb),
    'studentAccounts', coalesce((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'name', a.display_name, 'email', a.email)
      ORDER BY a.display_name, a.id) FROM accounts a WHERE a.eligible AND NOT EXISTS (
        SELECT 1 FROM public.students s WHERE s.user_id = a.id AND s.is_active
      )), '[]'::jsonb)
  ) INTO result;
  PERFORM pg_catalog.set_config('lgs.catalog_scope', coalesce(previous_scope, ''), true);
  RETURN result;
END
$function$
;

CREATE OR REPLACE FUNCTION education_private.request_claim(claim text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  SELECT coalesce(
    nullif(pg_catalog.current_setting('lgs.catalog_scope', true), ''),
    nullif(pg_catalog.current_setting('request.jwt.claims', true), '')
  )::jsonb ->> claim
$function$
;

CREATE OR REPLACE FUNCTION education_private.set_catalog_scope(p_org text, p_actor text, p_level education_level)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM pg_catalog.set_config('lgs.catalog_scope', pg_catalog.jsonb_build_object(
    'lgs_organization_id', p_org, 'lgs_user_id', p_actor, 'lgs_education_level', p_level
  )::text, true);
  IF NOT education_private.has_education_access() THEN
    RAISE EXCEPTION 'Education level access required' USING ERRCODE = '42501';
  END IF;
END;
$function$
;

CREATE OR REPLACE FUNCTION education_private.write_directory(p_org text, p_actor text, p_level education_level, p_entity text, p_operation text, p_id text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'on'
AS $function$
DECLARE
  previous_scope text := pg_catalog.current_setting('lgs.catalog_scope', true);
  row_id text;
  name_value text := nullif(regexp_replace(btrim(p_data->>'name'), '\s+', ' ', 'g'), '');
  year_value text := p_data->>'academicYear';
  code_value text := nullif(btrim(p_data->>'code'), '');
  publisher_value text := nullif(btrim(p_data->>'publisher'), '');
  class_id_value text := nullif(p_data->>'classId', '');
  previous_class_id text;
  locked_class_id text;
  subject_id_value text := nullif(p_data->>'subjectId', '');
  account_id_value text := nullif(p_data->>'userId', '');
  number_value text := nullif(btrim(p_data->>'studentNumber'), '');
  grade_value integer;
  total_value integer;
  start_value integer;
  end_value integer;
BEGIN
  PERFORM education_private.set_catalog_scope(p_org, p_actor, p_level);
  IF NOT education_private.is_education_admin() THEN
    RAISE EXCEPTION 'Directory administrator required' USING ERRCODE = '42501';
  END IF;
  IF p_entity NOT IN ('classes', 'students', 'subjects', 'resources') OR p_entity IS NULL
    OR p_operation NOT IN ('save', 'archive') OR p_operation IS NULL
    OR (p_id IS NULL AND (p_operation = 'archive' OR p_entity = 'classes'))
  THEN
    RAISE EXCEPTION 'Invalid directory operation' USING ERRCODE = '22023';
  END IF;

  IF p_operation = 'archive' THEN
    CASE p_entity
    WHEN 'classes' THEN
      -- Share the membership trigger's class lock while checking the roster.
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org || ':' || p_id, 1));
      IF EXISTS (SELECT 1 FROM public.students WHERE class_id = p_id AND is_active) THEN
        RAISE EXCEPTION 'Class has active students' USING ERRCODE = '23503';
      END IF;
      UPDATE public.classes SET is_active = false WHERE id = p_id AND is_active RETURNING id INTO row_id;
    WHEN 'students' THEN
      UPDATE public.students SET is_active = false, class_id = NULL WHERE id = p_id AND is_active RETURNING id INTO row_id;
    WHEN 'subjects' THEN
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org || ':' || p_id, 1302));
      IF EXISTS (SELECT 1 FROM public.resources WHERE subject_id = p_id AND NOT is_archived AND NOT is_deleted) THEN
        RAISE EXCEPTION 'Subject has active resources' USING ERRCODE = '23503';
      END IF;
      UPDATE public.subjects SET is_active = false WHERE id = p_id AND is_active RETURNING id INTO row_id;
    WHEN 'resources' THEN
      UPDATE public.resources SET is_archived = true WHERE id = p_id AND NOT is_archived AND NOT is_deleted RETURNING id INTO row_id;
    END CASE;
  ELSE
    IF p_entity IN ('classes', 'resources') THEN
      grade_value := (p_data->>'gradeLevel')::integer;
      IF grade_value IS NULL OR (p_level = 'HIGH_SCHOOL' AND grade_value NOT BETWEEN 9 AND 12)
        OR (p_level = 'MIDDLE_SCHOOL' AND grade_value NOT BETWEEN 5 AND 8)
      THEN RAISE EXCEPTION 'Invalid grade' USING ERRCODE = '23514'; END IF;
    END IF;
    IF p_entity <> 'students' AND (name_value IS NULL OR length(name_value) > 120) THEN
      RAISE EXCEPTION 'Invalid name' USING ERRCODE = '22023';
    END IF;

    CASE p_entity
    WHEN 'classes' THEN
      IF length(name_value) > 100 OR year_value IS NULL OR year_value !~ '^[0-9]{4}-[0-9]{4}$' THEN
        RAISE EXCEPTION 'Invalid class' USING ERRCODE = '22023';
      END IF;
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(jsonb_build_array(p_org, p_level, year_value)::text, 1299));
      IF EXISTS (SELECT 1 FROM public.classes c WHERE c.id <> p_id AND c.academic_year = year_value
        AND lower(regexp_replace(btrim(c.name), '\s+', ' ', 'g')) = lower(name_value)) THEN
        RAISE EXCEPTION 'Class already exists' USING ERRCODE = '23505';
      END IF;
      UPDATE public.classes SET name = name_value, academic_year = year_value, grade_level = grade_value
      WHERE id = p_id AND is_active RETURNING id INTO row_id;
    WHEN 'students' THEN
      IF length(number_value) > 40 THEN RAISE EXCEPTION 'Invalid student number' USING ERRCODE = '22023'; END IF;
      IF p_id IS NOT NULL THEN
        SELECT class_id INTO previous_class_id FROM public.students WHERE id = p_id AND is_active FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Student not found in education level' USING ERRCODE = 'P0002'; END IF;
      END IF;
      FOR locked_class_id IN
        SELECT DISTINCT candidate.id
        FROM unnest(ARRAY[previous_class_id, class_id_value]) AS candidate(id)
        WHERE candidate.id IS NOT NULL ORDER BY candidate.id
      LOOP
        PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org || ':' || locked_class_id, 1));
      END LOOP;
      IF class_id_value IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM public.classes WHERE id = class_id_value AND is_active) THEN
          RAISE EXCEPTION 'Class not found in education level' USING ERRCODE = '23503';
        END IF;
      END IF;
      IF p_id IS NULL THEN
        IF NOT EXISTS (SELECT 1 FROM education_private.directory_student_accounts() WHERE id = account_id_value AND eligible) THEN
          RAISE EXCEPTION 'Student account lacks education level access' USING ERRCODE = '23503';
        END IF;
        INSERT INTO public.students (id, organization_id, education_level, user_id, class_id, student_number, is_active)
        VALUES ('sp-' || gen_random_uuid(), p_org, p_level, account_id_value, class_id_value, number_value, true)
        RETURNING id INTO row_id;
      ELSE
        UPDATE public.students SET class_id = class_id_value, student_number = number_value
        WHERE id = p_id AND is_active RETURNING id INTO row_id;
      END IF;
    WHEN 'subjects' THEN
      IF code_value IS NULL OR length(code_value) > 40 THEN RAISE EXCEPTION 'Invalid subject code' USING ERRCODE = '22023'; END IF;
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(jsonb_build_array(p_org, p_level, lower(code_value))::text, 1301));
      IF EXISTS (SELECT 1 FROM public.subjects WHERE id IS DISTINCT FROM p_id AND is_active AND lower(code) = lower(code_value)) THEN
        RAISE EXCEPTION 'Subject code already exists' USING ERRCODE = '23505';
      END IF;
      IF p_id IS NULL THEN
        INSERT INTO public.subjects (id, organization_id, education_level, name, code, is_active)
        VALUES ('subject-' || gen_random_uuid(), p_org, p_level, name_value, code_value, true) RETURNING id INTO row_id;
      ELSE
        UPDATE public.subjects SET name = name_value, code = code_value WHERE id = p_id AND is_active RETURNING id INTO row_id;
      END IF;
    WHEN 'resources' THEN
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org || ':' || subject_id_value, 1302));
      IF NOT EXISTS (SELECT 1 FROM public.subjects WHERE id = subject_id_value AND is_active) THEN
        RAISE EXCEPTION 'Subject not found in education level' USING ERRCODE = '23503';
      END IF;
      total_value := (p_data->>'totalPages')::integer;
      start_value := (p_data->>'startPage')::integer;
      end_value := (p_data->>'endPage')::integer;
      IF publisher_value IS NULL OR length(publisher_value) > 120 OR total_value IS NULL OR total_value < 1
        OR start_value IS NULL OR end_value IS NULL OR start_value < 1 OR end_value < start_value OR end_value > total_value
      THEN RAISE EXCEPTION 'Invalid resource details' USING ERRCODE = '22023'; END IF;
      IF p_id IS NULL THEN
        INSERT INTO public.resources (id, organization_id, education_level, subject_id, name, publisher, grade_level,
          total_pages, start_page, end_page, is_archived, is_deleted)
        VALUES (gen_random_uuid()::text, p_org, p_level, subject_id_value, name_value, publisher_value, grade_value,
          total_value, start_value, end_value, false, false) RETURNING id INTO row_id;
      ELSE
        UPDATE public.resources SET subject_id = subject_id_value, name = name_value, publisher = publisher_value,
          grade_level = grade_value, total_pages = total_value, start_page = start_value, end_page = end_value
        WHERE id = p_id AND NOT is_archived AND NOT is_deleted RETURNING id INTO row_id;
      END IF;
    END CASE;
  END IF;

  IF row_id IS NULL THEN
    RAISE EXCEPTION 'Directory row not found in education level' USING ERRCODE = 'P0002';
  END IF;
  PERFORM pg_catalog.set_config('lgs.catalog_scope', coalesce(previous_scope, ''), true);
  RETURN jsonb_build_object('id', row_id, 'educationLevel', p_level);
END
$function$
;

ROLLBACK;
