import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();
const read=f=>readFileSync(f,'utf8');
const sql=readdirSync('.').filter(f=>/^0\d_.*\.sql$/.test(f)).sort().map(read).join('\n');
const run=s=>db.exec(s);
const yes=async s=>assert.equal((await db.query('select '+s+' as ok')).rows[0].ok,true,s);
const reject=async(s,code)=>{
 await run('savepoint probe');
 await assert.rejects(run(s),{code});
 await run('rollback to probe; release probe');
};
const begin="begin; set local lgs.middle_only='confirmed';";
try {
 await run(read('tests/fixture.sql'));
 const snapshot=async()=>Promise.all(['students','subjects','tasks','weekly_plans','study_records'].map(async t=>
 (await db.query('select * from '+t)).rows));
 const before=await snapshot();
 for(const prefix of ['begin;',begin+'update classes set grade_level=9;',begin+'update weekly_plans set teacher_id=null;']){
   await run(prefix);
   await assert.rejects(run(sql),{code:'P0001'});
   await run('rollback');
 }
 await run(begin+sql);
 await run('rollback');
 assert.deepEqual(await snapshot(),before);
 await yes("to_regclass('public.auth_sessions') is null");
 await run(begin+sql+'commit');
 const after=await snapshot();
 before.forEach(([row],i)=>{
   assert.equal(after[i].length,1);
   for(const k in row) assert.deepEqual(after[i][0][k],row[k]);
 });
 await run('begin');
 await reject(sql,'42P07');
 await run("insert into weekly_plans(student_id,created_by_teacher_id,start_date,end_date,title) values('s','t','2027-01-04','2027-01-10','Plan')");
 await yes("(select organization_id='a' and teacher_id='t' and week_start_date=start_date from weekly_plans where title='Plan')");
 await run("update weekly_plans set week_end_date='2026-12-28' where id='p'");
 await yes("(select end_date='2026-12-28' and updated_at>'2026-12-02' from weekly_plans where id='p')");
 await run("update weekly_plans set end_date='2026-12-27' where id='p'");
 await yes("(select week_end_date='2026-12-27' from weekly_plans where id='p')");
 await reject("update weekly_plans set teacher_id='x'",'P0001');
 await reject("update weekly_plans set end_date='2027-02-01',week_end_date='2027-02-02'",'P0001');
 await yes("(select count(*)=1 from students s join subjects b using(organization_id) where s.education_level='MIDDLE_SCHOOL' and b.education_level='MIDDLE_SCHOOL')");
 await reject("update students set education_level='HIGH_SCHOOL'",'23514');
 await run("set local role service_role; insert into auth_sessions values(gen_random_uuid(),'u',now()+interval '1 hour'); update auth_sessions set revoked_at=now()");
 await yes('(select revoked_at is not null from auth_sessions)');
 await run('reset role');
 for(const role of ['anon','authenticated']) await yes("not has_table_privilege('"+role+"','auth_sessions','SELECT,INSERT,UPDATE,DELETE')");
 await reject("insert into study_records values('z','a','s','h',86,90,false)",'23505');
 await run("insert into study_records values('z','a','s','h',87,100,false)");
 await reject("update study_records set start_page=85 where id='z'",'23505');
 await run("update study_records set is_deleted=true where id='r'; insert into study_records values('y','a','s','h',84,86,false)");
 await run('rollback');
 console.log('PASS scope, rollback, preservation, replay guard, plans, exam scope, sessions, pages');
} catch(e){ console.error(e.code,e.message,e.where); process.exitCode=1; }
finally {await db.close()}
