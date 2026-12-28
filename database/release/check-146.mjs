// Task 146. Disposable PGlite only. Run against the reconciled backup, outside any transaction.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export async function check146(db, migrated=false) {
  assert.equal(db.dataDir, 'memory://');
  const run = sql => db.exec(sql);
  const rows = async sql => (await db.query(sql)).rows;
  const read = name => readFileSync(new URL('../../tests/sql/teacher-school-access/'+name+'.sql',import.meta.url),'utf8').replaceAll('\r','');
  const rpc = 'education_private.assessment_rpc';
  const signature = '(text,text,public.education_level,jsonb)';
  const grants = () => rows(`SELECT oid,proowner,proacl::text,pg_get_functiondef(oid) ddl
    FROM pg_proc WHERE pronamespace IN ('education_private'::regnamespace,'public'::regnamespace)
    AND prokind='f' ORDER BY oid`);
  const baseline = await grants();
  const [guard] = await rows(`SELECT current_user AS who, NOT rolsuper AS limited,
    NOT has_function_privilege('postgres','${rpc}(text,text,public.education_level,text,jsonb)','EXECUTE') AS denied
    FROM pg_roles WHERE rolname='postgres'`);
  assert.deepEqual(guard,{who:'isolated_bootstrap',limited:true,denied:true});
  const selection = read('assignment-selection');
  const create = 'j:=public.education_teacher_assignment_create(o,a,l,p);';
  assert.equal(selection.split(create).length,4);
  // Keep the fixture and assertions privileged, use the API role for actual creation.
  const sample = selection.replace(/SELECT id INTO c FROM public.tasks[^]*?END LOOP;/,'END LOOP;')
    .replaceAll(create,'SET LOCAL ROLE service_role; '+create+' RESET ROLE;')
    .replace('END LOOP;',`IF (SELECT count(*) FROM public.task_tests WHERE organization_id=o AND resource_test_id=r)<>1
      OR NOT EXISTS (SELECT FROM public.task_tests WHERE organization_id=o AND resource_test_id=r
        AND student_id=o||'-p1'||k AND education_level=l) THEN RAISE EXCEPTION 'Roster or duplicate'; END IF;
      END LOOP;`);
  assert.notEqual(sample,selection);
  assert.ok(sample.includes('Selected replay failed') && sample.includes('MIDDLE_SCHOOL') && sample.includes('HIGH_SCHOOL'));
  await run('BEGIN');
  try {
    await run('SAVEPOINT original');
    await assert.rejects(run(sample),e=>e.code==='42501' && e.message.includes('assessment_rpc') && e.where?.includes('teacher_assignment_create'));
    await run('ROLLBACK TO original');
    for(const [name,action] of [['teacher_assignment_create','create'],['student_portal_write','submit']]){
      const caller='education_private.'+name;
      const fn='education_private.proof146_'+action;
      const [src]=await rows(`SELECT pg_get_functiondef(oid) AS ddl,proowner::regrole::text AS owner,prosecdef
        FROM pg_proc WHERE oid='${caller}${signature}'::regprocedure`);
      assert.ok(src.prosecdef && src.owner==='postgres');
      const key=rpc+"(o,a,l,'test_homework_"+action+"',";
      assert.equal(src.ddl.split(key).length,2);
      await run(`CREATE FUNCTION ${fn}${signature} RETURNS jsonb
        LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp
        AS $body$ SELECT ${rpc}($1,$2,$3,'test_homework_${action}',$4) $body$;
        ALTER FUNCTION ${fn}${signature} OWNER TO lgs_education_runtime;
        REVOKE ALL ON FUNCTION ${fn}${signature} FROM PUBLIC, anon, authenticated, service_role;
        GRANT EXECUTE ON FUNCTION ${fn}${signature} TO postgres;`);
      await run(src.ddl.replace(key,fn+'(o,a,l,'));
      const allowed=await rows(`SELECT rolname FROM pg_roles WHERE NOT rolsuper
        AND has_function_privilege(oid,'${fn}${signature}','EXECUTE') ORDER BY rolname`);
      assert.deepEqual(allowed.map(x=>x.rolname),['lgs_education_runtime','postgres']);
      for(const role of ['anon','authenticated','service_role','postgres']){
        await run('SAVEPOINT denied; SET LOCAL ROLE '+role);
        const call=role==='postgres'?rpc+"(NULL,NULL,NULL,'test_homework_create',NULL)":fn+'(NULL,NULL,NULL,NULL)';
        await assert.rejects(run('SELECT '+call),{code:'42501'});
        await run('ROLLBACK TO denied');
      }
    }
    const now=await grants();
    const existing=now.filter(f=>baseline.some(b=>b.oid===f.oid));
    const acl=list=>list.map(({ddl,...row})=>row);
    assert.equal(now.length,baseline.length+2);
    assert.deepEqual(acl(existing),acl(baseline));
    assert.equal(existing.filter((f,i)=>f.ddl!==baseline[i].ddl).length,2);
    await run(sample);
    console.log('146 selection + replay and denied roster OK',migrated);
    if(migrated){
      await run(read('resource-scope'));
      console.log('146 resource-scope OK');
    }
  } finally {
    await run('ROLLBACK');
    assert.deepEqual(await grants(),baseline);
  }
  console.log('146 rollback OK',migrated);
}
