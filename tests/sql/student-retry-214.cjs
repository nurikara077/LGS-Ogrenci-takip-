// Run from the repository root with @electric-sql/pglite. No network or persisted data.
const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {randomUUID}=require('node:crypto');

async function run(){
 const db=new PGlite('memory://');
 try{
  // Minimal schema for QUESTION_TARGET. Visibility helpers use synthetic identities.
  await db.exec(`
    create schema education_private;
    create type education_level as enum('MIDDLE_SCHOOL','HIGH_SCHOOL');
    create table students(id text, organization_id text, education_level education_level);
    create table users(id text, organization_id text, is_active boolean, role text);
    create table teachers(id text, organization_id text, education_level education_level, user_id text, is_active boolean);
    create table resource_tests(id uuid);
    create table class_task_prejoin_task_evaluations(organization_id text, task_id text);
    create table tasks(id text,organization_id text,education_level education_level,student_id text,
      teacher_id text,task_type text,target_question_count int,is_deleted boolean default false,
      verification_status text,status text,is_completed boolean default false,resource_id text,subject_id text,
      start_page int,end_page int,target_duration_minutes int,task_date date,due_date date,original_task_date date,
      student_completed_at timestamptz,verified_by text,teacher_verified_at timestamptz,verification_note text,updated_at timestamptz);
    create table homework_write_requests(organization_id text,actor_id text,education_level education_level,
      operation text,request_key text,request_body jsonb,result jsonb,primary key(organization_id,actor_id,operation,request_key));
    create table study_records(id text primary key,organization_id text,education_level education_level,student_id text,
      resource_id text,subject_id text,task_id text,studied_on date,start_page int,end_page int,duration_minutes int,
      actual_question_count int,notes text,is_deleted boolean default false);
    create table notifications(id text primary key,organization_id text,user_id text,education_level education_level,
      related_student_id text,related_task_id text,type text,title text,message text);
    create function education_private.student_portal_identity(text,text,education_level) returns students language sql
      as $$ select * from public.students where organization_id=$1 and education_level=$3 $$;
    create function education_private.student_portal_tasks(text,education_level,text) returns setof tasks language sql
      as $$ select * from public.tasks where organization_id=$1 and education_level=$2 and student_id=$3 $$;
    create function education_private.portal_visible_homework(text,text,education_level)
      returns table(task_id text,student_id text) language sql as $$ select id,student_id from public.tasks where education_level=$3 $$;
    create function education_private.portal_learning_students(text,text,education_level)
      returns setof students language sql as $$ select * from public.students where education_level=$3 $$;
    insert into users values ('u','o',true,'STUDENT'),('teacher','o',true,'TEACHER');
  `);
  const sql=readFileSync('docs/staging-migrations/school_study_and_overdue_notifications.sql','utf8');
  const body=sql.match(/^CREATE OR REPLACE FUNCTION education_private\.student_portal_write\([\s\S]*?END \$function\$\s*;/);
  assert.ok(body);
  await db.exec(body[0]);
  for(const level of ['MIDDLE_SCHOOL','HIGH_SCHOOL']){
   await db.query("insert into students values('p','o',$1)",[level]);
   await db.query("insert into teachers values('t','o',$1,'teacher',true)",[level]);
   await db.query("insert into tasks(id,organization_id,education_level,student_id,teacher_id,task_type,target_question_count) values('task','o',$1,'p','t','QUESTION_TARGET',15)",[level]);
   const data={requestId:randomUUID(),operation:'TASK',taskId:'task',resourceId:null,questions:15,minutes:8,startPage:null,endPage:null,notes:'',entry:null};
   const write=async payload=>(await db.query("select education_private.student_portal_write('o','u',$1,$2::jsonb) as result",[level,JSON.stringify(payload)])).rows[0].result;
   await write(data); // Commit, then drop the first response.
   const retry=await write(data);
   assert.deepEqual(retry,{educationLevel:level,requestId:data.requestId,taskId:'task',completed:true,replayed:true});
   await assert.rejects(write({...data,questions:16}),{code:'PT409'});
   const counts=await db.query(`select count(*)::int records,sum(actual_question_count)::int questions,
     sum(duration_minutes)::int minutes,
     (select count(*)::int from public.tasks where education_level=$1 and is_completed) deliveries,
     (select count(*)::int from notifications where education_level=$1 and type='TASK_COMPLETED') alerts,
     (select count(*)::int from homework_write_requests where education_level=$1) requests
     from study_records where education_level=$1`,[level]);
   assert.deepEqual(counts.rows[0],{records:1,questions:15,minutes:8,deliveries:1,alerts:1,requests:1});
   console.log(level,counts.rows[0]);
  }
 }finally{await db.close();}
}
run().catch(e=>{console.error(e.message,e.where);process.exitCode=1;});
