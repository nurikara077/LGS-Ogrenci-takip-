-- 048. One catalog-only SELECT. No application records or function bodies in output.
-- Run separately from any migration. A match is NOT deployment authorization.
WITH objects AS (
  SELECT to_regclass('public.exam_result_imports') AS imports,
         to_regclass('public.exam_result_import_rows') AS items,
         to_regclass('education_private.yks_exam_results') AS results,
         to_regclass('education_private.yks_import_receipts') AS receipts,
         to_regtype('public.education_level') AS level_type
), required_columns AS (
  SELECT spec.* FROM objects o CROSS JOIN LATERAL (VALUES
    ('imports',o.imports,'id','uuid'),
    ('imports',o.imports,'organization_id','text'),
    ('imports',o.imports,'education_level','public.education_level'),
    ('imports',o.imports,'content_fingerprint','text'),
    ('items',o.items,'import_id','uuid'),
    ('items',o.items,'organization_id','text'),
    ('items',o.items,'education_level','public.education_level'),
    ('items',o.items,'row_number','integer'),
    ('items',o.items,'student_number','text'),
    ('items',o.items,'student_label','text'),
    ('items',o.items,'subject_scores','jsonb'),
    ('results',o.results,'organization_id','text'),
    ('results',o.results,'request_key','uuid'),
    ('results',o.results,'student_id','text'),
    ('results',o.results,'exam_type','text'),
    ('results',o.results,'exam_date','date'),
    ('results',o.results,'scores','jsonb'),
    ('receipts',o.receipts,'organization_id','text'),
    ('receipts',o.receipts,'request_key','uuid'),
    ('receipts',o.receipts,'saved_count','integer')
  ) spec(section,rel,col,typ)
), columns_ok AS (
  SELECT r.section, bool_and(c.relkind IS NOT DISTINCT FROM 'r'
    AND a.attnum IS NOT NULL AND coalesce(a.atttypid=to_regtype(r.typ),false)
    AND (r.col<>'content_fingerprint' OR (NOT a.attnotnull AND a.attgenerated='' AND NOT a.atthasdef))
  ) AS ok
  FROM required_columns r
  LEFT JOIN pg_catalog.pg_class c ON c.oid=r.rel
  LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid=r.rel AND a.attname=r.col AND NOT a.attisdropped
  GROUP BY r.section
), keys AS (
  SELECT i.indrelid, pg_get_expr(i.indpred,i.indrelid) AS predicate,
    ARRAY(SELECT a.attname::text FROM unnest(i.indkey) WITH ORDINALITY k(num,pos)
          JOIN pg_catalog.pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.num
          WHERE k.pos<=i.indnkeyatts ORDER BY k.pos) AS cols
  FROM pg_catalog.pg_index i CROSS JOIN objects o
  WHERE i.indrelid IN (o.imports,o.results,o.receipts)
    AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive AND i.indimmediate
    AND NOT i.indnullsnotdistinct AND i.indexprs IS NULL
), routines AS (
  -- Body checksums identify repository revisions, not permissions or equivalence.
  SELECT p.oid,p.proname,p.prorettype,p.prosecdef,p.provolatile,p.proisstrict,
    p.proconfig,md5(replace(p.prosrc,chr(13),'')) AS revision, l.lanname
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_language l ON l.oid=p.prolang
  WHERE p.prokind='f' AND NOT p.proretset
    AND p.proname IN ('exam_result_content_fingerprint','seal_new_exam_import',
      'seal_common_exam','common_exam_digest','admin_yks_create','education_admin_yks_create')
), checks AS (
  SELECT 'columns_'||section AS item,ok FROM columns_ok
  UNION ALL
  SELECT 'fingerprint', EXISTS (
    SELECT FROM routines p WHERE p.oid=to_regprocedure('public.exam_result_content_fingerprint(jsonb)')
    AND p.prorettype='text'::regtype AND p.provolatile='i' AND p.proisstrict AND NOT p.prosecdef
    AND p.lanname='sql' AND p.revision='ad8d3d428ce265650a8bc89bf25a8175'
    AND p.proconfig @> ARRAY['search_path=pg_catalog, public, extensions']
    AND to_regprocedure('extensions.digest(text,text)') IS NOT NULL
  )
  UNION ALL
  SELECT 'deferred_seal', EXISTS (
    SELECT FROM pg_catalog.pg_trigger t JOIN routines p ON p.oid=t.tgfoid CROSS JOIN objects o
    WHERE t.tgrelid=o.imports AND t.tgtype=5 -- AFTER INSERT FOR EACH ROW
      AND t.tgenabled IN ('O','A') AND t.tgdeferrable AND t.tginitdeferred
      AND t.tgqual IS NULL AND t.tgnargs=0 AND p.prosecdef AND p.lanname='plpgsql'
      AND p.proconfig @> ARRAY['search_path=""']
      AND ((p.oid=to_regprocedure('education_private.seal_new_exam_import()')
            AND p.revision='9ec3a1558384a5763ff21a6ac39b5bc7')
        OR (p.oid=to_regprocedure('education_private.seal_common_exam()')
            AND p.revision='3c3cc84d351a38317e2f6884d37f4425'
            AND EXISTS (SELECT FROM routines d WHERE d.proname='common_exam_digest'
              AND d.oid IN (SELECT f.oid FROM pg_catalog.pg_proc f
                WHERE f.pronamespace=to_regnamespace('education_private') AND f.pronargs=3
                AND f.proargtypes[0]='uuid'::regtype AND f.proargtypes[1]='text'::regtype
                AND f.proargtypes[2]=o.level_type)
              AND d.prorettype='text'::regtype AND d.lanname='sql' AND NOT d.prosecdef
              AND d.revision='e3a1b8b67d23a63ac63800c97df02a80')))
  )
  UNION ALL
  SELECT 'common_unique', EXISTS (SELECT FROM keys k,objects o WHERE k.indrelid=o.imports
    AND k.cols=ARRAY['organization_id','education_level','content_fingerprint']
    AND (k.predicate IS NULL OR k.predicate='(content_fingerprint IS NOT NULL)'))
  UNION ALL
  SELECT 'yks_request_keys', EXISTS (SELECT FROM keys k,objects o WHERE k.indrelid=o.receipts
    AND k.cols=ARRAY['organization_id','request_key'] AND k.predicate IS NULL)
    AND EXISTS (SELECT FROM keys k,objects o WHERE k.indrelid=o.results
    AND k.cols=ARRAY['organization_id','request_key','student_id'] AND k.predicate IS NULL)
  UNION ALL
  SELECT 'yks_writer', EXISTS (SELECT FROM routines p
    WHERE p.oid=to_regprocedure('education_private.admin_yks_create(text,text,jsonb)')
      AND p.prosecdef AND p.lanname='plpgsql' AND p.prorettype='jsonb'::regtype
      AND p.proconfig @> ARRAY['search_path=""']
      AND p.revision IN ('8e2653124ae5a6562b51a6fedb9575e8','ce2794974595647e63b1cb8ef9f73e78'))
    AND EXISTS (SELECT FROM routines p
    WHERE p.oid=to_regprocedure('public.education_admin_yks_create(text,text,jsonb)')
      AND NOT p.prosecdef AND p.lanname='sql' AND p.prorettype='jsonb'::regtype
      AND p.revision='9d1a120bdc92a4a8ec67cb1db0577d84')
), markers AS (
  -- Detect collisions even when a previous attempt stopped part-way through.
  SELECT m.* FROM objects o CROSS JOIN LATERAL (VALUES
    ('batch_digest',EXISTS (SELECT FROM pg_catalog.pg_attribute WHERE attrelid=o.receipts
      AND attname='batch_digest' AND NOT attisdropped)),
    ('yks_batch_once',to_regclass('education_private.yks_batch_once') IS NOT NULL),
    ('legacy_function',to_regprocedure('education_private.check_legacy_exam_content()') IS NOT NULL),
    ('digest_function',to_regprocedure('education_private.yks_batch_digest(text,uuid)') IS NOT NULL),
    ('batch_function',to_regprocedure('education_private.check_yks_batch()') IS NOT NULL),
    ('legacy_trigger',EXISTS (SELECT FROM pg_catalog.pg_trigger WHERE tgrelid=o.imports AND tgname='check_legacy_exam_content')),
    ('batch_trigger',EXISTS (SELECT FROM pg_catalog.pg_trigger WHERE tgrelid=o.receipts AND tgname='check_yks_batch'))
  ) m(item,found)
)
SELECT CASE
  WHEN (SELECT bool_and(found) FROM markers) THEN '043_NESNELERI_VAR_TEKRARLAMA'
  WHEN (SELECT bool_or(found) FROM markers) THEN 'KISMI_VEYA_CAKISAN_043_DUR'
  WHEN NOT (SELECT bool_and(ok IS TRUE) FROM checks) THEN 'ONKOSUL_INCELE'
  ELSE 'YAPISAL_ESLESME' END AS sonuc,
  ARRAY(SELECT item FROM checks WHERE ok IS NOT TRUE ORDER BY item) AS incelenecek,
  ARRAY(SELECT item FROM markers WHERE found ORDER BY item) AS mevcut_043;
