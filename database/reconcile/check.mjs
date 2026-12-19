import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const db = new PGlite({extensions:{pgcrypto}});
const read = path => readFileSync(path,'utf8');
const exec = sql => db.exec(sql);
const value = async sql => (await db.query(sql)).rows[0].v;
async function reject(sql, code) {
  await exec('SAVEPOINT check_failure');
  await assert.rejects(exec(sql), {code});
  await exec('ROLLBACK TO check_failure; RELEASE check_failure');
}
try {
  await exec(read('fixture.sql'));
  const baseline = read('../../docs/schema-recovery/staging/tables.sql');
  for (const name of ['students','teachers','tasks','user_education_level_access','resource_tests',
    'resource_units','task_tests','student_test_progress','study_records']) {
    await exec(baseline.split('\n').find(line=>line.startsWith('CREATE TABLE public.'+name+' (')));
  }
  await exec(read('../../supabase/migrations/202612010001_auth_sessions.sql'));
  const plan = execFileSync('python3',['build.py'],{encoding:'utf8'});
  assert.match(plan,/ROLLBACK;\s*$/);
  await assert.rejects(exec(plan),/MISSING_RPC/);
  await exec('ROLLBACK');
  // Stand-ins exercise the signature and permission gate only.
  const signatures = [...read('preflight.sql').matchAll(/'(public[.][a-z_]+[(][^']+[)])'/g)];
  assert.equal(signatures.length,10);
  for (const [,sig] of signatures) {
    await exec(`CREATE FUNCTION ${sig} RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      REVOKE ALL ON FUNCTION ${sig} FROM PUBLIC;
      GRANT EXECUTE ON FUNCTION ${sig} TO service_role;`);
  }
  const first = signatures[0][1];
  await exec(`GRANT EXECUTE ON FUNCTION ${first} TO anon`);
  await assert.rejects(exec(plan),/CHECK_RPC_ACCESS/);
  await exec(`ROLLBACK; REVOKE EXECUTE ON FUNCTION ${first} FROM anon`);
  await exec(plan);
  assert.equal(await value("SELECT to_regprocedure('public.exam_result_content_fingerprint(jsonb)') IS NULL v"),true);
  await exec(plan.replace(/ROLLBACK;\s*$/,''));
  await exec(`INSERT INTO students(id,organization_id,user_id) VALUES('s','o','a'),('other','o','b');
    INSERT INTO teachers(id,organization_id,user_id) VALUES('t','o','c');`);
  const mapping = "SELECT pg_temp.import_plan('w','o','s','t','2026-01-01','2026-01-07','ACTIVE',now(),now(),'MIDDLE_SCHOOL')";
  await reject(mapping.replace("'t'",'NULL'),'P0001');
  await reject(mapping.replace("'o'","'wrong'"),'P0001');
  await reject(mapping.replace('01-07','01-01').replace('01-01','01-02'),'23514');
  await exec(mapping);
  const task = `INSERT INTO tasks(id,organization_id,student_id,teacher_id,subject_id,weekly_plan_id,task_date,task_type)
    VALUES ('a','o','s','t','x','w','2026-01-03','PAGE')`;
  await reject(task.replace("'s'","'other'"),'23503');
  await exec(task);
  await reject("UPDATE tasks SET education_level='HIGH_SCHOOL'",'23503');
  assert.equal(await value("SELECT assigned_date=current_date AND control_date IS NULL v FROM tasks"),true);
  assert.deepEqual(await value("SELECT public.limit_8a_homework_details('other',ARRAY['a']) v"),[]);
  await exec("SET LOCAL ROLE authenticated");
  await reject("SELECT * FROM auth_sessions",'42501');
  await reject("SELECT public.limit_8a_homework_details('o',ARRAY['a'])",'42501');
  await exec("RESET ROLE; SET LOCAL ROLE service_role; INSERT INTO auth_sessions(session_id,user_id,expires_at) VALUES(gen_random_uuid(),'a',now()+interval '1 hour'); UPDATE auth_sessions SET revoked_at=now(); RESET ROLE");
  const exam = (n, level) => {
    const id = '00000000-0000-0000-0000-00000000000'+n;
    return `SET CONSTRAINTS ALL DEFERRED;
      INSERT INTO exam_result_imports(id,organization_id,education_level) VALUES('${id}','o','${level}');
      INSERT INTO exam_result_import_rows VALUES('${id}','o','${level}','Sample','01','[{"subject_id":"math","correct":4}]',1);
      SET CONSTRAINTS ALL IMMEDIATE;`;
  };
  await exec(exam(1,'MIDDLE_SCHOOL'));
  await reject(exam(2,'MIDDLE_SCHOOL'),'23505');
  await exec(exam(3,'HIGH_SCHOOL'));
  assert.equal(await value('SELECT count(content_fingerprint)::int v FROM exam_result_imports'),2);
  await exec('ROLLBACK');
  console.log('PASS: rollback, weekly plans, tasks, scope, sessions, permissions, import uniqueness');
} catch (e) {
  console.error(e.message,e.code,e.where,e.detail,e.hint,e.stack?.slice(0,300));
  process.exitCode=1;
} finally { await db.close(); }
