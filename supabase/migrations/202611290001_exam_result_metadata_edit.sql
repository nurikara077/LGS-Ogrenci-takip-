CREATE OR REPLACE FUNCTION public.update_exam_result_import_metadata(
  p_import_id uuid,
  p_organization_id text,
  p_actor_id text,
  p_title text,
  p_exam_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_actor_name text;
  v_old_title text;
  v_old_exam_date date;
  v_result_count integer;
  v_pending_count integer;
BEGIN
  IF p_title IS NULL OR char_length(btrim(p_title)) NOT BETWEEN 1 AND 120 OR p_exam_date IS NULL THEN
    RAISE EXCEPTION 'Invalid exam result metadata' USING ERRCODE = '22023';
  END IF;

  SELECT u.display_name
  INTO v_actor_name
  FROM public.users u
  WHERE u.id = p_actor_id
    AND u.organization_id = p_organization_id
    AND u.is_active = true
    AND u.role IN ('ADMIN', 'INSTITUTE_ADMIN')
  FOR SHARE;

  IF NOT FOUND OR v_actor_name IS NULL OR char_length(btrim(v_actor_name)) = 0 THEN
    RAISE EXCEPTION 'Active institute administrator not found' USING ERRCODE = '42501';
  END IF;

  SELECT i.title, i.exam_date
  INTO v_old_title, v_old_exam_date
  FROM public.exam_result_imports i
  WHERE i.id = p_import_id
    AND i.organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam result import not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_old_title = p_title AND v_old_exam_date = p_exam_date THEN
    RETURN jsonb_build_object(
      'importId', p_import_id,
      'title', p_title,
      'examDate', p_exam_date::text
    );
  END IF;

  UPDATE public.exam_result_imports
  SET title = p_title,
      exam_date = p_exam_date
  WHERE id = p_import_id
    AND organization_id = p_organization_id;

  UPDATE public.student_exam_results
  SET title = p_title,
      exam_date = p_exam_date
  WHERE import_id = p_import_id
    AND organization_id = p_organization_id;
  GET DIAGNOSTICS v_result_count = ROW_COUNT;

  UPDATE public.exam_result_import_rows
  SET title = p_title,
      exam_date = p_exam_date
  WHERE import_id = p_import_id
    AND organization_id = p_organization_id;
  GET DIAGNOSTICS v_pending_count = ROW_COUNT;

  INSERT INTO public.audit_logs (
    organization_id,
    user_id,
    action,
    entity_type,
    entity_id,
    payload
  ) VALUES (
    p_organization_id,
    p_actor_id,
    'EXAM_RESULT_METADATA_UPDATED',
    'EXAM_RESULT_IMPORT',
    p_import_id,
    jsonb_build_object(
      'actorName', btrim(v_actor_name),
      'actorRole', 'INSTITUTE_ADMIN',
      'previousValue', format('Deneme adı: %s; Tarih: %s', v_old_title, v_old_exam_date::text),
      'newValue', format('Deneme adı: %s; Tarih: %s', p_title, p_exam_date::text)
    )
  );

  RETURN jsonb_build_object(
    'importId', p_import_id,
    'title', p_title,
    'examDate', p_exam_date::text,
    'updatedResultCount', v_result_count,
    'updatedImportRowCount', v_pending_count
  );
END;
$$;

GRANT UPDATE (title, exam_date) ON public.exam_result_imports TO service_role;
GRANT UPDATE (title, exam_date) ON public.student_exam_results TO service_role;
REVOKE ALL ON FUNCTION public.update_exam_result_import_metadata(uuid, text, text, text, date)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_exam_result_import_metadata(uuid, text, text, text, date)
  TO service_role;
