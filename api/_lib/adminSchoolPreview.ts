import {countRetiredPasswords} from './retiredPasswordCount.js';
import {isResourceOperation,parseResourceDetailInput,parseResourceDetail} from '../../src/utils/adminResourceManagement.js';
import {createHmac} from 'node:crypto';
import {hashPbkdf2Password} from './authCrypto.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import {schoolLevelForGrade,type SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {parseClassDetail,parseClassDetailInput,parseAdminSchoolAccess,parseDirectoryInput,parseAdminDirectory,parseAdminMutation,parseAdminMutationResult} from '../../src/utils/adminSchoolManagement.js';
const actions=['admin-report-scope','admin-retired-password-count','admin-school-task-ids','admin-school-management-access','admin-school-directory','admin-school-class-detail','admin-school-resource-detail','admin-school-mutate'] as const;
type Action=typeof actions[number];
export function isAdminSchoolAction(v:unknown):v is Action{return actions.some(x=>x===v);}
export class AdminSchoolError extends Error{constructor(readonly status:400|403|409|502,readonly incompleteDirectory=false){super('Admin school operation failed.');}}
// Only resolve students referenced by the already authorized task list.
async function passiveTaskStudents(db:ReturnType<typeof getSupabaseServerClient>,org:string,level:SchoolLevel,ids:Set<string>){
 const students=[...ids];
 const result:{studentId:string;name:string}[]=[];
 for(let i=0;i<students.length;i+=80){
  const batch=students.slice(i,i+80);
  const profiles=await db.from('students').select('id,user_id,is_active')
   .eq('organization_id',org).eq('education_level',level).in('id',batch);
  if(profiles.error||!profiles.data)throw new AdminSchoolError(502);
  const linked=profiles.data.filter(p=>batch.includes(p.id)&&typeof p.user_id==='string'&&p.user_id);
  if(!linked.length)continue;
  const accounts=await db.from('users').select('id,display_name,is_active')
   .eq('organization_id',org).eq('role','STUDENT').in('id',linked.map(p=>p.user_id));
  if(accounts.error||!accounts.data)throw new AdminSchoolError(502);
  const byId=new Map(accounts.data.map(u=>[u.id,u]));
  for(const profile of linked){
   const account=byId.get(profile.user_id);
   if(!account || (profile.is_active!==false && account.is_active!==false))continue;
   const name=account.display_name;
   if(typeof name==='string'&&name.trim())result.push({studentId:profile.id,name:name.trim()});
  }
 }
 return result;
}

type AdminDb=ReturnType<typeof getSupabaseServerClient>;
async function taskIds(db:AdminDb,org:string,level:SchoolLevel){
    const ids:string[]=[];
    const students=new Set<string>();
    let cursor:string|undefined;
    for(;;){
     let query=db.from('tasks').select('id,student_id').eq('organization_id',org).eq('education_level',level).eq('is_deleted',false).order('id').limit(500);
     if(cursor)query=query.gt('id',cursor);
     const page=await query;
     if(page.error||!page.data)throw new AdminSchoolError(502);
     for(const row of page.data){
      if(typeof row.id!=='string'||!row.id)throw new AdminSchoolError(502);
      ids.push(row.id);
      if(typeof row.student_id==='string'&&row.student_id)students.add(row.student_id);
     }
     if(page.data.length<500)break;
     if(cursor===ids[ids.length-1])throw new AdminSchoolError(502);
     cursor=ids[ids.length-1];
    }
    return {ids,students};
}

// Resolve dashboard/report membership on the server. Never let a stale browser
// permission response select the next directory or task request.
async function reportScope(common:{o:string;a:string},includeTeachers:boolean){
 const db=getSupabaseServerClient();
 const access=async()=>{
  const {data,error}=await db.rpc('education_admin_school_access',common);
  if(error)throw new AdminSchoolError(error.code==='42501'?403:502);
  return parseAdminSchoolAccess(data).allowedLevels;
 };
 const levels=await access();
 if(!levels.length)throw new AdminSchoolError(403);
 const requireSame=(now:SchoolLevel[])=>{
  if(now.length!==levels.length||levels.some(l=>!now.includes(l)))throw new AdminSchoolError(403);
 };
 const rows=await Promise.all(levels.map(async l=>{
  const directory=async(kind:'STUDENTS'|'TEACHERS')=>{
   const {data,error}=kind==='STUDENTS'
    ?await db.rpc('education_admin_school_student_directory',{...common,l})
    :await db.rpc('education_admin_school_directory',{...common,l,p_kind:kind});
   if(error)throw new AdminSchoolError(error.code==='42501'?403:502);
   const d=parseAdminDirectory(data,l,kind);
   requireSame(d.allowedLevels);
   return d;
  };
  const [students,teachers]=await Promise.all([directory('STUDENTS'),includeTeachers?directory('TEACHERS'):undefined]);
  if(students.studentCount!==students.students.length||students.classCount!==students.classes.length||
     (teachers&&teachers.teacherCount!==teachers.teachers.length))throw new AdminSchoolError(502,true);
  return {educationLevel:l,classes:students.classes.map(c=>c.id),
   students:students.students.map(({id,classId})=>({id,classId})),
   teachers:teachers?.teachers.filter(t=>t.assignedLevels.includes(l)).map(t=>t.id)??[]};
 }));
 requireSame(await access());
 const scopes=await Promise.all(rows.map(async row=>({...row,tasks:(await taskIds(db,common.o,row.educationLevel)).ids})));
 requireSame(await access());
 return {allowedLevels:levels,scopes};
}

export async function runAdminSchoolPreview(sessionId:string,level:SchoolLevel|null,action:Action,input:unknown){
 const actor=await requireSupabaseActor(sessionId);
 if(actor.role!=='ADMIN')throw new SupabaseActorAuthenticationError('Admin required.');
 const common={o:actor.organizationId,a:actor.id};let rpc:string,args:Record<string,unknown>;
 try{
  if(action==='admin-report-scope'){
   if(level!==null||typeof input!=='boolean')throw new AdminSchoolError(400);
   try{return await reportScope(common,input);}
   catch(e){if(e instanceof AdminSchoolError)throw e;throw new AdminSchoolError(502);}
  }
  if(action==='admin-retired-password-count'){
   if(!level||input!==undefined)throw new AdminSchoolError(400);
   const db=getSupabaseServerClient();
   const access=await db.rpc('education_admin_school_access',common);
   if(access.error)throw new AdminSchoolError(502);
   if(parseAdminSchoolAccess(access.data).allowedLevels.length!==2)throw new AdminSchoolError(403);
   try{return await countRetiredPasswords(db,actor.organizationId);}
   catch{throw new AdminSchoolError(502);}
  }
  if(action==='admin-school-management-access'){if(level!==null||input!==undefined)throw Error();rpc='education_admin_school_access';args=common;}
  else{
   if(!level)throw Error();
   if(action==='admin-school-task-ids'){
    if(input!==undefined)throw new AdminSchoolError(400);
    const db=getSupabaseServerClient();
    const access=await db.rpc('education_admin_school_access',common);
    if(access.error||!parseAdminSchoolAccess(access.data).allowedLevels.includes(level))throw new AdminSchoolError(403);
    const {ids,students}=await taskIds(db,actor.organizationId,level);
    const passiveStudents=await passiveTaskStudents(db,actor.organizationId,level,students);
    return {educationLevel:level,ids,passiveStudents};
   }
   if(action==='admin-school-directory'){const kind=parseDirectoryInput(input).kind;rpc=kind==='STUDENTS'?'education_admin_school_student_directory':'education_admin_school_directory';args={...common,l:level,...(kind==='STUDENTS'?{}:{p_kind:kind})};}
   else if(action==='admin-school-class-detail'){rpc='education_admin_school_class_detail';args={...common,l:level,p_class:parseClassDetailInput(input)};}
   else if(action==='admin-school-resource-detail'){rpc='education_admin_school_resource_detail';args={...common,l:level,p_resource:parseResourceDetailInput(input).resourceId};}
   else{
    const parsed=parseAdminMutation(input);
    if(isResourceOperation(parsed.operation)){
     if(parsed.operation==='CREATE_RESOURCE'&&schoolLevelForGrade(parsed.gradeLevel)!==level)throw Error();
     if(parsed.operation==='IMPORT_RESOURCE_ROWS'&&parsed.rows.some(r=>r.operation==='CREATE_RESOURCE'&&schoolLevelForGrade(r.gradeLevel)!==level))throw Error();
     rpc=parsed.operation==='IMPORT_RESOURCE_ROWS'?'education_admin_school_resource_import':'education_admin_school_resource_mutate';args={...common,l:level,p:parsed};
    }else if(parsed.operation==='CREATE_TEACHER'||parsed.operation==='CREATE_STUDENT'){
     const {temporaryPassword,...safe}=parsed;
     const secret=process.env.AUTH_SESSION_SECRET;
     if(!secret)throw new AdminSchoolError(502);
     // Retry identity is stable, while credentials always use a fresh random PBKDF2 salt.
     const credentialFingerprint=createHmac('sha256',secret).update(JSON.stringify([actor.organizationId,actor.id,parsed.requestId,temporaryPassword])).digest('hex');
     rpc=parsed.operation==='CREATE_STUDENT'?'education_admin_school_student_mutate':'education_admin_school_record_mutate';args={...common,l:level,p:{...safe,passwordHash:hashPbkdf2Password(temporaryPassword),credentialFingerprint}};
    }else if(parsed.operation==='UPDATE_STUDENT'||parsed.operation==='DEACTIVATE_STUDENT'){rpc='education_admin_school_student_mutate';args={...common,l:level,p:parsed};
    }else if(parsed.operation==='DEACTIVATE_TEACHER'||parsed.operation==='CREATE_CLASS'||parsed.operation==='RENAME_CLASS'){
     if((parsed.operation==='CREATE_CLASS'&&schoolLevelForGrade(parsed.gradeLevel)!==level)||(parsed.operation==='RENAME_CLASS'&&schoolLevelForGrade(parsed.expectedGradeLevel)!==level))throw Error();
     rpc='education_admin_school_record_mutate';args={...common,l:level,p:parsed};
    }else{rpc='education_admin_school_mutate';args={...common,l:level,p:parsed};}
   }
  }
 }catch(e){if(e instanceof AdminSchoolError)throw e;throw new AdminSchoolError(400);}
 const {data,error}=await getSupabaseServerClient().rpc(rpc,args);
 if(error)throw new AdminSchoolError(error.code==='42501'?403:['PT409','23505'].includes(error.code)?409:['22023','22P02'].includes(error.code)?400:502);
 try{
  if(action==='admin-school-management-access')return parseAdminSchoolAccess(data);
  if(!level)throw Error();
  if(action==='admin-school-class-detail')return parseClassDetail(data,level,parseClassDetailInput(input));
  if(action==='admin-school-resource-detail')return parseResourceDetail(data,level,parseResourceDetailInput(input).resourceId);
  return action==='admin-school-directory'?parseAdminDirectory(data,level,parseDirectoryInput(input).kind):parseAdminMutationResult(data,level,parseAdminMutation(input));
 }catch{throw new AdminSchoolError(502);}
}
