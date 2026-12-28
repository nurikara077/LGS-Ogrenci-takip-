// Disposable restored 146 snapshot only. No connections or external output of records.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = file => readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r','');
const filename='20261228163900_snapshot_assignment_catalog.sql';
const up=read('../reconcile/'+filename);
const down=read('../reconcile/rollback-'+filename);
const staging=read('../../supabase/migrations/20261228153300_teacher_assignment_catalog.sql');
const stagingDown=read('../reconcile/rollback-20261228153300_teacher_assignment_catalog.sql');
const signature='education_private.teacher_assignment_options(text,text,public.education_level,jsonb)';

export async function checkCatalog146(db) {
  assert.equal(db.dataDir,'memory://');
  const run = sql=>db.exec(sql);
  const rows = async sql=>(await db.query(sql)).rows;
  const [context]=await rows("SELECT current_user AS actor,rolsuper FROM pg_roles WHERE rolname='postgres'");
  assert.deepEqual(context,{actor:'isolated_bootstrap',rolsuper:false});
  const functions=()=>rows(`SELECT oid,oid='${signature}'::regprocedure AS target,
    proowner,proacl::text,proconfig,prosecdef,pg_get_functiondef(oid) ddl
    FROM pg_proc WHERE pronamespace IN ('public'::regnamespace,'education_private'::regnamespace)
    AND prokind='f' ORDER BY oid`);
  const tables=await rows(`SELECT format('%I.%I',schemaname,tablename) AS name FROM pg_tables
    WHERE schemaname IN ('public','education_private','storage','supabase_migrations') ORDER BY 1`);
  assert.equal(tables.length,51);
  const data=()=>rows(tables.map(({name})=>`SELECT '${name}' AS name,count(*)::int AS n,
    encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text COLLATE "C"),'[]'::jsonb)::text,'UTF8')),'hex') AS digest
    FROM ${name} t`).join(' UNION ALL ')+' ORDER BY 1');
  const permissions=()=>rows(`SELECT oid,relowner,relacl::text,relrowsecurity FROM pg_class
    WHERE relnamespace IN ('public'::regnamespace,'education_private'::regnamespace,'storage'::regnamespace,'supabase_migrations'::regnamespace)
    ORDER BY oid`);
  const policies=()=>rows('SELECT * FROM pg_policies ORDER BY schemaname,tablename,policyname');
  const before=await functions(), snapshot=await data(), rights=await permissions(), rules=await policies();
  assert.equal(snapshot.reduce((n,t)=>n+t.n,0),5677);
  const same=async expected=>{
    assert.deepEqual(await functions(),expected);
    assert.deepEqual(await data(),snapshot);
    assert.deepEqual(await permissions(),rights);
    assert.deepEqual(await policies(),rules);
  };
  const migrate=async sql=>{
    await run('SET ROLE postgres');
    try {await run(sql);} finally {await run('RESET ROLE');}
  };
  const reject=async sql=>assert.rejects(migrate(sql),e=>e.code==='P0001'&&e.message==='Unexpected teacher_assignment_options version');
  // Reuse the two-level fixture only through the first catalog read, before any assignment write.
  const parts=read('../../tests/sql/teacher-school-access/assignment-selection.sql').split('   ids:=jsonb_build_array');
  assert.equal(parts.length,2);
  const fixture=parts[0].replace('revision,state,evidence_ref)','revision,state,evidence_ref,start_page,end_page)')
    .replace("'synthetic fixture');","'synthetic fixture',4,6);") + `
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
  // A failed postcondition must undo the CREATE OR REPLACE in the same statement.
  const interrupted=up.replace('snapshot lineage','bad lineage');
  assert.notEqual(interrupted,up);
  await assert.rejects(migrate(interrupted),e=>e.code==='P0001'&&e.message==='Catalog verification failed');
  await same(before);
  await reject(staging);
  await same(before);
  for(let cycle=1;cycle<=2;cycle++){
    const input=sql=>cycle===1?sql:sql.replaceAll('\n','\r\n');
    await migrate(input(up));
    const after=await functions();
    assert.deepEqual(after.filter((f,i)=>f.ddl!==before[i].ddl).map(f=>f.target),[true]);
    assert.deepEqual(after.map((f,i)=>({...f,ddl:before[i].ddl})),before);
    const body=after.find(f=>f.target).ddl.split('$function$')[1];
    assert.equal(body.replace('-- 146: snapshot lineage, restore the original test projection on rollback.\n',''),staging.split('$function$')[1]);
    await same(after);
    await migrate(up);
    await reject(stagingDown);
    await run(fixture);
    await same(after);
    await migrate(input(down));
    await same(before);
    await migrate(down);
    await same(before);
    console.log('PASS catalog cycle',cycle,'both levels, rows, functions, privileges, policies, exact rollback');
  }
}
