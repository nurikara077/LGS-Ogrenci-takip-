// 146. Use only a disposable, role-reconciled local snapshot, outside a transaction.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export async function checkDispatch146(db, afterWeekly=true) {
  assert.equal(db.dataDir,'memory://');
  const rows=async sql=>(await db.query(sql)).rows;
  const run=sql=>db.exec(sql);
  const read=file=>readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r','');
  const file='20261228114602_homework_dispatch.sql';
  const up=read('../reconcile/'+file), down=read('../reconcile/rollback-'+file);
  const [context]=await rows("SELECT current_user AS actor,rolsuper FROM pg_roles WHERE rolname='postgres'");
  assert.deepEqual(context,{actor:'isolated_bootstrap',rolsuper:false});
  const routines=()=>rows(`SELECT p.oid,p.proname,p.proowner,p.proacl::text,p.proconfig,p.prosecdef,
    pg_get_functiondef(p.oid) AS ddl FROM pg_proc p
    WHERE p.pronamespace IN ('public'::regnamespace,'education_private'::regnamespace)
    AND p.prokind='f' ORDER BY p.oid`);
  const tables=await rows(`SELECT format('%I.%I',schemaname,tablename) AS name FROM pg_tables
    WHERE schemaname IN ('public','education_private','storage','supabase_migrations') ORDER BY 1`);
  assert.equal(tables.length,51);
  const data=()=>rows(tables.map(({name})=>`SELECT '${name}' AS name,count(*)::int AS n,
    encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest
    FROM ${name} t`).join(' UNION ALL ')+' ORDER BY 1');
  const before=await routines(), snapshot=await data();
  const same=async expected=>{
    assert.deepEqual(await routines(),expected);
    assert.deepEqual(await data(),snapshot);
  };
  // Force a mismatch on the fourth caller. The preceding three must not survive.
  async function interrupted(sql,expected){
    const broken=sql.replace("('teacher_homework_approval','approval','","('teacher_homework_approval','approval','bad");
    assert.notEqual(broken,sql);
    await assert.rejects(run(broken),e=>e.code==='P0001' && e.message.includes('unexpected body for education_private.teacher_homework_approval'));
    await same(expected);
  }
  const checkApplied=async()=>{
    const now=await routines();
    const old=now.filter(f=>before.some(b=>b.oid===f.oid));
    const metadata=list=>list.map(({ddl,...other})=>other);
    assert.deepEqual(metadata(old),metadata(before));
    assert.deepEqual(old.filter((f,i)=>f.ddl!==before[i].ddl).map(f=>f.proname).sort(),
      ['student_portal_write','teacher_assignment_create','teacher_homework_approval','teacher_homework_manage']);
    const extra=now.filter(f=>!before.some(b=>b.oid===f.oid));
    assert.deepEqual(extra.map(f=>f.proname).sort(),['approval','create','manage','submit'].map(x=>'homework_146_'+x));
    for(const f of extra){
      assert.ok(f.prosecdef);
      const roles=await rows(`SELECT rolname FROM pg_roles WHERE NOT rolsuper AND has_function_privilege(oid,${f.oid}::oid,'EXECUTE') ORDER BY 1`);
      assert.deepEqual(roles.map(r=>r.rolname),['lgs_education_runtime','postgres']);
      for(const role of ['anon','authenticated','service_role','postgres']){
        const call=role==='postgres'?"assessment_rpc(NULL,NULL,NULL,'test_homework_create',NULL)":f.proname+'(NULL,NULL,NULL,NULL)';
        await run('BEGIN');
        try {
          await run('SET LOCAL ROLE '+role);
          await assert.rejects(run('SELECT education_private.'+call),{code:'42501'});
        } finally {await run('ROLLBACK');}
      }
    }
    await same(now);
    return now;
  };
  await interrupted(up,before);
  await run(up);
  const after=await checkApplied();
  await assert.rejects(run(up),{code:'P0001'});
  await same(after);
  const tests=['assignment-selection','management-scope','partial-class-homework-delete'];
  if(afterWeekly)tests.push('resource-scope');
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
  await run(down);
  await same(before);
  await assert.rejects(run(down),{code:'P0001'});
  await same(before);
  await run(up);
  await checkApplied();
  await run(down);
  await same(before);
  console.log('146 PASS two cycles, interrupted and duplicate attempts, roles, data',before.length,after.length);
}
