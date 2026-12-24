import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const db=new PGlite('memory://');
const read=p=>readFileSync(p,'utf8');
const run=s=>db.exec(s);
async function checkHomeworkAccess(direct){
 const audit=read('../reconcile/permissions-050.sql');
 const {rows}=await db.query(audit);
 const calls=rows.filter(r=>r.check_name==='homework_service');
 assert.equal(calls.length,6);
 assert.ok(calls.every(r=>r.detail==='ok'));
 assert.ok(!rows.some(r=>r.check_name==='client_execute' && r.subject.includes('teacher_homework_')));
 await run(`BEGIN;
   UPDATE users SET display_name='Synthetic' WHERE id IN ('t','s');
   INSERT INTO subjects(id,organization_id,name,code,education_level,is_active) VALUES('sub','org','Math','M','MIDDLE_SCHOOL',true);
   INSERT INTO classes(id,organization_id,name,grade_level,academic_year,education_level,is_active) VALUES('c','org','A',8,'2026','MIDDLE_SCHOOL',true);
   UPDATE students SET class_id='c' WHERE id='p';
   INSERT INTO teachers(id,organization_id,user_id,branch_subject_id,education_level) VALUES('tp','org','t','sub','MIDDLE_SCHOOL');
   INSERT INTO teacher_class_relations(id,organization_id,education_level,teacher_id,class_id,subject_id,is_active)
     VALUES('rel','org','MIDDLE_SCHOOL','tp','c','sub',true);
   SET LOCAL ROLE service_role;`);
 const request='00000000-0000-0000-0000-000000000053';
 const id='task-portal-'+request;
 const rpc=async sql=>(await db.query('SELECT public.education_teacher_homework_'+sql+' AS result')).rows[0].result;
 const args="'org','t','MIDDLE_SCHOOL'";
 const created=await rpc(`create(${args},jsonb_build_object('requestId','${request}','studentId','p',
   'teacherId','tp','subjectId','sub','taskType','QUESTION_TARGET','title','Synthetic','taskDate',current_date,
   'dueDate',current_date,'targetQuestions',12,'targetMinutes',NULL))`);
 assert.equal(created.id,id);
 assert.equal((await rpc(`preview(${args})`)).taskCount,1);
 if(direct){
   // Exercise the scope-dependent TEST_TARGET path without changing the task.
   await run(`RESET ROLE; SAVEPOINT target_074;
     INSERT INTO public.task_tests(organization_id,education_level,task_id,student_id,resource_id,
       resource_test_id,snapshot,question_count,sort_order,origin)
     VALUES('org','MIDDLE_SCHOOL','${id}','p','book',gen_random_uuid(),'{}',10,1,'ASSIGNED')`);
   const eligible=async actor=>(await db.query(`SELECT education_private.portal_homework_can_approve(
     'org',$1,'MIDDLE_SCHOOL',jsonb_populate_record(t,'{"task_type":"TEST_TARGET"}')) AS ok
     FROM public.tasks t WHERE id=$2`,[actor,id])).rows[0].ok;
   assert.equal(await eligible('t'),true);
   assert.equal(await eligible('s'),false);
   await run('ROLLBACK TO target_074; SET LOCAL ROLE service_role; SAVEPOINT actor_074');
   await assert.rejects(rpc(`approval('org','s','MIDDLE_SCHOOL','${id}','PENDING',true)`),{code:'42501'});
   await run('ROLLBACK TO actor_074');
   assert.equal((await rpc(`approval(${args},'${id}','PENDING',true)`)).verificationStatus,'VERIFIED');
   assert.equal((await rpc(`approval(${args},'${id}','VERIFIED',false)`)).verificationStatus,'PENDING');
   const prior=`create(${args},jsonb_build_object('requestId','00000000-0000-4000-8000-000000000074',
     'studentId','p','teacherId','tp','subjectId','sub','taskType','FREE_TASK','title','Prior',
     'taskDate',current_date,'dueDate',current_date,'priorWork',true))`;
   assert.equal((await rpc(prior)).replayed,false);
   assert.equal((await rpc(prior)).replayed,true);
 }else if(direct===false){
   await run('SAVEPOINT before_074');
   await assert.rejects(rpc(`approval(${args},'${id}','PENDING',true)`),{code:'PT409'});
   await run('ROLLBACK TO before_074');
 }
 await run(`RESET ROLE; UPDATE tasks SET is_completed=true,status='COMPLETED',student_completed_at=now()
   WHERE id='${id}'; SET LOCAL ROLE service_role; SAVEPOINT actor_check`);
 await assert.rejects(rpc(`approval('org','s','MIDDLE_SCHOOL','${id}','PENDING',true)`),{code:'42501'});
 await run('ROLLBACK TO actor_check');
 assert.equal((await rpc(`approval(${args},'${id}','PENDING',true)`)).verificationStatus,'VERIFIED');
 await run('ROLLBACK');
 console.log('PASS homework permissions, creation, preview, student denial and approval');
}
async function checkPortal(){
 const fixture=read('../lgs-phase1/tests/fixture.sql');
 const tables=read('../../docs/schema-recovery/production/tables.sql').split('\n').filter(l=>l.startsWith('CREATE TABLE')).join('\n');
 await run(`CREATE SCHEMA extensions;
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 ${tables}
 ${read('portal-fixture.sql')}
 ALTER TABLE public.students ADD CONSTRAINT students_user_id_key UNIQUE(user_id);
 ALTER TABLE public.teachers ADD CONSTRAINT teachers_user_id_key UNIQUE(user_id);
 ALTER TABLE public.users ADD PRIMARY KEY(id);
 ALTER TABLE public.organizations ADD PRIMARY KEY(id);
 ALTER TABLE public.teachers ADD PRIMARY KEY(id);
 ALTER TABLE public.students ADD PRIMARY KEY(id);
 ALTER TABLE public.tasks ADD PRIMARY KEY(id);
 ${fixture.slice(fixture.indexOf('CREATE FUNCTION stamp'),fixture.indexOf('CREATE TABLE tasks'))}
 SET lgs.middle_only='confirmed'; SET lgs.restore_verified='confirmed'; SET lgs.release_approved='confirmed'; SET lgs.portal_approved='confirmed';`);
 const initial=read('release.sql');
 for(const t of initial.match(/LOCK TABLE (.+) IN SHARE/)[1].split(', '))await run('alter table '+t+' enable row level security');

 const portal=execFileSync('python3',['-B','build.py','--with-portal','--apply-script'],{encoding:'utf8'});
 await run(`INSERT INTO public.organizations(id,name) VALUES('org','Demo');
 INSERT INTO public.users(id,organization_id,role,is_active) VALUES('admin','org','ADMIN',true),('s','org','STUDENT',true),('t','org','TEACHER',true);
 SET lgs.unassigned_reviewed='confirmed'; SET lgs.portal_org='org';SET lgs.portal_admin='admin';
 INSERT INTO students(id,organization_id,user_id) VALUES('p','org','s');`);
 const writes=portal.match(/INSERT INTO public\.audit_logs[^;]+;/gi)??[];
 assert.equal(writes.length,18);
 assert.equal(writes.filter(sql=>sql.includes('education_private.portal_audit_actor(o,a)')).length,14);
 assert.ok(writes.every(sql=>sql.includes('portal_audit_actor(o,a)')||
   (sql.includes("'actorName'")&&sql.includes("'actorRole'"))));
 await run(portal.replace(/COMMIT;\s*$/, 'ROLLBACK;'));
 assert.equal((await db.query("select to_regclass('public.auth_sessions') v")).rows[0].v,null);
 await run(portal);
 const privateTables=await db.query(`
   SELECT count(*)::int AS secured FROM pg_class c
   WHERE relnamespace='education_private'::regnamespace AND relkind='r'
     AND relname IN ('catalogue_attempts','reported_exam_points','resource_editions')
     AND relrowsecurity AND NOT relforcerowsecurity
     AND NOT EXISTS (SELECT FROM pg_policy WHERE polrelid=c.oid)`);
 assert.equal(privateTables.rows[0].secured,3,'089 private portal RLS');
 if(process.argv.includes('--check-098')){
   const {check098}=await import('./check-098.mjs');
   return check098(db);
 }
 if(process.argv.includes('--check-074')){
   const {check074}=await import('./check-074.mjs');
   return check074(db,checkHomeworkAccess);
 }
 await checkHomeworkAccess();
 const value=async q=>(await db.query('select '+q+' as v')).rows[0].v;
 assert.equal(await value("(select count(*) from pg_proc where pronamespace='public'::regnamespace and proname like 'education_%' and (has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute')))"),0);
 await run("update users set display_name='Demo Admin' where id='admin'");
 await assert.rejects(value("education_private.portal_audit_actor('other','admin')"),{code:'42501'});
 await assert.rejects(value("education_private.portal_audit_actor('org','s')"),{code:'42501'});
 await run("set role service_role");
 await assert.rejects(value("education_private.portal_audit_actor('org','admin')"),{code:'42501'});
 assert.deepEqual((await value("public.education_admin_school_access('org','admin')")).allowedLevels,['MIDDLE_SCHOOL','HIGH_SCHOOL']);
 assert.deepEqual((await value("public.education_teacher_school_access('org','t')")).allowedLevels,[]);
 await assert.rejects(value("public.education_student_portal_snapshot('org','s','HIGH_SCHOOL')"),{code:'42501'});
 await assert.rejects(value("public.education_admin_school_access('other','admin')"),{code:'42501'});
 await run("reset role; insert into students(id,organization_id,user_id,education_level) values('ph','org','s','HIGH_SCHOOL'); insert into user_education_level_access(organization_id,user_id,education_level) values('org','s','HIGH_SCHOOL'); set role service_role");
 assert.equal((await value("public.education_student_portal_snapshot('org','s','HIGH_SCHOOL')")).studentId,'ph');
 assert.equal((await value("public.education_student_portal_snapshot('org','s','MIDDLE_SCHOOL')")).studentId,'p');
 await assert.rejects(value("education_private.assessment_rpc('org','s','HIGH_SCHOOL','test_homework_create','{}')"),{code:'42501'});
 // In this rolled-back fixture, report the effective context of the nested
 // call instead of writing homework. Check both normal and exceptional exits.
 await run(`BEGIN; RESET ROLE;
   CREATE OR REPLACE FUNCTION education_private.test_homework_manage(org text, actor text, input jsonb)
   RETURNS jsonb LANGUAGE sql SET search_path='' AS $$
     SELECT jsonb_build_array(current_user,education_private.request_claim('lgs_user_id'),
       education_private.assessment_write_level(),current_setting('row_security'))
   $$;
   SET LOCAL lgs.catalog_scope='{"lgs_user_id":"outer"}';
   SET LOCAL lgs.assessment_scope='off';
   SET LOCAL ROLE lgs_education_runtime;`);
 assert.deepEqual(await value("education_private.assessment_rpc('org','s','HIGH_SCHOOL','test_homework_manage','{}')"),
   ['lgs_education_runtime','s','HIGH_SCHOOL','on']);
 const outer="jsonb_build_array(education_private.request_claim('lgs_user_id'),current_setting('lgs.assessment_scope'))";
 assert.deepEqual(await value(outer),['outer','off']);
 await run('SAVEPOINT denied');
 await assert.rejects(value("education_private.assessment_rpc('org','s','HIGH_SCHOOL','unknown','{}')"),{code:'42501'});
 await run('ROLLBACK TO denied');
 assert.deepEqual(await value(outer),['outer','off']);
 await run('ROLLBACK');
 await run("reset role; update users set display_name='Demo' where id='s'; set role service_role");
 const payload={requestId:'aaaaaaaa-0000-4000-8000-000000000001',examDate:'2026-12-01',title:'Demo',examType:'YDT',
   rows:[{studentId:'ph',expectedName:'Demo',expectedNumber:null,scores:[{section:'LANGUAGE',correct:60,incorrect:12}]}]};
 const create="public.education_admin_yks_create('org','admin','"+JSON.stringify(payload)+"')";
 await run("reset role; update users set display_name=' ' where id='admin'; set role service_role");
 await assert.rejects(value(create),{code:'42501'});
 await run("reset role");
 assert.equal(await value("(select count(*) from education_private.yks_exam_results)"),0);
 await run("update users set display_name='Demo Admin' where id='admin'; set role service_role");
 assert.equal((await value(create)).createdCount,1);
 assert.equal((await value(create)).replayed,true);
 assert.equal((await value("public.education_student_portal_snapshot('org','s','HIGH_SCHOOL')")).exams.resultCount,1);
 assert.equal((await value("public.education_student_portal_snapshot('org','s','MIDDLE_SCHOOL')")).exams.resultCount,0);
 await run("begin; reset role; set role lgs_education_runtime; set lgs.assessment_scope='on'; select education_private.set_catalog_scope('org','s','HIGH_SCHOOL')");
 assert.equal(await value("(select id from public.students for share)"),"ph");
 await run("rollback");
 await run('reset role');
 const log=(await db.query("select payload from audit_logs where action='YKS_RESULT_CREATED'")).rows;
 assert.equal(log.length,1);
 assert.deepEqual(log[0].payload,{actorName:'Demo Admin',actorRole:'ADMIN',examType:'YDT',
   examDate:payload.examDate,studentId:'ph',requestId:payload.requestId});
 console.log('PASS audit constraint, tenant checks, rollback, replay');
 console.log('PASS combined rollback, install, access restrictions, school profiles, YDT creation, replay and isolation');
}
try{await checkPortal()}catch(e){console.log(e.message,e.where?.slice(0,200),e.query?.slice(Math.max(0,e.position-90),+e.position+100));process.exitCode=1}
finally{await db.close()}
