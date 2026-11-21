CREATE TABLE IF NOT EXISTS public.exam_result_imports (
  id uuid PRIMARY KEY,
  organization_id text NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  exam_date date NOT NULL,
  pdf_path text NOT NULL UNIQUE,
  pdf_sha256 text NOT NULL CHECK (pdf_sha256 ~ '^[0-9a-f]{64}$'),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exam_result_imports_pdf_path_matches_id CHECK (pdf_path = id::text || '.pdf'),
  CONSTRAINT exam_result_imports_org_pdf_sha256_unique UNIQUE (organization_id, pdf_sha256)
);

CREATE TABLE IF NOT EXISTS public.student_exam_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL,
  student_id text NOT NULL,
  import_id uuid NOT NULL REFERENCES public.exam_result_imports(id),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  exam_date date NOT NULL,
  subject_scores jsonb NOT NULL CHECK (
    CASE
      WHEN jsonb_typeof(subject_scores) = 'array'
        THEN jsonb_array_length(subject_scores) BETWEEN 1 AND 30
      ELSE false
    END
  ),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS student_exam_results_student_exam_unique
  ON public.student_exam_results (organization_id, student_id, exam_date, lower(title));

CREATE INDEX IF NOT EXISTS student_exam_results_student_date_idx
  ON public.student_exam_results (organization_id, student_id, exam_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.exam_result_import_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  import_id uuid NOT NULL REFERENCES public.exam_result_imports(id) ON DELETE CASCADE,
  organization_id text NOT NULL,
  row_number integer NOT NULL CHECK (row_number > 0),
  title text NOT NULL,
  exam_date date NOT NULL,
  student_label text NOT NULL CHECK (char_length(btrim(student_label)) BETWEEN 1 AND 300),
  student_number text,
  student_id text,
  subject_scores jsonb NOT NULL CHECK (
    CASE
      WHEN jsonb_typeof(subject_scores) = 'array'
        THEN jsonb_array_length(subject_scores) BETWEEN 1 AND 30
      ELSE false
    END
  ),
  status text NOT NULL CHECK (status IN ('AUTO_RECORDED', 'NEEDS_REVIEW', 'APPROVED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT exam_result_import_rows_import_number_unique UNIQUE (import_id, row_number)
);

CREATE INDEX IF NOT EXISTS exam_result_import_rows_review_idx
  ON public.exam_result_import_rows (organization_id, status, created_at);

ALTER TABLE public.exam_result_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_result_import_rows ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.exam_result_imports FROM anon, authenticated;
REVOKE ALL ON TABLE public.student_exam_results FROM anon, authenticated;
REVOKE ALL ON TABLE public.exam_result_import_rows FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.exam_result_imports TO service_role;
GRANT SELECT, INSERT ON TABLE public.student_exam_results TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.exam_result_import_rows TO service_role;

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
  v_student_id text;
  v_student_label text;
  v_student_number text;
  v_subject_scores jsonb;
  v_result_id uuid;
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

  INSERT INTO public.exam_result_imports (
    id, organization_id, title, exam_date, pdf_path, pdf_sha256, created_by
  ) VALUES (
    p_import_id, p_organization_id, p_title, p_exam_date, p_pdf_path, p_pdf_sha256, p_created_by
  );

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows)
  LOOP
    v_row_number := v_row_number + 1;
    v_student_label := v_row ->> 'student_label';
    v_student_number := nullif(v_row ->> 'student_number', '');
    v_student_id := nullif(v_row ->> 'student_id', '');
    v_subject_scores := v_row -> 'subject_scores';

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
      student_label, student_number, student_id, subject_scores, status
    ) VALUES (
      p_import_id, p_organization_id, v_row_number, p_title, p_exam_date,
      v_student_label, v_student_number, v_student_id, v_subject_scores,
      CASE WHEN v_student_id IS NULL THEN 'NEEDS_REVIEW' ELSE 'AUTO_RECORDED' END
    );

    IF v_student_id IS NOT NULL THEN
      v_result_id := gen_random_uuid();
      INSERT INTO public.student_exam_results (
        id, organization_id, student_id, import_id, title, exam_date,
        subject_scores, created_by
      ) VALUES (
        v_result_id, p_organization_id, v_student_id, p_import_id, p_title, p_exam_date,
        v_subject_scores, p_created_by
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'importId', p_import_id,
    'matchedCount', v_matched_count,
    'pendingCount', v_pending_count
  );
END;
$$;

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
    subject_scores, created_by
  )
  SELECT
    v_result_id, v_row.organization_id, p_student_id, v_row.import_id,
    v_row.title, v_row.exam_date, v_row.subject_scores, i.created_by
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
REVOKE ALL ON FUNCTION public.approve_exam_result_import_row(uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_exam_result_import(uuid, text, text, date, text, text, text, jsonb)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_exam_result_import_row(uuid, text, text)
  TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('exam-result-pdfs', 'exam-result-pdfs', false, 20971520, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 20971520,
    allowed_mime_types = ARRAY['application/pdf'];
