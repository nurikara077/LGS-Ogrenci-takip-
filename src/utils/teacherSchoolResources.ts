import type {SchoolLevel} from './schoolLevelScope.js';
export type ResourceSummary={id:string;name:string;publisher:string|null;subjectName:string;gradeLevel:number;totalPages:number|null;startPage:number|null;endPage:number|null;studentCount:number;classCount:number};
export type ResourceTopic={id:string;name:string;unitName:string|null;startPage:number|null;endPage:number|null};
export type ResourceTest={id:string;topicName:string;unitName:string|null;number:number;questions:number;startPage:number|null;endPage:number|null};
export type PageBand={start:number;end:number;color:'GREEN'|'BLUE'|'YELLOW'|'RED'};
export type ResourceStudent={id:string;pageColors?:PageBand[];name:string;className:string|null;source:'CLASS'|'STUDENT';startPage:number|null;endPage:number|null;completedPages:number;assignedCompletedPages:number;completedTests:number;homeworkCount:number;completedHomework:number;questions:number;minutes:number};
export type ResourceList={educationLevel:SchoolLevel;resourceCount:number;resources:ResourceSummary[]};
export type ResourceDetail={educationLevel:SchoolLevel;resourceId:string;studentCount:number;classCount:number;topicCount:number;testCount:number;questionCount:number;classes:{id:string;name:string}[];topics:ResourceTopic[];tests:ResourceTest[];students:ResourceStudent[]};
const fail=()=>{throw new Error('Invalid teacher resource response');};
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function str(v:unknown){if(typeof v!=='string'||!v.trim()||v.length>2000)return fail();return v;}
function nullable(v:unknown){if(v===null||v==='')return null;return str(v);}
function count(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail();return v;}
function page(v:unknown){return v===null?null:count(v);}
function array<T extends {id:string}>(v:unknown,max:number,fn:(r:Record<string,unknown>)=>T):T[]{if(!Array.isArray(v)||v.length>max)return fail();const a=v.map(x=>fn(record(x)));if(new Set(a.map(x=>x.id)).size!==a.length)return fail();return a;}
export function parseResourcePreviewInput(v:unknown){const r=record(v);if(Object.keys(r).length!==1||!Object.hasOwn(r,'resourceId'))return fail();return {resourceId:r.resourceId===null?null:str(r.resourceId)};}
export function parseResourceList(raw:unknown,level:SchoolLevel):ResourceList{
 const r=record(raw);if(r.educationLevel!==level)return fail();
 const resources=array(r.resources,500,x=>{
  const gradeLevel=count(x.gradeLevel);if(level==='MIDDLE_SCHOOL'?(gradeLevel<5||gradeLevel>8):(gradeLevel<9||gradeLevel>12))return fail();
  return {id:str(x.id),name:str(x.name),publisher:nullable(x.publisher),subjectName:str(x.subjectName),gradeLevel,totalPages:page(x.totalPages),startPage:page(x.startPage),endPage:page(x.endPage),studentCount:count(x.studentCount),classCount:count(x.classCount)};
 });
 const resourceCount=count(r.resourceCount);if(resources.length!==Math.min(resourceCount,500))return fail();
 return {educationLevel:level,resources,resourceCount};
}
function parsePageBands(value:unknown,startPage:number|null,endPage:number|null):PageBand[]{
 if(!Array.isArray(value))return fail();
 let previous=0;
 return value.map(item=>{
  const band=record(item),start=count(band.start),end=count(band.end),color=band.color;
  if(!startPage||!endPage||start<startPage||start<=previous||end<start||end>endPage)return fail();
  if(color!=='BLUE'&&color!=='GREEN'&&color!=='YELLOW'&&color!=='RED')return fail();
  previous=end;
  return {start,end,color};
 });
}
export function parseResourceDetail(raw:unknown,level:SchoolLevel,resourceId:string):ResourceDetail{
 const r=record(raw);if(r.educationLevel!==level||r.resourceId!==resourceId)return fail();
 const studentCount=count(r.studentCount),classCount=count(r.classCount),topicCount=count(r.topicCount),testCount=count(r.testCount),questionCount=count(r.questionCount);
 const classes=array(r.classes,500,x=>({id:str(x.id),name:str(x.name)}));
 const topics=array(r.topics,500,x=>({id:str(x.id),name:str(x.name),unitName:nullable(x.unitName),startPage:page(x.startPage),endPage:page(x.endPage)}));
 const tests=array(r.tests,2000,x=>{
  const questions=count(x.questions),number=count(x.number);if(questions<1||number<1)return fail();
  return {id:str(x.id),topicName:str(x.topicName),unitName:nullable(x.unitName),number,questions,startPage:page(x.startPage),endPage:page(x.endPage)};
 });
 const students=array(r.students,500,x=>{
   if(x.source!=='CLASS'&&x.source!=='STUDENT')return fail();
   const completedPages=count(x.completedPages),assignedCompletedPages=count(x.assignedCompletedPages),completedTests=count(x.completedTests),homeworkCount=count(x.homeworkCount),completedHomework=count(x.completedHomework);
   if(assignedCompletedPages>completedPages||completedTests>testCount||completedHomework>homeworkCount)return fail();
   const startPage=page(x.startPage),endPage=page(x.endPage);
   const colors=x.pageColors===undefined?{}:{pageColors:parsePageBands(x.pageColors,startPage,endPage)};
   return {id:str(x.id),name:str(x.name),className:nullable(x.className),source:x.source as 'CLASS'|'STUDENT',startPage,endPage,...colors,completedPages,assignedCompletedPages,completedTests,homeworkCount,completedHomework,questions:count(x.questions),minutes:count(x.minutes)};
 });
 if(classes.length!==Math.min(classCount,500)||topics.length!==Math.min(topicCount,500)||tests.length!==Math.min(testCount,2000)||students.length!==Math.min(studentCount,500))return fail();
 const shownQuestions=tests.reduce((sum,t)=>sum+t.questions,0);if(shownQuestions>questionCount||(testCount===tests.length&&shownQuestions!==questionCount))return fail();
 return {educationLevel:level,resourceId,studentCount,classCount,topicCount,testCount,questionCount,classes,topics,tests,students};
}
export function assignedPageProgress(student:Pick<ResourceStudent,'startPage'|'endPage'|'assignedCompletedPages'>){
 const {startPage,endPage,assignedCompletedPages:completed}=student;
 const total=startPage!==null&&endPage!==null&&startPage>0&&endPage>=startPage?endPage-startPage+1:null;
 return {completed,total,percent:resourcePagePercent(completed,total)};
}

export function resourcePagePercent(completed:number,total:number|null){return total&&total>0&&completed<=total?Math.round(completed/total*1000)/10:null;}
