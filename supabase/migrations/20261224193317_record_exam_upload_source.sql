-- 107. No backfill. Old clients omit the source and retain NULL/NULL.
DO $migration$
DECLARE
  common_fn regprocedure := 'public.create_exam_result_import(uuid,text,text,date,text,text,text,jsonb)'::regprocedure;
  yks_fn regprocedure := 'education_private.admin_yks_create(text,text,jsonb)'::regprocedure;
  original text;
  revised text;
  before_attrs jsonb;
BEGIN
  PERFORM pg_catalog.set_config('search_path','pg_catalog',true);
  PERFORM set_config('lock_timeout','2s',true);
  LOCK TABLE public.exam_result_imports, education_private.yks_import_receipts IN ACCESS EXCLUSIVE MODE NOWAIT;
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=common_fn) IS DISTINCT FROM 'c0a3d7bc4aba08f5e6dcd6cc53ae9b8a'
     OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=yks_fn) IS DISTINCT FROM '8e2653124ae5a6562b51a6fedb9575e8' THEN
    RAISE EXCEPTION '107: unexpected writer definition';
  END IF;
  SELECT jsonb_agg(to_jsonb(p)-'prosrc' ORDER BY oid) INTO before_attrs
    FROM pg_proc p WHERE oid IN (common_fn,yks_fn);

  ALTER TABLE public.exam_result_imports
    ADD COLUMN source_kind text,
    ADD COLUMN source_pdf_sha256 text,
    ADD CONSTRAINT exam_import_source_pair CHECK (
      CASE WHEN source_kind IS NULL OR source_kind='EXCEL' THEN source_pdf_sha256 IS NULL
           WHEN source_kind='PDF' THEN source_pdf_sha256 IS NOT NULL AND source_pdf_sha256 ~ '^[0-9a-f]{64}$'
           ELSE false END);
  ALTER TABLE education_private.yks_import_receipts
    ADD COLUMN client_source_kind text,
    ADD COLUMN client_pdf_sha256 text,
    ADD CONSTRAINT yks_client_source_pair CHECK (
      CASE WHEN client_source_kind IS NULL OR client_source_kind IN ('EXCEL','CSV','TSV','TXT') THEN client_pdf_sha256 IS NULL
           WHEN client_source_kind='PDF' THEN client_pdf_sha256 IS NOT NULL AND client_pdf_sha256 ~ '^[0-9a-f]{64}$'
           ELSE false END);
  COMMENT ON COLUMN public.exam_result_imports.source_pdf_sha256 IS 'SHA-256 of server-read PDF bytes. pdf_sha256 remains the result digest.';
  COMMENT ON COLUMN education_private.yks_import_receipts.client_pdf_sha256 IS 'Browser-reported digest. The server does not receive the local YKS file.';

  -- Keep existing signatures, replay checks, RLS context and subject validation.
  original := pg_get_functiondef(common_fn);
  revised := replace(original,'created_by, has_manual_corrections',
    'created_by, has_manual_corrections, source_kind, source_pdf_sha256');
  IF revised=original THEN RAISE EXCEPTION '107: common columns'; END IF;
  original := revised;
  revised := replace(original,'p_created_by, v_has_manual',
    $args$p_created_by, v_has_manual, p_rows->0->'import_source'->>'kind', p_rows->0->'import_source'->>'sha256'$args$);
  IF revised=original THEN RAISE EXCEPTION '107: common values'; END IF;
  EXECUTE revised;

  original := pg_get_functiondef(yks_fn);
  revised := replace(original,'payload_hash,saved_count) VALUES(o,key,a,h,n)',
    $args$payload_hash,saved_count,client_source_kind,client_pdf_sha256)
    VALUES(o,key,a,h,n,p->'fileSource'->>'kind',p->'fileSource'->>'sha256')$args$);
  IF revised=original THEN RAISE EXCEPTION '107: YKS receipt'; END IF;
  EXECUTE revised;
  IF before_attrs IS DISTINCT FROM
     (SELECT jsonb_agg(to_jsonb(p)-'prosrc' ORDER BY oid) FROM pg_proc p WHERE oid IN (common_fn,yks_fn)) THEN
    RAISE EXCEPTION '107: writer metadata changed';
  END IF;
END $migration$;
