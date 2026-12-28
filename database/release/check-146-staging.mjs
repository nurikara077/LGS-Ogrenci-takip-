// Disposable staging schema only. No URLs or credentials. Start outside a transaction.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export async function checkStaging146(db) {
  assert.equal(db.dataDir,'memory://');
  const rows=async sql=>(await db.query(sql)).rows;
  const run=sql=>db.exec(sql);
  const read=file=>readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r','');
  const file='20261228123845_staging_homework.sql';
  const up=read('../reconcile/'+file), down=read('../reconcile/rollback-'+file);
  const [actor]=await rows("SELECT current_user AS actor,rolsuper,pg_has_role('postgres','lgs_education_runtime','SET') AS runtime FROM pg_roles WHERE rolname='postgres'");
  assert.deepEqual(actor,{actor:'isolated_bootstrap',rolsuper:false,runtime:false});
  const apply=async sql=>{
    await run('SET SESSION AUTHORIZATION postgres');
    try { await run(sql); } finally { await run('SET SESSION AUTHORIZATION isolated_bootstrap'); }
  };
  const state=async()=>({
    functions:await rows(`SELECT p.oid,p.proname,p.proowner,p.proacl::text,p.proconfig,p.prosecdef,
      pg_get_functiondef(p.oid) AS ddl FROM pg_proc p
      WHERE p.pronamespace IN ('public'::regnamespace,'education_private'::regnamespace)
      AND p.prokind='f' ORDER BY p.oid`),
    roles:await rows('SELECT * FROM pg_roles ORDER BY oid'),
    members:await rows('SELECT * FROM pg_auth_members ORDER BY oid'),
    schemas:await rows('SELECT oid,nspowner,nspacl::text FROM pg_namespace ORDER BY oid'),
    objects:await rows(`SELECT oid,relowner,relacl::text,relrowsecurity,relforcerowsecurity FROM pg_class
      WHERE relnamespace IN ('public'::regnamespace,'education_private'::regnamespace) ORDER BY oid`),
    policies:await rows('SELECT * FROM pg_policy ORDER BY oid')
  });
  const tables=await rows(`SELECT format('%I.%I',schemaname,tablename) AS name FROM pg_tables
    WHERE schemaname IN ('public','education_private') ORDER BY 1`);
  assert.equal(tables.length,50);
  async function empty(){
    const [r]=await rows('SELECT '+tables.map(t=>'(SELECT count(*) FROM '+t.name+')').join('+')+' AS n');
    assert.equal(Number(r.n),0);
  }
  const before=await state();
  await empty();
  const same=async expected=>{assert.deepEqual(await state(),expected);await empty();};
  async function interrupted(sql,expected){
    const broken=sql.replace("('teacher_homework_approval','approval','","('teacher_homework_approval','approval','bad");
    assert.notEqual(broken,sql);
    await assert.rejects(apply(broken),e=>e.code==='P0001' && e.message.includes('unexpected body for education_private.teacher_homework_approval'));
    await same(expected);
  }
  // Simulate missing inherited permission without granting anything.
  await run('BEGIN');
  try {
    await run('REVOKE service_role FROM postgres; SET LOCAL ROLE postgres');
    await assert.rejects(run(up),e=>e.code==='P0001' && e.message.includes('incompatible executor'));
  } finally {await run('ROLLBACK');}
  await same(before);
  await interrupted(up,before);
  await apply(up);
  const after=await state();
  const metadata=state=>({...state,functions:state.functions.map(({ddl,...rest})=>rest)});
  assert.deepEqual(metadata(after),metadata(before));
  assert.deepEqual(after.functions.filter((f,i)=>f.ddl!==before.functions[i].ddl).map(f=>f.proname).sort(),
    ['student_portal_write','teacher_assignment_create','teacher_homework_approval','teacher_homework_manage']);
  await assert.rejects(apply(up),{code:'P0001'});
  await same(after);
  for(const role of ['anon','authenticated']){
    await run('BEGIN');
    try {
      await run('SET LOCAL ROLE '+role);
      await assert.rejects(run("SELECT public.education_assessment_rpc(NULL,NULL,NULL,'test_homework_manage',NULL)"),{code:'42501'});
    } finally {await run('ROLLBACK');}
  }
  const tests=['assignment-selection','management-scope','partial-class-homework-delete','resource-scope'];
  for(const name of tests){
    const sql=read('../../tests/sql/teacher-school-access/'+name+'.sql');
    const levels="'MIDDLE_SCHOOL','HIGH_SCHOOL'";
    assert.equal(sql.split(levels).length,2);
    for(const level of levels.replaceAll("'","").split(',')){
      // Fixtures require local administrative rights. Exercise portal operations as the API.
      let scenario=sql.replace(levels,"'"+level+"'");
      if(name!=='partial-class-homework-delete'){
        const op=/((?:j:=|PERFORM )public\.education_(?:teacher_homework_approval|teacher_homework_manage|teacher_assignment_create|student_portal_write)\([^;]+;)/g;
        scenario=scenario.replace(op,'SET LOCAL ROLE service_role; $1 RESET ROLE;');
        assert.ok(scenario.includes('SET LOCAL ROLE service_role;'));
      }
      await run('BEGIN');
      try {await run(scenario);} finally {await run('ROLLBACK');}
      console.log('146 PASS',name,level);
    }
  }

  await same(after);
  await interrupted(down,after);
  await apply(down);
  await same(before);
  await assert.rejects(apply(down),{code:'P0001'});
  await apply(up);
  await same(after);
  await apply(down);
  await same(before);
  console.log('146 PASS two cycles, negative checks, roles, ACL, empty tables',tables.length,before.functions.length,before.policies.length);
}
