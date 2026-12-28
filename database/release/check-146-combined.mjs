// Isolated 146 snapshot, after the local owner/permission reconciliation. No remote client.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r','');
function plan(scoped){
  const steps=[
    "20261226193000_weekly_task_pages",
    "20261227094000_lgs_individual_points",
    "20261227100500_yks_individual_points",
    "20261227103317_teacher_catalogue_test_count",
    scoped?"20261228223000_scoped_homework":"20261228114602_homework_dispatch",
    "20261228163900_snapshot_assignment_catalog"
  ];
  const forward=steps.map((s,i)=>read((i<4?'../../supabase/migrations/':'../reconcile/')+s+'.sql'));
  return {steps,forward};
}
const weekly=['public.education_student_weekly_page','public.education_teacher_weekly_page',
  'education_private.student_weekly_page','education_private.teacher_weekly_page'];
const helper=['create','submit','manage','approval'].map(op=>'education_private.homework_146_'+op);
const changes=[[],['teacher_exam_preview','student_portal_snapshot'],['teacher_exam_preview','student_portal_snapshot'],
  ['teacher_resource_preview'],['teacher_assignment_create','student_portal_write','teacher_homework_manage','teacher_homework_approval'],
  ['teacher_assignment_options']].map(names=>names.map(n=>'education_private.'+n));

export async function checkCombined146(db,eff,cols,{scoped=true,previous=false,inventorySums}={}){
  const {steps,forward}=plan(scoped);
  assert.equal(db.dataDir,'memory://');
  const run=sql=>db.exec(sql);
  const rows=async sql=>(await db.query(sql)).rows;
  const [ctx]=await rows("SELECT current_user AS actor,rolsuper FROM pg_roles WHERE rolname='postgres'");
  assert.deepEqual(ctx,{actor:'isolated_bootstrap',rolsuper:false});
  const expectations=Object.entries(eff).flatMap(([who,rights])=>Object.entries(rights).map(([key,expected])=>{
    const [kind,obj,priv]=key.split(':');return {who,kind,obj,priv,expected};
  }));
  assert.equal(expectations.length,2780);
  assert.equal(cols.length,11);
  async function effective(){
    const diffs=(await db.query(`SELECT who,kind,obj,priv FROM jsonb_to_recordset($1::jsonb)
      AS r(who name,kind text,obj text,priv text,expected boolean)
      WHERE expected IS DISTINCT FROM CASE kind
        WHEN 'FUNCTION' THEN has_function_privilege(who,obj,priv)
        WHEN 'SCHEMA' THEN has_schema_privilege(who,obj,priv)
        WHEN 'TABLE' THEN has_table_privilege(who,obj,priv) END`,[JSON.stringify(expectations)])).rows;
    assert.equal(diffs.length,0);
    const [bad]=(await db.query(`SELECT count(*)::int AS n FROM jsonb_to_recordset($1::jsonb)
      AS r(t text,col text,who name,priv text,grantable boolean)
      WHERE NOT has_column_privilege(who,t,col,priv)
      OR grantable IS DISTINCT FROM has_column_privilege(who,t,col,priv||' WITH GRANT OPTION')`,[JSON.stringify(cols)])).rows;
    assert.equal(bad.n,0);
  }
  const tables=await rows(`SELECT format('%I.%I',schemaname,tablename) AS name FROM pg_tables
    WHERE schemaname IN ('public','education_private','storage','supabase_migrations') ORDER BY 1`);
  assert.equal(tables.length,51);
  const data=()=>rows(tables.map(({name})=>`SELECT '${name}' AS name,count(*)::int AS n,
    encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest
    FROM ${name} t`).join(' UNION ALL ')+' ORDER BY 1');
  const routines=()=>rows(`SELECT n.nspname||'.'||p.proname AS name,p.oid::regprocedure::text AS sig,
    pg_get_functiondef(p.oid) ddl,proowner::regrole::text AS owner,proacl::text,proconfig,prosecdef,
    ARRAY(SELECT rolname FROM pg_roles WHERE NOT rolsuper AND has_function_privilege(oid,p.oid,'EXECUTE') ORDER BY rolname) allowed
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('public','education_private') AND prokind='f' ORDER BY 1,2`);
  const scope="('public','education_private','storage','supabase_migrations')";
  const meta=async()=>Promise.all([
    rows(`SELECT oid,relowner,relacl::text,relrowsecurity,relforcerowsecurity FROM pg_class
      WHERE relnamespace IN (SELECT oid FROM pg_namespace WHERE nspname IN ${scope}) ORDER BY oid`),
    rows('SELECT * FROM pg_policies ORDER BY schemaname,tablename,policyname'),
    rows(`SELECT attrelid,attnum,attacl::text FROM pg_attribute WHERE attacl IS NOT NULL ORDER BY 1,2`),
    rows(`SELECT oid,nspowner,nspacl::text FROM pg_namespace WHERE nspname IN ${scope} ORDER BY oid`),
    rows('SELECT * FROM pg_default_acl ORDER BY oid'),
    rows('SELECT oid,rolname,rolsuper,rolinherit,rolbypassrls,rolcreaterole,rolcanlogin FROM pg_roles ORDER BY oid'),
    rows('SELECT * FROM pg_auth_members ORDER BY oid'),
    rows('SELECT oid,convalidated,pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE connamespace IN (SELECT oid FROM pg_namespace WHERE nspname IN '+scope+') ORDER BY oid')
  ]);
  const baseline=await data(),security=await meta(),initial=await routines();
  if(inventorySums===undefined){
    assert.equal(baseline.reduce((n,t)=>n+t.n,0),5677);
  }else{
    // For a later snapshot bind every restored row count and digest to the
    // separately read inventory, not just the previous archive's total.
    assert.equal(Object.keys(inventorySums).length,baseline.length);
    for(const {name,n,digest} of baseline)assert.deepEqual({n,digest},inventorySums[name]);
    console.log('PASS independent snapshot inventory',baseline.length,baseline.reduce((n,t)=>n+t.n,0));
  }
  assert.equal(initial.length,202);
  assert.equal(security[1].length,48);
  const check=async expected=>{
    await effective();
    assert.deepEqual(await data(),baseline);
    const currentMeta=await meta();
    if(scoped && expected.some(f=>f.name==='education_private.hw146_assessment_rpc')){
      const views=await rows("SELECT oid,relname FROM pg_class WHERE relnamespace='education_private'::regnamespace AND starts_with(relname,'hw146_') AND relkind='v'");
      assert.equal(views.length,22);
      currentMeta[0]=currentMeta[0].filter(r=>!views.some(v=>v.oid===r.oid));
    }
    assert.deepEqual(currentMeta,security);
    assert.deepEqual(await routines(),expected);
  };
  const states=[initial],reverse=[];
  const tx=async work=>{
    await run('BEGIN');
    try{await work();await run('COMMIT');}catch(e){await run('ROLLBACK');throw e;}
  };
  const apply=async(i,sql)=>{
    if(scoped||i!==4)await run('SET LOCAL ROLE postgres');
    await run(sql);
    if(scoped||i!==4)await run('RESET ROLE');
  };
  function validate(i,prior,current){
    const existing=current.filter(f=>prior.some(g=>g.sig===f.sig));
    const added=current.filter(f=>!prior.some(g=>g.sig===f.sig));
    const metadata=list=>list.map(({ddl,...rest})=>rest);
    assert.deepEqual(metadata(existing),metadata(prior));
    assert.deepEqual(existing.filter((f,j)=>f.ddl!==prior[j].ddl).map(f=>f.name).sort(),[...changes[i]].sort());
    if(scoped&&i===4){
      assert.equal(added.length,11);
      for(const f of added){
        assert.ok(f.name.startsWith('education_private.hw146_'));
        assert.equal(f.owner,'postgres');
        assert.equal(f.prosecdef,false);
        assert.deepEqual(f.allowed,['postgres']);
      }
      return read('../reconcile/rollback-'+steps[i]+'.sql');
    }
    assert.deepEqual(added.map(f=>f.name).sort(),[...(i===0?weekly:i===4?helper:[])].sort());
    for(const f of added){
      assert.equal(f.owner,i===0?'postgres':'lgs_education_runtime');
      assert.equal(f.prosecdef,f.name.startsWith('education_private.'));
      assert.deepEqual(f.allowed,i===0?['postgres','service_role']:['lgs_education_runtime','postgres']);
    }
    if(i===0)return weekly.map(name=>'DROP FUNCTION '+added.find(f=>f.name===name).sig+' RESTRICT;').join('\n');
    if(i>=4)return read('../reconcile/rollback-'+steps[i]+'.sql');
    // 125 and 126 update the same functions. Restore each immediate predecessor.
    return prior.filter(f=>changes[i].includes(f.name)).map(f=>f.ddl+';').join('\n');
  }
  await check(initial);
  const order=steps.map((_,i)=>i),back=[...order].reverse();
  const batch=async(indices,scripts,interrupt=false)=>tx(async()=>{
    for(const i of indices)await apply(i,scripts[i]);
    if(interrupt)await run('SELECT 1/0');
  });
  await assert.rejects(batch(order,forward,true),{code:'22012'});
  await check(initial);
  console.log('PASS interrupted upgrade');
  for(const i of order){
    await tx(()=>apply(i,forward[i]));
    const current=await routines();
    reverse[i]=validate(i,states[i],current);
    states.push(current);
    await check(current);
    console.log('PASS up',steps[i].slice(0,14),current.length);
  }
  const keepSQL=read('../reconcile/rollback-146-keep-20261228223000.sql');
  const retainFifth=()=>apply(4,keepSQL);
  if(scoped){
    // Compare the standalone package with the exact definitions captured
    // before the upgrade, keeping only the four rewrites and private helpers.
    const retained=states[6].filter(f=>!weekly.includes(f.name)).map(f=>{
      if(![...changes[1],...changes[3],...changes[5]].includes(f.name))return f;
      return initial.find(old=>old.sig===f.sig);
    });
    assert.equal(retained.length,213);
    const fail=async (prepare,code)=>{
      await assert.rejects(tx(async()=>{await run(prepare);await retainFifth();}),{code});
      await check(states[6]);
    };
    await fail('ALTER VIEW education_private.hw146_tasks ALTER COLUMN education_level DROP DEFAULT','P7146');
    await fail('REVOKE EXECUTE ON FUNCTION public.education_student_weekly_page(text,text,public.education_level,date,integer) FROM service_role','P7147');
    // A dependent view blocks the last DROP, after all reader replacements.
    await fail(`CREATE TEMP VIEW keep_dependency AS SELECT education_private.teacher_weekly_page(
      'synthetic','synthetic','MIDDLE_SCHOOL','synthetic',current_date,0) AS result`,'2BP01');
    await assert.rejects(tx(async()=>{await retainFifth();await run('SELECT 1/0');}),{code:'22012'});
    await check(states[6]);
    await tx(retainFifth);
    await check(retained);
    await assert.rejects(tx(retainFifth),{code:'P7147'});
    await check(retained);
    await batch([0,1,2,3,5],forward);
    await check(states[6]);
    console.log('PASS standalone retained rollback, drift, dependency, interruption, repeat and reapply');
  }
  if(previous){
    const {checkPrevious146}=await import('./check-146-previous.mjs');
    await checkPrevious146(db,async keep=>{
      if(keep&&scoped)return retainFifth();
      for(const i of back)if(!keep||i!==4)await apply(i,reverse[i]);
    });
    await check(states[6]);
  }
  // Check the previously unvalidated relationship without persisting a validation flag.
  const foreign=await rows(`SELECT convalidated,format('ALTER TABLE %s VALIDATE CONSTRAINT %I',conrelid::regclass,conname) AS stmt
    FROM pg_constraint WHERE contype='f' AND connamespace IN (SELECT oid FROM pg_namespace WHERE nspname IN ${scope})`);
  assert.equal(foreign.length,111);
  const pending=foreign.filter(f=>!f.convalidated);
  assert.equal(pending.length,1);
  await run('BEGIN');
  try{await run(pending[0].stmt);}finally{await run('ROLLBACK');}
  console.log('PASS 111 foreign keys, temporary validation rolled back');
  if(scoped){
    const [rights]=await rows(`SELECT rolsuper,pg_has_role(oid,'lgs_education_runtime','SET') AS can_switch,
      has_schema_privilege('lgs_education_runtime','education_private','CREATE') AS runtime_create
      FROM pg_roles WHERE rolname='postgres'`);
    assert.deepEqual(rights,{rolsuper:false,can_switch:false,runtime_create:false});
    await assert.rejects(tx(()=>apply(4,forward[4])),/146 unexpected executor, lock or layout/);
    console.log('PASS constrained executor and duplicate refusal');
    // A non-owner cannot invoke the new dispatcher. Even its owner must satisfy
    // the original actor/level guard. An unrelated later edit blocks rollback.
    const call="SELECT education_private.hw146_assessment_rpc('missing','missing','HIGH_SCHOOL','test_homework_manage','{}')";
    for(const role of ['service_role','anon','authenticated','postgres']){
      await assert.rejects(tx(()=>run('SET LOCAL ROLE '+role+'; '+call)),{code:'42501'});
    }
    await assert.rejects(tx(async()=>{
      await apply(5,reverse[5]);
      await run('SET LOCAL ROLE postgres; ALTER VIEW education_private.hw146_tasks ALTER COLUMN education_level DROP DEFAULT; RESET ROLE');
      await apply(4,reverse[4]);
    }),{code:'P7146'});
    await check(states[6]);
    console.log('PASS denied direct access, invalid actor and rollback drift');
  }
  await scenarios(run,scoped);
  await catalog(run);
  await check(states[6]);
  await assert.rejects(batch(back,reverse,true),{code:'22012'});
  await check(states[6]);
  console.log('PASS interrupted reversal');
  for(const i of back){
    await tx(()=>apply(i,reverse[i]));
    await check(states[i]);
    console.log('PASS down',steps[i].slice(0,14),states[i].length);
  }
  await batch(order,forward);
  await check(states[6]);
  await batch(back,reverse);
  await check(initial);
  console.log('PASS second atomic cycle, exact restoration');
}

async function scenarios(run,scoped){
 const test=name=>read('../../tests/sql/teacher-school-access/'+name+'.sql');
 for(const name of ['week-pages','weekly-pages','exam-analytics','assignment-selection','management-scope','partial-class-homework-delete','resource-scope']){
   let sql=test(name);
   if(name==='exam-analytics'){
     sql=sql.replace('pdf_sha256,created_by) VALUES(imp,','pdf_sha256,created_by,content_fingerprint) VALUES(imp,')
       .replace("repeat('a',64),a);","repeat('a',64),a,repeat('2',64));");
     const anchor="  IF public.education_school_exam_analytics(o,t,h,p)#>>'{rows,0,result,points,SAY}'";
     assert.ok(sql.includes(anchor));
     sql=sql.replace(anchor,`  IF NOT EXISTS (
        SELECT FROM jsonb_array_elements(public.education_teacher_exam_preview(o,t,h,p1)->'results') result
        WHERE result#>>'{yksPoints,SAY}'='415.12345'
      ) OR NOT EXISTS (
        SELECT FROM jsonb_array_elements(public.education_student_progress_snapshot(o,u1,h)#>'{exams,results}') result
        WHERE result#>>'{yksPoints,SAY}'='415.12345'
      ) THEN RAISE EXCEPTION 'Individual AYT score missing'; END IF;
`+anchor);
   }
   const separate=['assignment-selection','management-scope','partial-class-homework-delete','resource-scope'].includes(name);
   const both="'MIDDLE_SCHOOL','HIGH_SCHOOL'";
   if(separate)assert.equal(sql.split(both).length,2);
   for(const level of separate?["'MIDDLE_SCHOOL'","'HIGH_SCHOOL'"]:['']){
     let sample=separate?sql.replace(both,level):sql;
     if(scoped&&name==='management-scope'){
       const at="   -- Direct approval, stale retry";
       assert.ok(sample.includes(at));
       sample=sample.replace(at,`
   SET LOCAL ROLE postgres;
   PERFORM education_private.set_catalog_scope(o,a,l);
   PERFORM set_config('lgs.assessment_scope','on',true);
   IF NOT EXISTS(SELECT FROM education_private.hw146_tasks WHERE id=test_id) THEN
     RAISE EXCEPTION 'Scoped task missing';
   END IF;
   BEGIN
     UPDATE education_private.hw146_homework_write_requests
       SET education_level=CASE WHEN l='MIDDLE_SCHOOL' THEN 'HIGH_SCHOOL'::public.education_level
                    ELSE 'MIDDLE_SCHOOL'::public.education_level END
       WHERE organization_id=o;
     RAISE EXCEPTION 'Wrong level update not blocked';
   EXCEPTION WHEN SQLSTATE '44000' THEN NULL;
   END;
   PERFORM set_config('lgs.catalog_scope',jsonb_build_object('lgs_organization_id',o,
     'lgs_education_level',CASE WHEN l='MIDDLE_SCHOOL' THEN 'HIGH_SCHOOL' ELSE 'MIDDLE_SCHOOL' END)::text,true);
   IF EXISTS(SELECT FROM education_private.hw146_tasks WHERE id=test_id) THEN
     RAISE EXCEPTION 'Wrong level visible';
   END IF;
   PERFORM set_config('lgs.catalog_scope',jsonb_build_object('lgs_organization_id',o||'-other',
     'lgs_education_level',l)::text,true);
   IF EXISTS(SELECT FROM education_private.hw146_tasks WHERE id=test_id) THEN
     RAISE EXCEPTION 'Wrong organization visible';
   END IF;
   UPDATE education_private.hw146_tasks SET title='Out of scope' WHERE id=test_id;
   IF FOUND THEN RAISE EXCEPTION 'Wrong organization writable'; END IF;
   PERFORM set_config('lgs.catalog_scope','',true);
   PERFORM set_config('lgs.assessment_scope','',true);
   RESET ROLE;
`+at);
     }
     if(separate&&name!=='partial-class-homework-delete'){
       const op=/((?:j:=|PERFORM )public\.education_(?:teacher_homework_approval|teacher_homework_manage|teacher_assignment_create|student_portal_write)\([^;]+;)/g;
       sample=sample.replace(op,'SET LOCAL ROLE service_role; $1 RESET ROLE;');
       assert.ok(sample.includes('SET LOCAL ROLE service_role;'));
     }
     if(/^BEGIN;/m.test(sample)){
       assert.match(sample,/ROLLBACK;\s*$/);
       await run(sample);
     }else{
       await run('BEGIN');
       try{await run(sample);}finally{await run('ROLLBACK');}
     }
     console.log('PASS',name,level);
   }
 }
}

async function catalog(run){
  const prefix=read('../../tests/sql/teacher-school-access/assignment-selection.sql').split("   ids:=jsonb_build_array")[0];
  assert.ok(prefix.includes('Invalid initial catalog'));
  const sample=prefix.replace('revision,state,evidence_ref)','revision,state,evidence_ref,start_page,end_page)')
    .replace("'synthetic fixture');","'synthetic fixture',4,6);")+`
   INSERT INTO public.tasks(id,organization_id,education_level,student_id,teacher_id,subject_id,resource_id,
     title,task_type,task_date,due_date,status,verification_status,is_completed,start_page,end_page,is_deleted)
   SELECT o||'-history-'||k||n,o,l,o||'-p'||n||k,t,s,b,'Pages','PAGE_TARGET',current_date,current_date+1,
     'PLANNED','PENDING',false,1,2,n=2 FROM generate_series(1,2) n;
   SET LOCAL ROLE service_role;
   j:=public.education_teacher_assignment_options(o,a,l,jsonb_build_object('target',target,'resourceId',b));
   RESET ROLE;
   IF j#>'{books,0,assignedStudentIds}' IS DISTINCT FROM jsonb_build_array(o||'-p1'||k)
      OR j#>>'{tests,0,startPage}' IS DISTINCT FROM '4' OR j#>>'{tests,0,endPage}' IS DISTINCT FROM '6'
      OR jsonb_array_length(j->'books') IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'history/pages'; END IF;
  END LOOP;
  RAISE EXCEPTION USING ERRCODE='ZX146';
 EXCEPTION WHEN SQLSTATE 'ZX146' THEN NULL;
 END;
END;
$test$;`;
  await run(sample);
  console.log('PASS catalog both levels');
}
