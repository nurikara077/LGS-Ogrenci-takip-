import {withAssessmentRequest} from './assessmentRequest.js';
import {parseHomeworkPart,parseHomeworkPackageInput,parseHomeworkPackageResult,parsePackageApproval,parsePackageApprovalResult} from '../../src/utils/homeworkPackage.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import {parseHomeworkSnapshot,parseCreateHomeworkInput,parseApprovalInput,parseHomeworkMutation} from '../../src/utils/teacherSchoolHomework.js';
import {parseAssignmentOptionsInput,parseAssignmentInput,parseAssignmentChoices,parseAssignmentOptions,parseAssignmentResult} from '../../src/utils/teacherSchoolAssignment.js';
import {parseManagementDetailInput,parseHomeworkManagement,parseManagementInput,parseManagementResult} from '../../src/utils/teacherSchoolHomeworkManagement.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';

export class TeacherHomeworkPreviewError extends Error{
  constructor(readonly status:400|403|409|502,readonly reason?:'TEST_BRANCH_MISMATCH'){super('Homework preview operation failed.');}
}
export const HOMEWORK_PREVIEW_ACTIONS = ['teacher-school-homework-preview','teacher-school-homework-create','teacher-school-homework-approval','teacher-school-assignment-options','teacher-school-assignment-create','teacher-school-homework-management','teacher-school-homework-manage','teacher-school-package-create','teacher-school-package-approve','teacher-school-package-manage','teacher-school-package-targets'] as const;
export type HomeworkPreviewAction = typeof HOMEWORK_PREVIEW_ACTIONS[number];
export function isHomeworkPreviewAction(x:unknown):x is HomeworkPreviewAction{return HOMEWORK_PREVIEW_ACTIONS.some(a=>a===x);}
export async function runTeacherHomeworkPreview(sessionUserId:string,level:SchoolLevel,action:HomeworkPreviewAction,input?:unknown) {
  const actor=await requireSupabaseActor(sessionUserId);
  if(actor.role!=='TEACHER')throw new SupabaseActorAuthenticationError('Teacher required.');
  const args={p_org:actor.organizationId,p_actor:actor.id,p_level:level};
  if(action==='teacher-school-package-targets'){
    const p=input as Record<string,unknown>;
    if(!p||typeof p.packageId!=='string'||!(/^[0-9a-f-]{36}$/i.test(p.packageId))||
       (p.operation!=='READ'&&p.operation!=='REPLACE'))throw new TeacherHomeworkPreviewError(400);
    const payload={packageId:p.packageId,operation:p.operation};
    if(p.operation==='REPLACE'){
      if(!Array.isArray(p.parts)||!p.parts.length||p.parts.length>10)throw new TeacherHomeworkPreviewError(400);
      try{Object.assign(payload,{parts:p.parts.map(parseHomeworkPart),oldTitle:p.oldTitle,oldStart:p.oldStart,oldDue:p.oldDue});}
      catch{throw new TeacherHomeworkPreviewError(400);}
    }
    const {data,error}=await getSupabaseServerClient().rpc('education_package_targets',{o:args.p_org,a:args.p_actor,l:level,p:payload});
    if(error)throw new TeacherHomeworkPreviewError(error.code==='42501'?403:['PT409','23505'].includes(error.code)?409:error.code?.startsWith('22')?400:502);
    if(!data||!Number.isInteger(data.studentCount)||data.studentCount<1)throw new TeacherHomeworkPreviewError(502);
    return data;
  }
  if(action==='teacher-school-package-manage'){
    const p=input as Record<string,unknown>;
    const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
    if(!p||typeof p.packageId!=='string'||!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(p.packageId)
      ||typeof p.oldTitle!=='string'||!date(p.oldStart)||!date(p.oldDue)
      ||(p.operation!=='EDIT'&&p.operation!=='DELETE')
      ||(p.operation==='EDIT'&&(typeof p.title!=='string'||!p.title.trim()||p.title.length>120||!date(p.taskDate)||!date(p.dueDate))))
      throw new TeacherHomeworkPreviewError(400);
    const {data,error}=await getSupabaseServerClient().rpc('education_teacher_manage_package',{o:args.p_org,a:args.p_actor,l:level,p});
    if(error)throw new TeacherHomeworkPreviewError(error.code==='42501'?403:['PT409','23505'].includes(error.code)?409:error.code?.startsWith('22')?400:502);
    if(data?.packageId!==p.packageId||data?.operation!==p.operation||data?.educationLevel!==level||!(data.tasks>0))throw new TeacherHomeworkPreviewError(502);
    return data;
  }
  let rpc:string;
  let params:Record<string,unknown>=args;
  let expectedId:string;
  let expectedVerification:'PENDING'|'VERIFIED'|undefined;
  if(action==='teacher-school-package-create'||action==='teacher-school-package-approve'){
    const creating=action==='teacher-school-package-create';
    let payload;try{payload=creating?parseHomeworkPackageInput(input):parsePackageApproval(input);}catch{throw new TeacherHomeworkPreviewError(400);}
    const {data,error}=await getSupabaseServerClient().rpc(creating?'education_teacher_homework_package_create':'education_teacher_homework_package_approve',{o:args.p_org,a:args.p_actor,l:level,p:payload});
    if(error)throw new TeacherHomeworkPreviewError(error.code==='42501'?403:['PT409','23505'].includes(error.code)||String(error.message).includes('TASK_ASSIGNMENT_DUPLICATE')?409:['22023','22P02','22007','22008'].includes(error.code)?400:502);
    try{return creating?parseHomeworkPackageResult(data,level,parseHomeworkPackageInput(input)):parsePackageApprovalResult(data,level,parsePackageApproval(input));}catch{throw new TeacherHomeworkPreviewError(502);}
  }
  if(action==='teacher-school-homework-management'||action==='teacher-school-homework-manage'){
    const reading=action==='teacher-school-homework-management';
    let payload;
    try{payload=reading?parseManagementDetailInput(input):parseManagementInput(input);}catch{throw new TeacherHomeworkPreviewError(400);}
    const {data,error}=await getSupabaseServerClient().rpc(reading?'education_teacher_homework_management':'education_teacher_homework_manage',
      {o:args.p_org,a:args.p_actor,l:level,...(reading?{p_task:payload.taskId}:{p:payload})});
    if(error){
      if(error.code==='42501'||error.code==='PT404')throw new TeacherHomeworkPreviewError(403);
      if(error.code==='PT409'||error.code==='23505'||String(error.message).includes('TASK_ASSIGNMENT_DUPLICATE'))throw new TeacherHomeworkPreviewError(409);
      if(['22023','22P02','22007','22008'].includes(error.code))throw new TeacherHomeworkPreviewError(400);
      throw new TeacherHomeworkPreviewError(502);
    }
    try{return reading?parseHomeworkManagement(data,level,payload.taskId):parseManagementResult(data,level,parseManagementInput(input));}
    catch{throw new TeacherHomeworkPreviewError(502);}
  }
  if(action==='teacher-school-assignment-options'||action==='teacher-school-assignment-create'){
    const isOptions=action==='teacher-school-assignment-options';
    let payload;
    try{payload=isOptions?parseAssignmentOptionsInput(input):parseAssignmentInput(input);}catch{throw new TeacherHomeworkPreviewError(400);}
    const {data,error}=await getSupabaseServerClient().rpc(isOptions?'education_teacher_assignment_options':'education_teacher_assignment_create',{o:args.p_org,a:args.p_actor,l:level,p:payload});
    if(error){
      if(!isOptions&&error.code==='42501'&&error.message==='Test ödevi için branş eşleşmesi gerekli'){
        throw new TeacherHomeworkPreviewError(403,'TEST_BRANCH_MISMATCH');
      }
      if(error.code==='42501'||error.code==='PT404')throw new TeacherHomeworkPreviewError(403);
      if(error.code==='PT409'||error.code==='23505'||String(error.message).includes('TASK_ASSIGNMENT_DUPLICATE'))throw new TeacherHomeworkPreviewError(409);
      if(['22023','22P02','22007','22008'].includes(error.code))throw new TeacherHomeworkPreviewError(400);
      throw new TeacherHomeworkPreviewError(502);
    }
    try{
      if(isOptions){
        const parsed=parseAssignmentOptionsInput(input);
        if(parsed.target)return parseAssignmentOptions(data,level,parsed.target,parsed.resourceId);
        const targets=parseAssignmentChoices(data,level);
        if(!targets.length)return {educationLevel:level,targets};
        // The class assignment alone does not authorize a catalog test.
        const profiles=await withAssessmentRequest({actor,level},async()=>getSupabaseServerClient()
          .from('teachers').select('id,branch_subject_id')
          .eq('organization_id',actor.organizationId).eq('user_id',actor.id)
          .eq('education_level',level).eq('is_active',true));
        if(profiles.error||!profiles.data)throw new TeacherHomeworkPreviewError(502);
        const branches=new Map(profiles.data.map(row=>[row.id,row.branch_subject_id]));
        return {educationLevel:level,targets:targets.map(t=>({
          ...t,canAssignTests:branches.get(t.teacherId)===t.subjectId
        }))};
      }
      return parseAssignmentResult(data,level,parseAssignmentInput(input));
    }catch{throw new TeacherHomeworkPreviewError(502);}
  }
  try{
    if(action==='teacher-school-homework-preview')rpc='education_teacher_homework_preview';
    else if(action==='teacher-school-homework-create'){
      const payload=parseCreateHomeworkInput(input);
      rpc='education_teacher_homework_create';params={...args,p_input:payload};
      expectedId=(payload.priorWork?'task-prior-':'task-portal-')+payload.requestId.toLowerCase();
    } else {
      const payload=parseApprovalInput(input);
      rpc='education_teacher_homework_approval';params={...args,p_task:payload.taskId,p_expected:payload.expected,p_approved:payload.approved};
      expectedId=payload.taskId;expectedVerification=payload.approved?'VERIFIED':'PENDING';
    }
  }catch{throw new TeacherHomeworkPreviewError(400);}
  const {data,error}=await getSupabaseServerClient().rpc(rpc,params);
  if(error){
    if(error.code==='42501')throw new TeacherHomeworkPreviewError(403);
    if(error.code==='PT409'||error.code==='23505')throw new TeacherHomeworkPreviewError(409);
    if(error.code==='22023'||error.code==='22P02'||error.code==='22007'||error.code==='22008')throw new TeacherHomeworkPreviewError(400);
    throw new TeacherHomeworkPreviewError(502);
  }
  try{return action==='teacher-school-homework-preview'?parseHomeworkSnapshot(data,level):parseHomeworkMutation(data,level,expectedId,expectedVerification);}
  catch{throw new TeacherHomeworkPreviewError(502);}
}
