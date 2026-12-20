import {PGlite} from '@electric-sql/pglite';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const run=sql=>db.exec(sql);
const build=(...args)=>execFileSync('python3',['build.py',...args],{encoding:'utf8'});
const dry=build(),apply=build('--apply-script');
assert.equal(dry,readFileSync("rehearsal.sql","utf8"));
assert.equal(apply,readFileSync("release.sql","utf8"));
const tables=dry.match(/LOCK TABLE (.+) IN SHARE/)[1].split(', ');
assert.equal(tables.length,31);
const fixture=readFileSync('../lgs-phase1/tests/fixture.sql','utf8');
const reject=async(sql,re)=>{
 await assert.rejects(run(sql),re);
 await run('rollback');
};
try {
 await run(fixture+`
 CREATE TABLE organizations(id text PRIMARY KEY);
 INSERT INTO organizations VALUES('a'),('b');
 CREATE TABLE users(id text PRIMARY KEY,organization_id text);
 INSERT INTO users VALUES ('stu','a'),('teach','a');
 ALTER TABLE students ADD user_id text DEFAULT 'stu', ADD is_active boolean DEFAULT true;
 ALTER TABLE teachers ADD user_id text DEFAULT 'teach', ADD is_active boolean DEFAULT true;
 CREATE TABLE student_exam_results(id text PRIMARY KEY,student_id text,subject_scores jsonb);
 INSERT INTO student_exam_results VALUES ('e','s','[{"correct":15,"incorrect":3}]');
 `);
 for(const t of tables){
  if(!['organizations','users','student_exam_results'].includes(t.slice(7))&&!fixture.includes('CREATE TABLE '+t.slice(7)+'(')){
   await run(`CREATE TABLE ${t}(id text); INSERT INTO ${t} VALUES ('sample');`);
  }
  await run(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
 }
 await run(readFileSync('preflight.sql','utf8'));
 await reject(dry,/REVIEW_TARGET_AND_SCOPE/);
 await run("set lgs.middle_only='confirmed'");
 await reject(apply,/RELEASE_NOT_APPROVED/);
 await run('update students set class_id=null');
 await reject(dry,/REVIEW_UNASSIGNED_STUDENTS/);
 await run("update students set class_id='c'");
 await run(dry);
 assert.equal((await db.query("select to_regclass('public.auth_sessions') as v")).rows[0].v,null);
 await run("set lgs.release_approved='confirmed'; set lgs.restore_verified='confirmed'");
 for(const [table,mutation] of Object.entries({
   students:"UPDATE students SET is_active=false",
   teachers:"UPDATE teachers SET user_id='wrong'",
   tasks:"DELETE FROM tasks",
   student_exam_results:"UPDATE student_exam_results SET subject_scores='[]'"
 })){
  await reject(apply.replace('DO $after$',mutation+'; DO $after$'),new RegExp('RECORDS_CHANGED '+table));
 }
 const result=await run(apply);
 assert.equal(result.find(r=>r.rows[0]?.verified_table)?.rows.length,31);
 await reject(apply,/REVIEW_TARGET_AND_SCOPE/);
 console.log('PASS 31 tables, dry rollback, approval, unassigned, four simulated failures, commit, replay');
} catch(e){console.error(e.message.slice(0,350),e.where);process.exitCode=1}
finally{await db.close()}
