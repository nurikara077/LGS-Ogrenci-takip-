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
    const role=sql=>sql.replace(/((?:j:=|PERFORM )public\.education_teacher_homework_(?:approval|manage)\([^;]+;)/g,'SET LOCAL ROLE service_role; $1 RESET ROLE;');
    const cases=async(level,original)=>{
      const single=n=>{
        const sql=read(n), both="'MIDDLE_SCHOOL','HIGH_SCHOOL'";
        assert.equal(sql.split(both).length,2);
        return sql.replace(both,"'"+level+"'");
      };
      const manage=single('management-scope');
      // Skip only the test edit so the submitted-test approval can fail independently.
      const noEdit=manage.replace(/   j:=public.education_teacher_homework_manage\(o,a,l,manage\);\n   IF j->>'affectedCount'<>'2' OR \(SELECT count\(\*\) FROM public.task_tests.*?\n/,'');
      assert.notEqual(noEdit,manage);
      const discard=single('assignment-selection');
      const partial=single('partial-class-homework-delete');
      const undo="PERFORM public.education_teacher_homework_approval(o,a,l,test_id,'VERIFIED',false);";
      const checked=manage.replace(undo,undo+`
        IF NOT EXISTS (SELECT FROM public.tasks WHERE id=test_id AND verification_status='PENDING' AND is_completed AND education_level=l) THEN RAISE EXCEPTION 'Undo status'; END IF;
        IF NOT EXISTS (SELECT FROM public.student_test_progress WHERE task_test_id=test_item) THEN RAISE EXCEPTION 'Missing progress'; END IF;`);
      assert.notEqual(checked,manage);
      if(original){
        const stop=noEdit.indexOf('SELECT id INTO STRICT test_item');
        assert.ok(stop>noEdit.indexOf('Direct reversal changed student progress') && stop>0);
        await run(role(noEdit.slice(0,stop)+'END LOOP; END; END; $test$;'));
        console.log(level,'original page and direct approval/undo OK');
        for(const [label,sql] of [['edit',manage],['approve',noEdit],['delete',discard]]){
          await run('SAVEPOINT compare');
          await assert.rejects(run(role(sql)),e=>e.code==='42501' && e.message.includes('assessment_rpc') && e.where?.includes(label==='approve'?'teacher_homework_approval':'teacher_homework_manage'));
          await run('ROLLBACK TO compare');
        }
        await run(partial);
        console.log(level,'original 42501 edit,approve,delete; partial OK');
      }else{
        const marker='SET LOCAL ROLE service_role; '+undo;
        // Use the scoped approval to create valid evidence, restore original DDL for undo only.
        const undoTest=role(checked).replace(marker,()=> 'EXECUTE $original$'+oldApproval+'$original$; '+marker);
        assert.ok(undoTest.includes('$original$'));
        await run('SAVEPOINT compare');
        await assert.rejects(run(undoTest),e=>e.code==='42501' && e.message.includes('assessment_rpc') && e.where?.includes('teacher_homework_approval'));
        await run('ROLLBACK TO compare');
        console.log(level,'original undo 42501');
        await run(role(checked));await run(role(discard));await run(partial);
        console.log(level,'narrow management, undo, delete, partial OK');
      }
    };
    let oldApproval;
    const levels=['MIDDLE_SCHOOL','HIGH_SCHOOL'];
    // First pair enables assignment fixtures. Probe both original management paths before the second pair.
    for(const [name,action] of [['teacher_assignment_create','create'],['student_portal_write','submit'],['teacher_homework_manage','manage'],['teacher_homework_approval','approval']]){
      if(action==='manage')for(const l of levels)await cases(l,true);
      const callerSig=action==='approval'?'(text,text,public.education_level,text,text,boolean)':signature;
      const caller='education_private.'+name;
      const fn='education_private.proof146_'+action;
      const [src]=await rows(`SELECT pg_get_functiondef(oid) AS ddl,proowner::regrole::text AS owner,prosecdef
        FROM pg_proc WHERE oid='${caller}${callerSig}'::regprocedure`);
      assert.ok(src.prosecdef && src.owner==='postgres');
      if(action==='approval')oldApproval=src.ddl;
      const args=action==='approval'?'(p_org,p_actor,p_level,':'(o,a,l,';
      const key=rpc+args+"'test_homework_"+action+"',";
      assert.equal(src.ddl.split(key).length,2);
      await run(`CREATE FUNCTION ${fn}${signature} RETURNS jsonb
        LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp
        AS $body$ SELECT ${rpc}($1,$2,$3,'test_homework_${action}',$4) $body$;
        ALTER FUNCTION ${fn}${signature} OWNER TO lgs_education_runtime;
        REVOKE ALL ON FUNCTION ${fn}${signature} FROM PUBLIC, anon, authenticated, service_role;
        GRANT EXECUTE ON FUNCTION ${fn}${signature} TO postgres;`);
      await run(src.ddl.replace(key,fn+args));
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
    assert.equal(now.length,baseline.length+4);
    assert.deepEqual(acl(existing),acl(baseline));
    assert.equal(existing.filter((f,i)=>f.ddl!==baseline[i].ddl).length,4);
    for(const l of levels)await cases(l,false);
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
