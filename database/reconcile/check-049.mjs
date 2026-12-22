import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
const db=new PGlite({extensions:{pgcrypto}});
const read=p=>readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const run=s=>db.exec(s);
// Run from database/release with the same in-memory starting point as portal-check.mjs.
// The archive contains DDL only. Never accepts a URL, credentials or a data dump.
async function setup(){
 const fixture=read('../lgs-phase1/tests/fixture.sql');
 const tables=read('../../docs/schema-recovery/production/tables.sql').split('\n').filter(l=>l.startsWith('CREATE TABLE')).join('\n');
 await run(`CREATE SCHEMA extensions;
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 ${tables}
 ${read('portal-fixture.sql')}
 ALTER TABLE public.students ADD CONSTRAINT students_user_id_key UNIQUE(user_id);
 ALTER TABLE public.teachers ADD CONSTRAINT teachers_user_id_key UNIQUE(user_id);
 ALTER TABLE public.users ADD PRIMARY KEY(id);
 ALTER TABLE public.organizations ADD PRIMARY KEY(id);
 ALTER TABLE public.teachers ADD PRIMARY KEY(id);
 ALTER TABLE public.students ADD PRIMARY KEY(id);
 ALTER TABLE public.tasks ADD PRIMARY KEY(id);
 ${fixture.slice(fixture.indexOf('CREATE FUNCTION stamp'),fixture.indexOf('CREATE TABLE tasks'))}
 SET lgs.middle_only='confirmed'; SET lgs.restore_verified='confirmed'; SET lgs.release_approved='confirmed'; SET lgs.portal_approved='confirmed';`);
 const initial=read('release.sql');
 for(const t of initial.match(/LOCK TABLE (.+) IN SHARE/)[1].split(', '))await run('alter table '+t+' enable row level security');

 const portal=execFileSync(process.env.PYTHON || 'python3',['-B','build.py','--with-portal','--apply-script'],{encoding:'utf8'});
 await run(`INSERT INTO public.organizations(id,name) VALUES('org','Demo');
 INSERT INTO public.users(id,organization_id,role,is_active) VALUES('admin','org','ADMIN',true),('s','org','STUDENT',true),('t','org','TEACHER',true);
 SET lgs.unassigned_reviewed='confirmed'; SET lgs.portal_org='org';SET lgs.portal_admin='admin';
 INSERT INTO students(id,organization_id,user_id) VALUES('p','org','s');`);
 await run(portal.replace(/\r\n/g,'\n'));
 const base=read('../staging-applied/20261219200510_staging_fingerprint_future_exam_imports_only.sql');

 await run(`CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
 ALTER TABLE exam_result_import_rows ALTER COLUMN import_id TYPE uuid USING import_id::uuid, ALTER COLUMN subject_scores TYPE jsonb USING subject_scores::jsonb, ALTER COLUMN row_number TYPE integer USING row_number::int;
 `+base.slice(base.indexOf('CREATE FUNCTION public.'),base.indexOf('ALTER TABLE public.exam_result_imports ADD COLUMN')));

 await run(base.slice(base.indexOf('CREATE UNIQUE INDEX common_exam_content')));
 // Restore the four actual RPC definitions and their grants, not placeholders.
 const corrections=migration('202611220001_exam_result_manual_corrections');
 const start=corrections.indexOf('CREATE OR REPLACE FUNCTION public.create_exam_result_import(');
 assert.ok(start>=0);
 await run(corrections.slice(start));
 await run(migration('202611290001_exam_result_metadata_edit'));
 await run(`ALTER TABLE public.users ALTER is_active SET DEFAULT true;
   ALTER TABLE public.audit_logs ALTER id SET DEFAULT gen_random_uuid(), ALTER created_at SET DEFAULT now();
   UPDATE public.users SET display_name='Synthetic Admin' WHERE id='admin';
   INSERT INTO public.users(id,organization_id,role,display_name) VALUES ('hs','org','STUDENT','Synthetic');
   INSERT INTO public.students(id,organization_id,user_id,education_level) VALUES('hs-p','org','hs','HIGH_SCHOOL');
   INSERT INTO public.user_education_level_access(organization_id,user_id,education_level)
     VALUES('org','hs','HIGH_SCHOOL'),('org','admin','HIGH_SCHOOL') ON CONFLICT DO NOTHING;`);
}

const migration=name=>read('../../supabase/migrations/'+name+'.sql');
const steps=[
 ['028',migration('20261220202057_teacher_class_topic_homework')],
 ['007',read('../staging-applied/20261220210650_staging_exam_search_path.sql')],
 ['034',migration('20261221101935_teacher_book_progress')],
 ['035',migration('20261221103458_teacher_student_page_colors')],
 ['036',migration('20261221111536_weekly_page_schedule')],
 ['043',migration('20261221194014_guard_duplicate_exam_batches')],
];
const rows=async sql=>(await db.query(sql)).rows;
const atomic=sql=>run('BEGIN;\n'+sql+'\nCOMMIT;');
const equal=(a,b,label)=>assert.ok(JSON.stringify(a)===JSON.stringify(b),label);
const functions=async()=>Object.fromEntries((await rows(`
 SELECT p.oid::regprocedure::text AS sig, pg_get_functiondef(p.oid) AS body,
        p.proowner::text AS owner,p.proacl::text AS acl,p.proconfig AS config
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('public','education_private') AND p.prokind='f' ORDER BY sig
`)).map(({sig,...definition})=>[sig,definition]));

const objects=()=>rows(`
 SELECT 'index' AS kind,indexdef AS def FROM pg_indexes WHERE schemaname IN ('public','education_private')
 UNION ALL SELECT 'trigger',pg_get_triggerdef(t.oid)||t.tgenabled::text FROM pg_trigger t
 JOIN pg_class c ON t.tgrelid=c.oid JOIN pg_namespace n ON c.relnamespace=n.oid
 WHERE NOT t.tgisinternal AND n.nspname IN ('public','education_private')
 UNION ALL SELECT 'column',jsonb_build_array(table_schema,table_name,column_name,data_type,is_nullable,column_default)::text
 FROM information_schema.columns WHERE table_schema IN ('public','education_private')
 UNION ALL SELECT 'table',jsonb_build_array(n.nspname,c.relname,c.relacl,c.relrowsecurity)::text
 FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
 WHERE c.relkind='r' AND n.nspname IN ('public','education_private')
 ORDER BY 1,2`);

// Compare all business columns, including duplicate row counts. Only 043's
// newly introduced digest is handled separately, since reversal removes it.
async function data(){
 const tables=await rows(`SELECT format('%I.%I',schemaname,tablename) AS name FROM pg_tables
   WHERE schemaname IN ('public','education_private') ORDER BY name`);
 const result={};
 for(const {name} of tables){
   const projection=name==='education_private.yks_import_receipts'?"to_jsonb(t)-'batch_digest'":'to_jsonb(t)';
   result[name]=(await rows(`SELECT count(*)::int AS n,
       encode(sha256(convert_to(coalesce(jsonb_agg(v ORDER BY v)::text,'[]'),'UTF8')),'hex') AS digest
       FROM (SELECT ${projection} AS v FROM ${name} t) q`))[0];
 }
 return result;
}
async function sample(i,renamed=false){
 // Distinct dates and scores. Each pair must survive both commits and reversal.
 await atomic(`
   INSERT INTO public.exam_result_imports(id,organization_id,education_level,title,exam_date,pdf_path,pdf_sha256,created_by)
    VALUES('00000000-0000-0000-0000-00000000000${i}','org','MIDDLE_SCHOOL','Exam ${i}',current_date,'${i}.pdf',repeat('${i}',64),'admin');
   INSERT INTO public.exam_result_import_rows(import_id,organization_id,education_level,row_number,title,exam_date,student_label,student_number,subject_scores,status)
    VALUES('00000000-0000-0000-0000-00000000000${i}','org','MIDDLE_SCHOOL',1,'Exam ${i}',current_date,'Example','001',
    jsonb_build_array(jsonb_build_object('subject_id','MAT','correct',${i},'incorrect',1,'question_count',20)),'NEEDS_REVIEW');
   SELECT public.education_admin_yks_create('org','admin',jsonb_build_object(
    'requestId',gen_random_uuid(),'examType','YDT','title','${renamed?'Renamed':'Sample'} ${i}','examDate',current_date-${i},
    'rows',jsonb_build_array(jsonb_build_object('studentId','hs-p','expectedName','Synthetic','expectedNumber',NULL,
     'scores',jsonb_build_array(jsonb_build_object('section','LANGUAGE','correct',${i},'incorrect',1))))));`);
}
const preflight=async()=>assert.equal((await rows(read('../reconcile/preflight-043.sql')))[0].sonuc,'YAPISAL_ESLESME');
const receipts=()=>rows(`SELECT organization_id,request_key,payload_hash,saved_count FROM education_private.yks_import_receipts ORDER BY request_key`);
const counts={'028':[2,4],'007':[4,0],'034':[1,0],'035':[1,0],'036':[2,0],'043':[0,3]};
async function rehearse(){
 await setup();
 await preflight();
 await sample(1);
 const original=await data(),schema=await objects(),history=[];
 console.log('Baseline tables',Object.keys(original).length);
 for(const [id,sql] of steps){
   const before=await functions();
   if(id==='043')await preflight();
   if(id==='028')await run(sql); // Contains its own BEGIN/COMMIT.
   else await atomic(sql);
   const after=await functions();
   const added=Object.keys(after).filter(k=>!before[k]);
   const changed=Object.keys(before).filter(k=>before[k].body!==after[k]?.body);
   equal([changed.length,added.length],counts[id],id+' unexpected function delta');
   for(const key of Object.keys(before)){
     assert.equal(before[key].owner,after[key].owner);
     assert.equal(before[key].acl,after[key].acl,key+' grants changed');
   }
   if(id==='007'){
     const checks=await rows(read('../../tests/sql/staging-exam-search-path.sql'));
     assert.ok(checks.length===4 && checks.every(x=>x.ok));
   }
   history.push({id,before,after,added,changed});
   console.log('Committed',id,changed.length,added.length);
 }
 equal(await data(),original,'forward row drift');
 await sample(2);
 const expected=await data();
 for(const name of ['public.exam_result_imports','public.exam_result_import_rows','education_private.yks_import_receipts','education_private.yks_exam_results']){
   assert.equal(expected[name].n,2,name);
 }
 const keys=await receipts();
 const saved=await rows(`SELECT organization_id,request_key,encode(batch_digest,'hex') AS digest
   FROM education_private.yks_import_receipts WHERE batch_digest IS NOT NULL
   AND batch_digest=education_private.yks_batch_digest(organization_id,request_key)`);
 assert.ok(saved.length===1 && saved[0].digest.length===64);
 console.log('New receipt digest verified and retained in memory');
 for(const {id,before,after,changed,added} of history.reverse()){
   equal(await functions(),after,id+' definition drift before reversal');
   if(id==='043'){
     await run(read('../reconcile/rollback-043-duplicate-exam-batches.sql'));
     equal(await receipts(),keys,'receipt drift');
     assert.ok(keys.some(k=>k.organization_id===saved[0].organization_id && k.request_key===saved[0].request_key));
   }else{
     // Restore only the changed definitions captured immediately before this step.
     const restore=changed.map(k=>before[k].body+';');
     if(id==='028'){
       assert.ok(added.every(k=>k.startsWith('education_private.portal_')));
       restore.push('DROP FUNCTION '+added.join(', ')+';');
     }
     await atomic(restore.join('\n'));
   }
   equal(await functions(),before,id+' incomplete reversal');
   console.log('Reversed',id);
 }
 equal(await objects(),schema,'index, trigger, column or table drift');
 equal(await data(),expected,'rollback row drift');
 await preflight();
 console.log('PASS: definitions, grants, schema and retained rows');
}
// Optional 051 extension. Only the private synthetic instance above is used.
async function verifyDigestRecovery(){
 const {createCipheriv,createDecipheriv,randomBytes}=await import('node:crypto');
 const {mkdtempSync,writeFileSync,unlinkSync,rmdirSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const sql=steps.find(([id])=>id==='043')[1];
 await atomic(sql);
 await sample(3);
 await sample(4);
 const snapshot=()=>rows(`SELECT organization_id,request_key,payload_hash,saved_count,
   encode(batch_digest,'hex') AS digest FROM education_private.yks_import_receipts
   ORDER BY organization_id,request_key`);
 const baseline=await data();
 const all=await snapshot();
 const records=all.filter(r=>r.digest!==null);
 assert.equal(all.length,4);
 assert.equal(records.length,2);
 assert.equal(new Set(records.map(r=>r.digest)).size,2);
 const key=randomBytes(32),iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',key,iv);
 const body=Buffer.concat([cipher.update(JSON.stringify(records),'utf8'),cipher.final()]);
 const dir=mkdtempSync(join(tmpdir(),'synthetic-051-'));
 const file=join(dir,'receipts.bin');
 const unpack=bytes=>{
   const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
   decipher.setAuthTag(bytes.subarray(12,28));
   return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8'));
 };
 const restore=async entries=>db.transaction(async tx=>{
   for(const r of entries){
     const result=await tx.query(`UPDATE education_private.yks_import_receipts
       SET batch_digest=decode($5,'hex')
       WHERE organization_id=$1 AND request_key=$2 AND payload_hash=$3 AND saved_count=$4
       AND batch_digest IS NULL AND education_private.yks_batch_digest(organization_id,request_key)=decode($5,'hex')
       RETURNING 1`,[r.organization_id,r.request_key,r.payload_hash,r.saved_count,r.digest]);
     assert.equal(result.rows.length,1,'receipt mismatch');
   }
   equal((await tx.query(`SELECT organization_id,request_key,payload_hash,saved_count,
     encode(batch_digest,'hex') AS digest FROM education_private.yks_import_receipts
     ORDER BY organization_id,request_key`)).rows,all,'incomplete restore');
 });
 try{
   writeFileSync(file,Buffer.concat([iv,cipher.getAuthTag(),body]),{flag:'wx',mode:0o600});
   equal(unpack(readFileSync(file)),records,'backup readback');
   await run(read('../reconcile/rollback-043-duplicate-exam-batches.sql'));
   await preflight();
   equal(await data(),baseline,'business data lost during reversal');
   await atomic(sql);
   const empty=await snapshot();
   assert.ok(empty.length===4 && empty.every(r=>r.digest===null));
   const corrupt=readFileSync(file);
   corrupt[corrupt.length-1]^=1;
   assert.throws(()=>unpack(corrupt));
   const backup=unpack(readFileSync(file));
   await assert.rejects(restore(backup.slice(0,1)),/incomplete restore/);
   equal(await snapshot(),empty,'partial restore leaked');
   await assert.rejects(restore([backup[0],{...backup[1],organization_id:'other'}]),/receipt mismatch/);
   equal(await snapshot(),empty,'wrong organization leaked');
   await assert.rejects(restore([backup[0],{...backup[1],digest:backup[0].digest}]),/receipt mismatch/);
   equal(await snapshot(),empty,'wrong digest leaked');
   await restore(backup);
   equal(await snapshot(),all,'restored digest mismatch');
   await assert.rejects(sample(3,true),e=>e.code==='23505' && e.constraint==='yks_batch_once');
   await run('ROLLBACK');
   equal(await snapshot(),all,'duplicate receipt leaked');
   equal(await data(),baseline,'business data changed');
   console.log('PASS 051: 2 restored, 2 historical nulls, tamper, partial, scope, wrong digest, duplicate, '+Object.keys(baseline).length+' tables');
 }finally{
   key.fill(0);
   unlinkSync(file);
   rmdirSync(dir);
 }
}
try {
 await rehearse();
 if(process.argv.includes('--verify-051'))await verifyDigestRecovery();
}
catch(e){console.error(e.code??'ERROR',e.message,e.where?.slice(-220)??'');process.exitCode=1;}
finally {await db.close();}
