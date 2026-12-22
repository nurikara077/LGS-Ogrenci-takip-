// Offline rehearsal only. Do not put this variant in the automatic migration chain.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const read = file => readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r', '');
const catalog = read('preflight-043.sql').trim().replace(/;$/, '');
const original = read('../../supabase/migrations/20261221194014_guard_duplicate_exam_batches.sql');
if (createHash('sha256').update(original).digest('hex') !==
    '14b70218492f9b2ae1f5aafc0c3e7d8447dd7067de6befb6fad733d816f57d31') {
  throw Error('Review 043 before extracting its YKS definitions');
}
const start = original.indexOf('ALTER TABLE education_private.yks_import_receipts ADD COLUMN batch_digest');
if (start < 0) throw Error('Missing YKS section of 043');

// The three differences are expected only when the original writer seals at INSERT.
export const preflight = `
WITH base AS (${catalog})
SELECT coalesce(
  sonuc='ONKOSUL_INCELE' AND cardinality(mevcut_043)=0
  AND incelenecek=ARRAY['columns_imports','common_unique','deferred_seal']
  AND NOT EXISTS (
    SELECT FROM (VALUES ('id','uuid'), ('organization_id','text'),
      ('education_level','public.education_level'), ('content_fingerprint','text')) AS spec(col,typ)
    WHERE NOT EXISTS (SELECT FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
      WHERE c.oid='public.exam_result_imports'::regclass AND c.relkind='r'
        AND a.attname=spec.col AND NOT a.attisdropped AND a.atttypid=to_regtype(spec.typ)
        AND (spec.col<>'content_fingerprint' OR (a.attnotnull AND NOT a.atthasdef AND a.attgenerated=''))))
  AND EXISTS (SELECT FROM pg_index i
    WHERE i.indrelid='public.exam_result_imports'::regclass
      AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive AND i.indimmediate
      AND i.indpred IS NULL AND i.indexprs IS NULL AND i.indnkeyatts=2
      AND ARRAY(SELECT a.attname::text FROM unnest(i.indkey) WITH ORDINALITY k(num,pos)
        JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.num
        WHERE k.pos<=2 ORDER BY k.pos)=ARRAY['organization_id','content_fingerprint'])
  AND NOT EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.exam_result_imports'::regclass
                  AND NOT tgisinternal)
  AND NOT EXISTS (
    SELECT FROM (VALUES
      ('public.create_exam_result_import(uuid,text,text,date,text,text,text,jsonb)','b3f0dff228b93e6d89364f082d7b31fb'),
      ('public.create_exam_result_import_once(text,timestamptz,uuid,text,text,date,text,text,text,jsonb)','592cd826e0d96be500b1470b8e6a8324')
    ) AS spec(sig,revision)
    WHERE NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=to_regprocedure(spec.sig)
      AND md5(replace(p.prosrc,chr(13),''))=spec.revision))
  ,false) AS compatible FROM base`;

// Run within one transaction. The 043 YKS section ends with the receipt trigger.
export const install = `
SET LOCAL lock_timeout='3s';
LOCK TABLE public.exam_result_imports IN ACCESS SHARE MODE;
LOCK TABLE education_private.yks_import_receipts IN ACCESS EXCLUSIVE MODE;
DO $guard$
#variable_conflict use_column
BEGIN
  IF (${preflight}) IS NOT TRUE THEN
    RAISE EXCEPTION '063 incompatible or already installed';
  END IF;
END $guard$;
${original.slice(start)}`;

// Never silently discard digests created after installation.
export const rollback = `
SET LOCAL lock_timeout='3s';
LOCK TABLE education_private.yks_import_receipts IN ACCESS EXCLUSIVE MODE;
DO $guard$ BEGIN
  IF to_regprocedure('education_private.check_legacy_exam_content()') IS NOT NULL
    OR EXISTS (SELECT FROM pg_trigger WHERE tgrelid='public.exam_result_imports'::regclass
      AND NOT tgisinternal) THEN RAISE EXCEPTION '063 unexpected common exam guard'; END IF;
  IF EXISTS (SELECT FROM education_private.yks_import_receipts WHERE batch_digest IS NOT NULL)
  THEN RAISE EXCEPTION '063 preserve new digests before rollback'; END IF;
END $guard$;
DROP TRIGGER check_yks_batch ON education_private.yks_import_receipts;
DROP FUNCTION education_private.check_yks_batch();
DROP FUNCTION education_private.yks_batch_digest(text,uuid);
DROP INDEX education_private.yks_batch_once;
ALTER TABLE education_private.yks_import_receipts DROP COLUMN batch_digest;`;
