-- 007: staging only. Keep the existing signatures, bodies and grants.
-- Relations and nested application functions already use explicit schemas.
ALTER FUNCTION public.approve_exam_result_import_row(uuid, text, text)
  SET search_path = '';

ALTER FUNCTION public.create_exam_result_import_once(text, timestamp with time zone, uuid, text, text, date, text, text, text, jsonb)
  SET search_path = '';

ALTER FUNCTION public.create_exam_result_import(uuid, text, text, date, text, text, text, jsonb)
  SET search_path = '';

ALTER FUNCTION public.update_exam_result_import_metadata(uuid, text, text, text, date)
  SET search_path = '';
