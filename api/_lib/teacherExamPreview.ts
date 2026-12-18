import {parseExamAnalyticsFilter,parseExamAnalyticsSnapshot} from '../../src/utils/schoolExamAnalytics.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {parseExamPreviewInput,parseExamSnapshot,parseExamRoster,parseYksCreate,parseYksCreateResult} from '../../src/utils/teacherSchoolExams.js';
export class SchoolExamPreviewError extends Error{constructor(readonly status:400|403|409|502){super('School exam operation failed.');}}
export const examActions=['teacher-school-exam-preview','admin-school-yks-students','admin-school-yks-create','school-exam-analytics','admin-school-yks-correct','admin-school-exam-points'] as const;
export type SchoolExamAction=typeof examActions[number];
export function isSchoolExamAction(v:unknown):v is SchoolExamAction{return examActions.some(a=>a===v);}
export async function runSchoolExamPreview(sessionUserId:string,l:SchoolLevel,action:SchoolExamAction,input:unknown){
 const actor=await requireSupabaseActor(sessionUserId),teacher=action==='teacher-school-exam-preview';
 const analytics=action==='school-exam-analytics';
 if(analytics?!['TEACHER','ADMIN'].includes(actor.role):actor.role!==(teacher?'TEACHER':'ADMIN')||(!teacher&&action!=='admin-school-exam-points'&&l!=='HIGH_SCHOOL'))throw new SupabaseActorAuthenticationError('Role or level required.');
 const common={o:actor.organizationId,a:actor.id};let rpc:string,args:Record<string,unknown>;
 try{
   if(action==='admin-school-exam-points'){
     const p=input as Record<string,unknown>;
     if(!p||typeof p.id!=='string'||typeof p.studentId!=='string'||typeof p.revision!=='string'||!p.points||!p.expected||JSON.stringify(p).length>1500)throw Error();
     rpc='education_save_exam_points';args={...common,l,p};
   }else if(action==='admin-school-yks-correct'){
     const p=input as Record<string,unknown>;
     const validate=(scores:unknown)=>parseYksCreate({requestId:p.id,examType:p.examType,title:p.title,examDate:p.examDate,
       rows:[{studentId:p.studentId,expectedName:p.name,expectedNumber:null,scores}]});
     validate(p.expected);
     const parsed=validate(p.scores);
     rpc='education_correct_yks_scores';
     args={...common,p:{id:p.id,studentId:p.studentId,examType:parsed.examType,title:parsed.title,examDate:parsed.examDate,expected:p.expected,scores:parsed.rows[0].scores}};
   }else if(analytics){const p=parseExamAnalyticsFilter(input,l);rpc='education_school_exam_analytics';args={...common,l,p};}
   else if(teacher){const p=parseExamPreviewInput(input);rpc='education_teacher_exam_preview';args={...common,l,p_student:p.studentId};}
   else if(action==='admin-school-yks-students'){if(input!==undefined)throw Error('Unexpected input');rpc='education_admin_yks_students';args=common;}
   else{const p=parseYksCreate(input);rpc='education_admin_yks_create';args={...common,p};}
 }catch{throw new SchoolExamPreviewError(400);}
 const {data,error}=await getSupabaseServerClient().rpc(rpc,args);
 if(error)throw new SchoolExamPreviewError(error.code==='42501'?403:['PT409','23505'].includes(error.code)?409:['22023','22P02','22007'].includes(error.code)?400:502);
 try{if(action==='admin-school-exam-points'){if(data?.educationLevel!==l||data.id!==(input as {id:string}).id)throw Error();return data;}if(action==='admin-school-yks-correct'){if(data?.educationLevel!=='HIGH_SCHOOL'||data.id!==(input as {id:string}).id)throw Error();return data;}if(analytics){return parseExamAnalyticsSnapshot(data,l,parseExamAnalyticsFilter(input,l));}return teacher?parseExamSnapshot(data,l,parseExamPreviewInput(input).studentId):action==='admin-school-yks-students'?parseExamRoster(data):parseYksCreateResult(data,parseYksCreate(input));}
 catch{throw new SchoolExamPreviewError(502);}
}
