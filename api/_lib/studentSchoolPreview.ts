import {parseStudentWeek,parseStudentWeekInput} from '../../src/utils/studentSchoolPortal.js';
import {getSupabaseServerClient} from './supabase.js';
import {requireSupabaseActor,SupabaseActorAuthenticationError} from './supabaseActor.js';
import {parseBookSearch,parseBookResults,parseStudentPortalSnapshot,parseStudentPortalWrite,parseStudentWriteResult} from '../../src/utils/studentSchoolPortal.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
export class StudentSchoolError extends Error{constructor(readonly status:400|403|409|502){super('Student school operation failed');}}
export async function runStudentSchoolPreview(user:string,level:SchoolLevel|null,action:'student-week-page'|'student-school-portal'|'student-school-write'|'student-book-search',input:unknown){
 const actor=await requireSupabaseActor(user);if(actor.role!=='STUDENT')throw new SupabaseActorAuthenticationError('Student required.');
 const common={o:actor.organizationId,a:actor.id};
 if(action==='student-school-portal'){
  if(input!==undefined)throw new StudentSchoolError(400);
  const {data,error}=await getSupabaseServerClient().rpc('education_student_progress_snapshot',{...common,p_level:level});
  if(error)throw new StudentSchoolError(error.code==='42501'?403:502);
  try{return parseStudentPortalSnapshot(data,actor.id,level);}catch{throw new StudentSchoolError(502);}
 }
 if(!level)throw new StudentSchoolError(400);
 if(action==='student-week-page'){
  let page;
  try{page=parseStudentWeekInput(input);}catch{throw new StudentSchoolError(400);}
  const {data,error}=await getSupabaseServerClient().rpc('education_student_weekly_page',{
   ...common,l:level,p_start:page.weekStart,p_page:page.page,
  });
  if(error)throw new StudentSchoolError(error.code==='42501'?403:502);
  try{return parseStudentWeek(data,actor.id,level,page);}catch{throw new StudentSchoolError(502);}
 }
 if(action==='student-book-search'){
  let filter;
  try{filter=parseBookSearch(input);}catch{throw new StudentSchoolError(400);}
  const {data,error}=await getSupabaseServerClient().rpc('education_student_book_search',{
   ...common,l:level,term:filter.term,subject_filter:filter.subject,page_number:filter.page,
  });
  if(error)throw new StudentSchoolError(error.code==='42501'?403:502);
  try{return parseBookResults(data,actor.id,level,filter.page);}catch{throw new StudentSchoolError(502);}
 }
 let p;try{p=parseStudentPortalWrite(input);}catch{throw new StudentSchoolError(400);}
 const {data,error}=await getSupabaseServerClient().rpc('education_student_portal_write',{...common,l:level,p});
 if(error)throw new StudentSchoolError(error.code==='42501'?403:error.code==='PT409'?409:['22023','22P02'].includes(error.code)?400:502);
 try{parseStudentWriteResult(data,level,p);return data;}catch{throw new StudentSchoolError(502);}
}
