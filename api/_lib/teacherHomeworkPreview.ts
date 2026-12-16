import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import {parseHomeworkSnapshot,parseCreateHomeworkInput,parseApprovalInput,parseHomeworkMutation} from '../../src/utils/teacherSchoolHomework.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';

export class TeacherHomeworkPreviewError extends Error{
  constructor(readonly status:400|403|409|502){super('Homework preview operation failed.');}
}
export const HOMEWORK_PREVIEW_ACTIONS = ['teacher-school-homework-preview','teacher-school-homework-create','teacher-school-homework-approval'] as const;
export type HomeworkPreviewAction = typeof HOMEWORK_PREVIEW_ACTIONS[number];
export function isHomeworkPreviewAction(x:unknown):x is HomeworkPreviewAction{return HOMEWORK_PREVIEW_ACTIONS.some(a=>a===x);}
export async function runTeacherHomeworkPreview(sessionUserId:string,level:SchoolLevel,action:HomeworkPreviewAction,input?:unknown) {
  const actor=await requireSupabaseActor(sessionUserId);
  if(actor.role!=='TEACHER')throw new SupabaseActorAuthenticationError('Teacher required.');
  const args={p_org:actor.organizationId,p_actor:actor.id,p_level:level};
  let rpc:string;
  let params:Record<string,unknown>=args;
  let expectedId:string;
  let expectedVerification:'PENDING'|'VERIFIED'|undefined;
  try{
    if(action==='teacher-school-homework-preview')rpc='education_teacher_homework_preview';
    else if(action==='teacher-school-homework-create'){
      const payload=parseCreateHomeworkInput(input);
      rpc='education_teacher_homework_create';params={...args,p_input:payload};
      expectedId='task-portal-'+payload.requestId.toLowerCase();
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
