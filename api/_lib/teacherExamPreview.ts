import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {parseExamPreviewInput,parseExamSnapshot,parseExamRoster,parseYksCreate,parseYksCreateResult} from '../../src/utils/teacherSchoolExams.js';
export class SchoolExamPreviewError extends Error{constructor(readonly status:400|403|409|502){super('School exam operation failed.');}}
export const examActions=['teacher-school-exam-preview','admin-school-yks-students','admin-school-yks-create'] as const;
export type SchoolExamAction=typeof examActions[number];
export function isSchoolExamAction(v:unknown):v is SchoolExamAction{return examActions.some(a=>a===v);}
export async function runSchoolExamPreview(sessionUserId:string,l:SchoolLevel,action:SchoolExamAction,input:unknown){
 const actor=await requireSupabaseActor(sessionUserId),teacher=action==='teacher-school-exam-preview';
 if(actor.role!==(teacher?'TEACHER':'ADMIN')||(!teacher&&l!=='HIGH_SCHOOL'))throw new SupabaseActorAuthenticationError('Role or level required.');
 const common={o:actor.organizationId,a:actor.id};let rpc:string,args:Record<string,unknown>;
 try{
   if(teacher){const p=parseExamPreviewInput(input);rpc='education_teacher_exam_preview';args={...common,l,p_student:p.studentId};}
   else if(action==='admin-school-yks-students'){if(input!==undefined)throw Error('Unexpected input');rpc='education_admin_yks_students';args=common;}
   else{const p=parseYksCreate(input);rpc='education_admin_yks_create';args={...common,p};}
 }catch{throw new SchoolExamPreviewError(400);}
 const {data,error}=await getSupabaseServerClient().rpc(rpc,args);
 if(error)throw new SchoolExamPreviewError(error.code==='42501'?403:['PT409','23505'].includes(error.code)?409:['22023','22P02','22007'].includes(error.code)?400:502);
 try{return teacher?parseExamSnapshot(data,l,parseExamPreviewInput(input).studentId):action==='admin-school-yks-students'?parseExamRoster(data):parseYksCreateResult(data,parseYksCreate(input));}
 catch{throw new SchoolExamPreviewError(502);}
}
