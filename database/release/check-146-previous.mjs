// Offline contract check. The pinned handlers and validators come from the local Git object.
// Only session resolution and the Supabase transport are replaced.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {posix} from 'node:path';
import {build} from 'esbuild';

const revision='e2d01d166c59bc3440e764c541ddf38d30b49631';
async function loadApi(){
  const modules=['teacherHomeworkPreview','studentSchoolPreview','teacherResourcePreview','teacherLearningPreview','teacherExamPreview'];
  const bundle=await build({
    stdin:{contents:[...modules,'supabase'].map(m=>"export * from './api/_lib/"+m+".js'").join(';')},
    bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent',
    plugins:[{name:'offline',setup(b){
      b.onResolve({filter:/.*/},args=>{
        if(!args.path.startsWith('.'))throw Error('Unexpected external dependency '+args.path);
        return {path:posix.join(posix.dirname(args.importer),args.path).replace(/\.js$/,'.ts'),namespace:'pinned'};
      });
      b.onLoad({filter:/.*/,namespace:'pinned'},({path})=>{
        if(path==='api/_lib/supabase.ts')return {contents:'let client; export function bind(c){client=c} export function getSupabaseServerClient(){return client}'};
        if(path==='api/_lib/supabaseActor.ts')return {contents:`
          import {getSupabaseServerClient} from './supabase.js';
          export class SupabaseActorAuthenticationError extends Error {}
          export const requireSupabaseActor=id=>getSupabaseServerClient().actor(id)`};
        assert.match(path,/^(api\/_lib|src\/)\S+\.ts$/);
        return {loader:'ts',contents:execFileSync('git',['show',revision+':'+path],{encoding:'utf8'})};
      });
    }}]
  });
  return import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
}

export async function checkPrevious146(db,reverse){
  assert.equal(db.dataDir,'memory://');
  const api=await loadApi();
  const setup=readFileSync(new URL('../../tests/sql/teacher-school-access/management-scope.sql',import.meta.url),'utf8')
    .replaceAll('\r','').split("   PERFORM public.education_teacher_assignment_create(o,a,l,p);")[0];
  assert.ok(setup.endsWith(';\n'));
  for(const [level,k] of [['MIDDLE_SCHOOL','m'],['HIGH_SCHOOL','h']]){
    const exam='exam-'+randomUUID();
    const org='compat-'+randomUUID(), teacher=org+'-actor', student=org+'-u1'+k;
    const sql=s=>db.exec(s);
    const one=async(s,params=[])=>{
      const {rows}=await db.query(s,params);
      assert.equal(rows.length,1);
      return rows[0];
    };
    let lastError;
    api.bind({
      actor(id){
        if(id===exam+'-teacher'||id===exam+'-admin'||id===exam+'-um'||id===exam+'-u1')
          return {id,organizationId:exam,role:id.endsWith('-admin')?'ADMIN':id.endsWith('-teacher')?'TEACHER':'STUDENT'};
        assert.ok([student,teacher].includes(id));
        return {id,organizationId:org,role:id===teacher?'TEACHER':'STUDENT'};
      },
      async rpc(name,args){
        assert.match(name,/^education_[a-z_]+$/);
        const params=Object.keys(args).map((arg,i)=>{
          assert.match(arg,/^[a-z_]+$/);
          return arg+'=> $'+(i+1);
        });
        await sql('SAVEPOINT rpc_call; SET LOCAL ROLE service_role');
        try{
          const {data}=await one('SELECT public.'+name+'('+params.join(',')+') AS data',
            Object.values(args).map(x=>typeof x==='object'&&x!==null?JSON.stringify(x):x));
          await sql('RESET ROLE; RELEASE rpc_call');
          return {data,error:null};
        }catch(e){
          await sql('ROLLBACK TO rpc_call; RELEASE rpc_call');
          lastError={code:e.code,dispatcher:/permission denied for function assessment_rpc/.test(e.message)};
          return {error:{code:e.code,message:e.message},data:null};
        }
      }
    });
    const action=(name,p)=>api.runTeacherHomeworkPreview(teacher,level,'teacher-school-'+name,p);
    const attempt=async(label,fn,deny=false)=>{
      lastError=null;
      try{
        const result=await fn();
        assert.ok(!deny);
        return result;
      }catch(e){
        if(deny&&e.status===403&&lastError?.code==='42501'&&lastError.dispatcher)return;
        console.log('COMPAT FAIL',level,label,e.status,lastError?.code,lastError?.dispatcher,e.code);
        throw e;
      }
    };
    const rollbackProbe=async (fn,keep=false)=>{
      await sql('SAVEPOINT before_reverse');
      try{await reverse(keep);await fn();}finally{await sql('ROLLBACK TO before_reverse; RELEASE before_reverse');}
    };
    await sql('BEGIN');
    try{
      await sql('CREATE TEMP TABLE compat_payload(p jsonb) ON COMMIT DROP');
      await sql(setup.replace("'edu-management-'||gen_random_uuid()::text","'"+org+"'")
        .replace("'MIDDLE_SCHOOL','HIGH_SCHOOL'","'"+level+"'")+
        ' INSERT INTO compat_payload VALUES(p); END LOOP; END; END $test$;');
      const exams=readFileSync(new URL('../../tests/sql/teacher-school-access/exam-analytics.sql',import.meta.url),'utf8')
        .replaceAll('\r','').split("  IF public.education_school_exam_analytics(o,t,h,p)#>>'{rows,0,result,points,SAY}'")[0]
        .replace("'edu-analytics-'||gen_random_uuid()","'"+exam+"'")
        .replace('pdf_sha256,created_by) VALUES(imp,','pdf_sha256,created_by,content_fingerprint) VALUES(imp,')
        .replace("repeat('a',64),a);","repeat('a',64),a,repeat('2',64));");
      assert.ok(exams.includes('415.12345'));
      await sql(exams+' END; END $test$;');
      const {p}=await one('SELECT p FROM compat_payload');
      const task=async kind=>(await one('SELECT id FROM public.tasks WHERE organization_id=$1 AND student_id=$2 AND task_type=$3',[org,p.studentIds[0],kind])).id;
      const test={...p,taskType:'TEST_TARGET',startPage:null,endPage:null,
        testSelections:[{resourceTestId:(await one('SELECT id FROM public.resource_tests WHERE organization_id=$1',[org])).id,expectedRevision:1}]};
      const reads=async()=>{
        const filter={examType:k==='m'?'LGS':'AYT',from:'2026-11-01',to:'2026-12-31',classId:null,privateOnly:false};
        const results=await attempt('exam-teacher',()=>api.runSchoolExamPreview(exam+'-teacher',level,'teacher-school-exam-preview',{studentId:exam+(k==='m'?'-pm':'-p1')}));
        assert.ok(results.results.length>0);
        const analytics=await attempt('exam-admin',()=>api.runSchoolExamPreview(exam+'-admin',level,'school-exam-analytics',filter));
        assert.ok(analytics.rows.length>0);
        await attempt('exam-student',()=>api.runStudentSchoolPreview(exam+(k==='m'?'-um':'-u1'),level,'student-school-portal'));
        await attempt('targets',()=>action('assignment-options',{target:null,resourceId:null}));
        await attempt('book',()=>action('assignment-options',{target:p.target,resourceId:p.resourceId}));
        await attempt('list',()=>action('homework-preview'));
        await attempt('resources',()=>api.runTeacherResourcePreview(teacher,level,{resourceId:null}));
        await attempt('week',()=>api.runTeacherLearningPreview(teacher,level,'teacher-school-weekly-preview',{studentId:p.studentIds[0],weekStart:'2026-12-14'}));
        await attempt('student',()=>api.runStudentSchoolPreview(student,level,'student-school-portal'));
      };
      const create=()=>action('assignment-create',{...test,requestId:randomUUID()});
      await reads();
      await rollbackProbe(async()=>{
        await reads();
        await attempt('page-old',()=>action('assignment-create',p));
        await attempt('create-old',create,true);
      });
      await rollbackProbe(()=>attempt('create-retained',create),true);
      await attempt('page',()=>action('assignment-create',p));
      const page=await task('PAGE_TARGET');
      await sql('SAVEPOINT marker');
      await attempt('direct',()=>action('homework-approval',{taskId:page,expected:'PENDING',approved:true}));
      const marker=()=>one("SELECT starts_with(verification_note,'DIRECT_074:') AS protected FROM public.tasks WHERE id=$1",[page]);
      assert.ok((await marker()).protected);
      await assert.rejects(rollbackProbe(async()=>{},true),{code:'P7099'});
      assert.ok((await marker()).protected);
      await sql('ROLLBACK TO marker; RELEASE marker');
      console.log('PASS protected 074 decision',level);
      await attempt('create',create);
      const taskId=await task('TEST_TARGET');
      const {id:taskTestId}=await one('SELECT id FROM public.task_tests WHERE organization_id=$1 AND task_id=$2',[org,taskId]);
      const detail=()=>action('homework-management',{taskId});
      const edit=async()=>{
        const j=await detail();
        return action('homework-manage',{taskId,token:j.token,operation:'EDIT',title:'Revised test',taskDate:'2026-12-18',dueDate:'2027-01-03',targetQuestions:j.targetQuestions,targetMinutes:j.targetMinutes,startPage:null,endPage:null});
      };
      const submit=()=>api.runStudentSchoolPreview(student,level,'student-school-write',{
        requestId:randomUUID(),operation:'TEST',questions:0,minutes:15,taskId,resourceId:null,startPage:null,endPage:null,notes:'',
        entry:{taskTestId,expectedRevision:0,correct:9,incorrect:2,blank:1}});
      const approve=approved=>action('homework-approval',{taskId,expected:approved?'PENDING':'VERIFIED',approved});
      await rollbackProbe(async()=>{
        await attempt('edit-old',edit,true);
        await attempt('submit-old',submit,true);
      });
      const remove=async()=>action('homework-manage',{taskId,token:(await detail()).token,operation:'DELETE'});
      await rollbackProbe(()=>attempt('delete-old',remove,true));
      await rollbackProbe(async()=>{
        await reads();
        await attempt('edit-retained',edit);
        await attempt('submit-retained',submit);
        await attempt('approve-retained',()=>approve(true));
        await attempt('undo-retained',()=>approve(false));
      },true);
      await rollbackProbe(()=>attempt('delete-retained',remove),true);
      await sql('SAVEPOINT pending');
      await attempt('delete-new',remove);
      await sql('ROLLBACK TO pending; RELEASE pending');
      await attempt('edit',edit);
      await attempt('submit',submit);
      await rollbackProbe(async()=>{
        await reads();
        await attempt('approval-old',()=>approve(true),true);
      });
      await attempt('approve',()=>approve(true));
      await rollbackProbe(()=>attempt('undo-old',()=>approve(false),true));
      await attempt('undo',()=>approve(false));
      await reads();
      console.log('COMPAT PASS',level,'new, reversed, retained');
    }finally{await sql('ROLLBACK');}
  }
}
