import {PAGE_SIZE} from '../../src/utils/weekPages.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {parseTeacherHistory,parseSubjectInput,parseSubjectDistribution,parseDayInput,parseDayStudy,parseWeekInput,parseWeekSnapshot,parseReportInput,parseReportSnapshot} from '../../src/utils/teacherSchoolLearning.js';
export class TeacherLearningPreviewError extends Error{
 constructor(readonly status:400|403|502){super('Teacher learning preview operation failed.');}
}
export const learningActions=['teacher-school-weekly-preview','teacher-school-reports-preview','teacher-school-day-study','teacher-school-subjects','teacher-school-history'] as const;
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
  else if(action==='teacher-school-day-study'){
   const p=parseDayInput(input);
   rpc='education_teacher_day_study';params={...common,p_student:p.studentId,p_day:p.date};
  }
  else if(action==='teacher-school-subjects'||action==='teacher-school-history'){
   const p=parseSubjectInput(input);
   rpc=action==='teacher-school-history'?'education_teacher_task_history':'education_teacher_subject_distribution';params={...common,p_student:p.studentId};
  }
  else{const p=parseReportInput(input);rpc='education_teacher_reports_preview';params={...common,p_period:p.period,p_class:p.classId,p_student:p.studentId};}
 }catch{throw new TeacherLearningPreviewError(400);}
 const {data,error}=await getSupabaseServerClient().rpc(rpc,params);
 if(error)throw new TeacherLearningPreviewError(error.code==='42501'?403:error.code==='22023'?400:502);
 try{
  if(action==='teacher-school-history')return parseTeacherHistory(data,level,parseSubjectInput(input).studentId);
  if(action==='teacher-school-subjects')return parseSubjectDistribution(data,level,parseSubjectInput(input).studentId);
  if(action==='teacher-school-day-study')return parseDayStudy(data,level,parseDayInput(input));
  return action==='teacher-school-weekly-preview'?parseWeekSnapshot(data,level,parseWeekInput(input)):parseReportSnapshot(data,level,parseReportInput(input));}
 catch{throw new TeacherLearningPreviewError(502);}
}
