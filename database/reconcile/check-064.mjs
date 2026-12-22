// Disposable PGlite only. Always roll back the rehearsal, including all test data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = file => readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r','');
const audit = read('permissions-050.sql');
const patch = read('permissions-064.sql');
const maintenance = `SELECT c.relname, r.rolname FROM pg_class c CROSS JOIN pg_roles r
  WHERE r.rolname IN ('anon','authenticated') AND c.relkind IN ('r','p')
    AND c.relnamespace IN ('public'::regnamespace,'education_private'::regnamespace)
    AND has_table_privilege(r.oid,c.oid,'MAINTAIN') ORDER BY 1,2`;
const state = `SELECT 'table' kind,oid,relacl::text acl,relrowsecurity::text config FROM pg_class
  WHERE relnamespace IN ('public'::regnamespace,'education_private'::regnamespace)
  UNION ALL SELECT 'function',oid,proacl::text,proconfig::text FROM pg_proc
  WHERE pronamespace IN ('public'::regnamespace,'education_private'::regnamespace)
  UNION ALL SELECT 'event',oid,evtfoid::text,evtenabled::text FROM pg_event_trigger
  ORDER BY 1,2`;
const clients = ['anon','authenticated'];
const list = async (db,sql) => (await db.query(sql)).rows;
const denied = async (db,role,sql) => {
  await db.exec('SAVEPOINT rejected');
  try {
    await db.exec('SET LOCAL ROLE '+role);
    await assert.rejects(db.query(sql),e=>e.code==='42501');
  } finally {
    await db.exec('ROLLBACK TO rejected; RELEASE rejected');
  }
};
const preview = "SELECT public.education_teacher_homework_preview('test','test','MIDDLE_SCHOOL')";

async function check(db) {
  const before=await list(db,audit);
  assert.equal(before.filter(r=>r.check_name==='homework_service'&&r.detail==='review').length,3);
  assert.equal(before.filter(r=>r.check_name==='client_table').length,114);
  assert.equal((await list(db,maintenance)).length,38);
  assert.ok(before.some(r=>r.check_name==='rls_auto_enable'&&r.detail==='linked'));
  await denied(db,'service_role',preview);
  await db.exec('SAVEPOINT changed_signature');
  await db.exec('ALTER FUNCTION education_private.teacher_homework_preview(text,text,public.education_level) SECURITY INVOKER');
  await assert.rejects(db.exec(patch),e=>e.message.includes('064 unexpected'));
  await db.exec('ROLLBACK TO changed_signature; RELEASE changed_signature');
  await db.exec(patch);
  const after=await list(db,audit);
  assert.equal(after.filter(r=>r.check_name==='homework_service'&&r.detail==='ok').length,6);
  assert.ok(after.some(r=>r.check_name==='rls_auto_enable'&&r.detail==='linked'));
  assert.deepEqual(after.filter(r=>!['coverage','rls_auto_enable','homework_service'].includes(r.check_name)),[]);
  assert.deepEqual(await list(db,maintenance),[]);
  const exam=await list(db,read('../../tests/sql/staging-exam-search-path.sql'));
  assert.ok(exam.length===4 && exam.every(r=>r.ok));
  console.log('PASS 6 signatures, 152 privileges removed, audit and 4 exam signatures');

  for(const role of clients) {
    await denied(db,role,preview);
    await denied(db,role,'SELECT * FROM public.tasks LIMIT 0');
    await denied(db,role,'SELECT * FROM education_private.reported_exam_points LIMIT 0');
  }
  await db.exec('CREATE TABLE public.probe_064(id int)');
  assert.equal((await list(db,"SELECT relrowsecurity FROM pg_class WHERE oid='public.probe_064'::regclass"))[0].relrowsecurity,true);
  console.log('PASS client denials and ensure_rls');

  // Exercise actual invoker wrappers under the API role, keep fixture setup privileged.
  const fixtures='../../tests/sql/teacher-school-access/';
  const scope=read(fixtures+'homework-scope.sql');
  let calls=0;
  const asService=scope.replace(/^ *(?:result:=|PERFORM )public\.education_teacher_homework_.*;$/gm,line=>{
    calls++;
    return '  SET LOCAL ROLE service_role;\n'+line+'\n  RESET ROLE;';
  });
  assert.ok(calls>0 && calls===(scope.match(/public\.education_teacher_homework_\w+\(org,/g)||[]).length);
  assert.equal(calls,23);
  await db.exec(asService);
  console.log('PASS teacher create, replay, preview, approval, revocation and isolation',calls);
  for(const file of ['exam-analytics','admin-resource-management','student-portal']) {
    let sql=read(fixtures+file+'.sql');
    if(file==='exam-analytics') {
      // The target has a mandatory fingerprint at INSERT, unlike the staging fixture.
      sql=sql.replace('pdf_sha256,created_by) VALUES(imp','pdf_sha256,created_by,content_fingerprint) VALUES(imp')
        .replace("repeat('a',64),a);","repeat('a',64),a,encode(sha256(convert_to(imp::text,'UTF8')),'hex'));");
    }
    await db.exec(sql);
    console.log('PASS',file);
  }
}

export async function rehearsePermissions(db,verify) {
  assert.equal(db.dataDir,'memory://');
  // 056 archives the function but not the managed event trigger definition.
  if(!(await list(db,"SELECT 1 FROM pg_event_trigger WHERE evtname='ensure_rls'")).length)
    await db.exec("CREATE EVENT TRIGGER ensure_rls ON ddl_command_end WHEN TAG IN ('CREATE TABLE','CREATE TABLE AS','SELECT INTO') EXECUTE FUNCTION public.rls_auto_enable()");
  const original=await list(db,state);
  await db.exec('BEGIN');
  try {
    await check(db);
    await verify('064 applied');
  }
  finally { await db.exec('ROLLBACK'); }
  assert.deepEqual(await list(db,state),original);
  await verify('064 rollback');
}
