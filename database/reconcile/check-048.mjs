// Only an ephemeral in-memory database. No connection string or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';

const db = new PGlite({extensions:{pgcrypto}});
const read = path => readFileSync(path,'utf8');
const sql = read('preflight-043.sql');
const base = read('../staging-applied/20261219200510_staging_fingerprint_future_exam_imports_only.sql');
const writer = read('../../docs/staging-migrations/teacher_portal_exam_results.sql');
const release = read('../release/release.sql');
const common = read('common.sql');
const migration = read('../../supabase/migrations/20261221194014_guard_duplicate_exam_batches.sql');
function part(source,start,end) {
  const i=source.indexOf(start), j=source.indexOf(end,i+start.length);
  assert.ok(i>=0 && j>i,start);
  return source.slice(i,j);
}
const exec = s=>db.exec(s);
let count=0;
async function check(label,result,missing=[],markers=0,instance=db) {
  await instance.exec('BEGIN READ ONLY');
  try {
    const {rows}=await instance.query(sql);
    assert.equal(rows.length,1);
    assert.equal(rows[0].sonuc,result,label);
    assert.deepEqual(rows[0].incelenecek,missing,label);
    assert.equal(rows[0].mevcut_043.length,markers,label);
    console.log('OK',label);
    count++;
  } finally {await instance.exec('ROLLBACK');}
}
const review='ONKOSUL_INCELE', match='YAPISAL_ESLESME', partial='KISMI_VEYA_CAKISAN_043_DUR';
try {
  await check('empty schema',review,['columns_imports','columns_items','columns_receipts','columns_results',
    'common_unique','deferred_seal','fingerprint','yks_request_keys','yks_writer']);
  await exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA education_private; CREATE SCHEMA extensions;
    CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
    CREATE TYPE public.education_level AS ENUM ('MIDDLE_SCHOOL','HIGH_SCHOOL');
    CREATE TABLE public.organizations(id text PRIMARY KEY);
    CREATE TABLE public.users(id text PRIMARY KEY);
    CREATE TABLE public.students(organization_id text,education_level public.education_level,id text,
      PRIMARY KEY(organization_id,education_level,id));
    CREATE TABLE public.exam_result_imports(id uuid PRIMARY KEY,organization_id text,education_level public.education_level);
    CREATE TABLE public.exam_result_import_rows(import_id uuid,organization_id text,education_level public.education_level,
      student_number text,student_label text,row_number integer,subject_scores jsonb);
    ${part(release,'CREATE TABLE education_private.yks_exam_results','ALTER TABLE education_private.yks_exam_results ENABLE')}
    ${part(writer,'CREATE OR REPLACE FUNCTION education_private.admin_yks_create(', 'CREATE OR REPLACE FUNCTION education_private.teacher_exam_preview(')}
    ${part(writer,'CREATE OR REPLACE FUNCTION public.education_admin_yks_create(', 'REVOKE ALL')}
    ${part(base,'CREATE FUNCTION public.exam_result_content_fingerprint','CREATE UNIQUE INDEX common_exam_content')}
  `);
  await check('no automatic digest or index',review,['common_unique','deferred_seal']);
  await exec(base.slice(base.indexOf('CREATE UNIQUE INDEX common_exam_content')));
  await check('staging definition',match);
  const snapshot=await db.dumpDataDir();
  for(const [label,mutation,missing] of [
    ['disabled trigger','ALTER TABLE public.exam_result_imports DISABLE TRIGGER common_exam_seal','deferred_seal'],
    ['different body',`CREATE OR REPLACE FUNCTION education_private.seal_new_exam_import() RETURNS trigger
       LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN RETURN NULL; END $$`,'deferred_seal'],
    ['wrong scope',`DROP INDEX public.common_exam_content;
       CREATE UNIQUE INDEX common_exam_content ON public.exam_result_imports(organization_id,content_fingerprint)`,'common_unique'],
    ['wrong predicate',`DROP INDEX public.common_exam_content;
       CREATE UNIQUE INDEX common_exam_content ON public.exam_result_imports(organization_id,education_level,content_fingerprint)
       WHERE organization_id IS NOT NULL`,'common_unique'],
    ['wrong column type','ALTER TABLE education_private.yks_import_receipts ALTER saved_count TYPE bigint','columns_receipts'],
    ['missing writer','DROP FUNCTION public.education_admin_yks_create(text,text,jsonb)','yks_writer'],
    ['missing pgcrypto','DROP EXTENSION pgcrypto CASCADE','fingerprint'],
    ['missing request key','ALTER TABLE education_private.yks_import_receipts DROP CONSTRAINT yks_import_receipts_pkey','yks_request_keys'],
    ['immediate trigger',`DROP TRIGGER common_exam_seal ON public.exam_result_imports;
       CREATE TRIGGER common_exam_seal AFTER INSERT ON public.exam_result_imports
       FOR EACH ROW EXECUTE FUNCTION education_private.seal_new_exam_import()`,'deferred_seal'],
  ]) {
    // Isolate each synthetic mutation without relaxing the read-only check.
    const copy=await PGlite.create({loadDataDir:snapshot,extensions:{pgcrypto}});
    try {
      await copy.exec(mutation);
      await check(label,review,[missing],0,copy);
    } finally {await copy.close();}
  }
  await exec('ALTER TABLE education_private.yks_import_receipts ADD COLUMN batch_digest bytea');
  await check('partial migration',partial,[],1);
  await exec('ALTER TABLE education_private.yks_import_receipts DROP COLUMN batch_digest');
  await exec('BEGIN;'+migration+'COMMIT;');
  await check('all names present','043_NESNELERI_VAR_TEKRARLAMA',[],7);
  await exec(read('rollback-043-duplicate-exam-batches.sql'));
  await exec('DROP TRIGGER common_exam_seal ON public.exam_result_imports; DROP INDEX public.common_exam_content;');
  await exec(common.slice(common.indexOf('CREATE UNIQUE INDEX common_exam_content')));
  await check('alternative deferred implementation',match);
  console.log(count,'checks passed');
} catch(e) {
  console.error(e.message,e.position??'');
  process.exitCode=1;
} finally {await db.close();}
