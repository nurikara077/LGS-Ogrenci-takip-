import {PAGE_SIZE} from '../../src/utils/weekPages.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {parseWeekInput,parseWeekSnapshot,parseReportInput,parseReportSnapshot} from '../../src/utils/teacherSchoolLearning.js';
export class TeacherLearningPreviewError extends Error{
 constructor(readonly status:400|403|502){super('Teacher learning preview operation failed.');}
}
export const learningActions=['teacher-school-weekly-preview','teacher-school-reports-preview'] as const;
export type LearningAction=typeof learningActions[number];
export function isLearningPreviewAction(v:unknown):v is LearningAction{return learningActions.some(a=>a===v);}
export async function runTeacherLearningPreview(sessionUserId:string,level:SchoolLevel,action:LearningAction,input:unknown){
 const actor=await requireSupabaseActor(sessionUserId);
 if(actor.role!=='TEACHER')throw new SupabaseActorAuthenticationError('Teacher required.');
 const common={o:actor.organizationId,a:actor.id,l:level};
 let rpc:string,params:Record<string,unknown>;
 try{
  if(action==='teacher-school-weekly-preview'){const p=parseWeekInput(input);rpc=p.offset===undefined?'education_teacher_weekly_preview':'education_teacher_weekly_page';
   params={...common,p_student:p.studentId,p_start:p.weekStart,...(p.offset===undefined?{}:{p_page:p.offset/PAGE_SIZE})};}
  else{const p=parseReportInput(input);rpc='education_teacher_reports_preview';params={...common,p_period:p.period,p_class:p.classId,p_student:p.studentId};}
 }catch{throw new TeacherLearningPreviewError(400);}
 const {data,error}=await getSupabaseServerClient().rpc(rpc,params);
 if(error)throw new TeacherLearningPreviewError(error.code==='42501'?403:error.code==='22023'?400:502);
 try{return action==='teacher-school-weekly-preview'?parseWeekSnapshot(data,level,parseWeekInput(input)):parseReportSnapshot(data,level,parseReportInput(input));}
 catch{throw new TeacherLearningPreviewError(502);}
}
