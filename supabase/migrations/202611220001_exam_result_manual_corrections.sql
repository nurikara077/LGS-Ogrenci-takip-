-- Manuel düzeltme ve denetim izleri için minimum, geriye dönük uyumlu alanlar.
-- Bu migration uzak veritabanına bu oturumda uygulanmaz.
-- Önceki RPC doğrulamaları (import/row sayısı, pdf_path/sha formatı, subject_scores tür/sayı,
-- kurum-içi aktif öğrenci kontrolü, ihtiyaç inceleme/eşleşme sayımı) korunmuştur.

ALTER TABLE public.exam_result_imports
  ADD COLUMN IF NOT EXISTS has_manual_corrections boolean NOT NULL DEFAULT false;

ALTER TABLE public.exam_result_import_rows
  ADD COLUMN IF NOT EXISTS corrected_by text,
  ADD COLUMN IF NOT EXISTS corrected_at timestamptz,
  ADD COLUMN IF NOT EXISTS manual_correction jsonb;

ALTER TABLE public.student_exam_results
  ADD COLUMN IF NOT EXISTS corrected_by text,
  ADD COLUMN IF NOT EXISTS corrected_at timestamptz,
  ADD COLUMN IF NOT EXISTS manual_correction jsonb;

CREATE TABLE IF NOT EXISTS public.exam_result_preview_token_uses (
  token_sha256 text PRIMARY KEY CHECK (token_sha256 ~ '^[0-9a-f]{64}$'),
  organization_id text NOT NULL,
  actor_id text NOT NULL,
  import_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS exam_result_preview_token_uses_expires_idx
  ON public.exam_result_preview_token_uses (expires_at);

ALTER TABLE public.exam_result_preview_token_uses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.exam_result_preview_token_uses FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.exam_result_preview_token_uses TO service_role;

COMMENT ON COLUMN public.exam_result_imports.has_manual_corrections IS 'Önizleme/kayıt sırasında yönetici tarafından manuel düzeltme veya hariç tutma kararı uygulandıysa true.';
COMMENT ON COLUMN public.exam_result_import_rows.manual_correction IS 'Satır düzeltme/hariç tutma denetim özeti: orijinal/düzeltilmiş değerler, alanlar, gerekçe ve sunucu aktörü.';
COMMENT ON COLUMN public.student_exam_results.manual_correction IS 'Sonuç kaydına yansıyan manuel düzeltme denetim özeti.';

-- Hariç tutulan satırların izlenebilirliği için durum kısıtını genişlet (yalnızca yeni durum eklenir).
DO $$
BEGIN
  ALTER TABLE public.exam_result_import_rows
    DROP CONSTRAINT IF EXISTS exam_result_import_rows_status_check;
  ALTER TABLE public.exam_result_import_rows
    ADD CONSTRAINT exam_result_import_rows_status_check
    CHECK (status IN ('AUTO_RECORDED', 'NEEDS_REVIEW', 'APPROVED', 'EXCLUDED'));
EXCEPTION
  WHEN undefined_table THEN NULL;
END $$;

-- Aynı imza; p_rows içindeki denetim alanlarını saklar. corrected_by/corrected_at istemciden
-- güvenilir kabul edilmez: manual_correction/corrected_by bayrağı varsa p_created_by ve sunucu zamanı kullanılır.
-- excluded=true satırlar EXCLUDED olarak yazılır ve student_exam_results'a aktarılmaz.
CREATE OR REPLACE FUNCTION public.create_exam_result_import(
  p_import_id uuid,
  p_organization_id text,
  p_title text,
  p_exam_date date,
  p_pdf_path text,
  p_pdf_sha256 text,
  p_created_by text,
  p_rows jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_row jsonb;
  v_row_number integer := 0;
  v_matched_count integer := 0;
  v_pending_count integer := 0;
  v_excluded_count integer := 0;
  v_student_id text;
  v_student_label text;
  v_student_number text;
  v_subject_scores jsonb;
  v_result_id uuid;
  v_has_manual boolean := false;
  v_manual_correction jsonb;
  v_is_excluded boolean := false;
  v_has_correction boolean := false;
  v_row_corrected_by text;
  v_row_corrected_at timestamptz;
BEGIN
  IF p_pdf_path <> p_import_id::text || '.pdf'
     OR p_pdf_sha256 !~ '^[0-9a-f]{64}$'
     OR p_rows IS NULL
     OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid exam result import input' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_rows) < 1 OR jsonb_array_length(p_rows) > 1000 THEN
    RAISE EXCEPTION 'Invalid exam result import row count' USING ERRCODE = '22023';
  END IF;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows)
  LOOP
    IF coalesce((v_row ->> 'excluded')::boolean, false)
       OR coalesce((v_row ->> 'manually_corrected')::boolean, false)
       OR v_row ? 'manual_correction'
       OR nullif(v_row ->> 'corrected_by', '') IS NOT NULL THEN
      v_has_manual := true;
      EXIT;
    END IF;
  END LOOP;

  INSERT INTO public.exam_result_imports (
    id, organization_id, title, exam_date, pdf_path, pdf_sha256, created_by, has_manual_corrections
  ) VALUES (
    p_import_id, p_organization_id, p_title, p_exam_date, p_pdf_path, p_pdf_sha256, p_created_by, v_has_manual
  );

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows)
  LOOP
    v_row_number := v_row_number + 1;
    v_student_label := v_row ->> 'student_label';
    v_student_number := nullif(v_row ->> 'student_number', '');
    v_student_id := nullif(v_row ->> 'student_id', '');
    v_subject_scores := v_row -> 'subject_scores';
    v_manual_correction := v_row -> 'manual_correction';
    v_is_excluded := coalesce((v_row ->> 'excluded')::boolean, false);
    v_has_correction := coalesce((v_row ->> 'manually_corrected')::boolean, false)
      OR v_manual_correction IS NOT NULL
      OR nullif(v_row ->> 'corrected_by', '') IS NOT NULL;

    IF v_student_label IS NULL
       OR char_length(btrim(v_student_label)) < 1
       OR char_length(v_student_label) > 300
       OR v_subject_scores IS NULL
       OR jsonb_typeof(v_subject_scores) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Invalid exam result import row' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(v_subject_scores) < 1 OR jsonb_array_length(v_subject_scores) > 30 THEN
      RAISE EXCEPTION 'Invalid exam result subject count' USING ERRCODE = '22023';
    END IF;

    -- Denetim aktörü/zamanı sunucu tarafından belirlenir (istemci değerleri ezilir).
    IF v_has_correction OR v_is_excluded THEN
      v_row_corrected_by := p_created_by;
      v_row_corrected_at := now();
    ELSE
      v_row_corrected_by := NULL;
      v_row_corrected_at := NULL;
      v_manual_correction := NULL;
    END IF;

    IF v_is_excluded THEN
      v_excluded_count := v_excluded_count + 1;
      INSERT INTO public.exam_result_import_rows (
        import_id, organization_id, row_number, title, exam_date,
        student_label, student_number, student_id, subject_scores, status,
        corrected_by, corrected_at, manual_correction
      ) VALUES (
        p_import_id, p_organization_id, v_row_number, p_title, p_exam_date,
        v_student_label, v_student_number, NULL, v_subject_scores, 'EXCLUDED',
        v_row_corrected_by, v_row_corrected_at, v_manual_correction
      );
      CONTINUE;
    END IF;

    IF v_student_id IS NULL THEN
      v_pending_count := v_pending_count + 1;
    ELSE
      IF NOT EXISTS (
        SELECT 1
        FROM public.students s
        WHERE s.id = v_student_id
          AND s.organization_id = p_organization_id
          AND s.is_active = true
      ) THEN
        RAISE EXCEPTION 'Student is not active in this organization' USING ERRCODE = '23503';
      END IF;
      v_matched_count := v_matched_count + 1;
    END IF;

    INSERT INTO public.exam_result_import_rows (
      import_id, organization_id, row_number, title, exam_date,
      student_label, student_number, student_id, subject_scores, status,
      corrected_by, corrected_at, manual_correction
    ) VALUES (
      p_import_id, p_organization_id, v_row_number, p_title, p_exam_date,
      v_student_label, v_student_number, v_student_id, v_subject_scores,
      CASE WHEN v_student_id IS NULL THEN 'NEEDS_REVIEW' ELSE 'AUTO_RECORDED' END,
      v_row_corrected_by, v_row_corrected_at, v_manual_correction
    );

    IF v_student_id IS NOT NULL THEN
      v_result_id := gen_random_uuid();
      INSERT INTO public.student_exam_results (
        id, organization_id, student_id, import_id, title, exam_date,
        subject_scores, created_by, corrected_by, corrected_at, manual_correction
      ) VALUES (
        v_result_id, p_organization_id, v_student_id, p_import_id, p_title, p_exam_date,
        v_subject_scores, p_created_by, v_row_corrected_by, v_row_corrected_at, v_manual_correction
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'importId', p_import_id,
    'matchedCount', v_matched_count,
    'pendingCount', v_pending_count,
    'excludedCount', v_excluded_count
  );
END;
$$;

-- Claim the token-family replay key and create the import in one transaction. The
-- unique token_sha256 primary key makes concurrent serverless requests atomic.
CREATE OR REPLACE FUNCTION public.create_exam_result_import_once(
  p_preview_token_sha256 text,
  p_preview_token_expires_at timestamptz,
  p_import_id uuid,
  p_organization_id text,
  p_title text,
  p_exam_date date,
  p_pdf_path text,
  p_pdf_sha256 text,
  p_created_by text,
  p_rows jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF p_preview_token_sha256 !~ '^[0-9a-f]{64}$'
     OR p_preview_token_expires_at <= now()
     OR p_preview_token_expires_at > now() + interval '16 minutes' THEN
    RAISE EXCEPTION 'Invalid or expired exam result preview token' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.exam_result_preview_token_uses (
    token_sha256, organization_id, actor_id, import_id, expires_at
  ) VALUES (
    p_preview_token_sha256, p_organization_id, p_created_by, p_import_id, p_preview_token_expires_at
  );

  v_result := public.create_exam_result_import(
    p_import_id, p_organization_id, p_title, p_exam_date,
    p_pdf_path, p_pdf_sha256, p_created_by, p_rows
  );
  RETURN v_result;
END;
$$;

-- Onay akışında satırdaki mevcut düzeltme denetim izini sonuca da taşır (imza korunur).
-- Önceki doğrulamalar korunur: yalnızca NEEDS_REVIEW ve kurum içi aktif öğrenci.
CREATE OR REPLACE FUNCTION public.approve_exam_result_import_row(
  p_row_id uuid,
  p_student_id text,
  p_organization_id text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_row public.exam_result_import_rows%ROWTYPE;
  v_result_id uuid := gen_random_uuid();
BEGIN
  SELECT *
  INTO v_row
  FROM public.exam_result_import_rows r
  WHERE r.id = p_row_id
    AND r.organization_id = p_organization_id
    AND r.status = 'NEEDS_REVIEW'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending exam result row was not found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.students s
    WHERE s.id = p_student_id
      AND s.organization_id = p_organization_id
      AND s.is_active = true
  ) THEN
    RAISE EXCEPTION 'Student is not active in this organization' USING ERRCODE = '23503';
  END IF;

  INSERT INTO public.student_exam_results (
    id, organization_id, student_id, import_id, title, exam_date,
    subject_scores, created_by, corrected_by, corrected_at, manual_correction
  )
  SELECT
    v_result_id, v_row.organization_id, p_student_id, v_row.import_id,
    v_row.title, v_row.exam_date, v_row.subject_scores, i.created_by,
    v_row.corrected_by, v_row.corrected_at, v_row.manual_correction
  FROM public.exam_result_imports i
  WHERE i.id = v_row.import_id
    AND i.organization_id = p_organization_id;

  UPDATE public.exam_result_import_rows
  SET student_id = p_student_id,
      status = 'APPROVED'
  WHERE id = p_row_id;

  RETURN v_result_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_exam_result_import(uuid, text, text, date, text, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_exam_result_import_once(text, timestamptz, uuid, text, text, date, text, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.approve_exam_result_import_row(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_exam_result_import(uuid, text, text, date, text, text, text, jsonb)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.create_exam_result_import_once(text, timestamptz, uuid, text, text, date, text, text, text, jsonb)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_exam_result_import_row(uuid, text, text)
  TO service_role;
