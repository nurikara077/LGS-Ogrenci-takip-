import {schoolLevelForGrade,type SchoolLevel} from './schoolLevelScope.js';
const operations=['CREATE_RESOURCE','UPDATE_RESOURCE_LABEL','CREATE_RESOURCE_UNIT','CREATE_RESOURCE_TOPIC','SAVE_RESOURCE_TEST','ASSIGN_RESOURCE','REVOKE_RESOURCE','IMPORT_RESOURCE_ROWS','UPDATE_RESOURCE_PAGES','SET_RESOURCE_ARCHIVED','UPDATE_RESOURCE_UNIT','SET_RESOURCE_UNIT_ARCHIVED','UPDATE_RESOURCE_TOPIC','CORRECT_RESOURCE_TEST','SET_RESOURCE_TEST_ARCHIVED'] as const;
export type ResourceOperation=typeof operations[number];
export function isResourceOperation(x:unknown):x is ResourceOperation{return operations.some(o=>o===x);}
type Common={requestId:string};
type Existing=Common&{resourceId:string;expectedVersion:string};
type TestFields={topicId:string;number:number;questions:number;startPage:number|null;endPage:number|null;evidence:string|null};
export type ResourceTargetKind='CLASS'|'STUDENT'|'TEACHER';
export type SingleResourceMutation=(Common&{operation:'CREATE_RESOURCE';previousId?:string;previousVersion?:string;name:string;publisher:string|null;gradeLevel:number;subjectId:string;totalPages:number;startPage:number;endPage:number})|
 (Existing&{operation:'UPDATE_RESOURCE_LABEL';name:string;publisher:string|null})|
 (Existing&{operation:'CREATE_RESOURCE_UNIT';name:string;code:string})|
 (Existing&{operation:'CREATE_RESOURCE_TOPIC';name:string;unitId:string|null;startPage:number;endPage:number})|
 (Existing&TestFields&{operation:'SAVE_RESOURCE_TEST';testId:string|null;expectedRevision:number|null;state:'DRAFT'|'PUBLISHED'})|
 (Existing&TestFields&{operation:'CORRECT_RESOURCE_TEST';testId:string;expectedRevision:number;state:'PUBLISHED'})|
 (Existing&{operation:'UPDATE_RESOURCE_PAGES';totalPages:number;startPage:number;endPage:number})|
 (Existing&{operation:'SET_RESOURCE_ARCHIVED';archived:boolean})|
 (Existing&{operation:'UPDATE_RESOURCE_UNIT';unitId:string;name:string;code:string})|
 (Existing&{operation:'SET_RESOURCE_UNIT_ARCHIVED';unitId:string;archived:boolean})|
 (Existing&{operation:'UPDATE_RESOURCE_TOPIC';topicId:string;name:string;unitId:string|null;startPage:number;endPage:number})|
 (Existing&{operation:'SET_RESOURCE_TEST_ARCHIVED';testId:string;expectedRevision:number;archived:boolean})|
 (Existing&{operation:'ASSIGN_RESOURCE';kind:ResourceTargetKind;targetId:string})|
 (Existing&{operation:'REVOKE_RESOURCE';kind:ResourceTargetKind;targetId:string;assignmentId:string});
export type ImportRow=Extract<SingleResourceMutation,{operation:'CREATE_RESOURCE'|'CREATE_RESOURCE_UNIT'|'CREATE_RESOURCE_TOPIC'|'SAVE_RESOURCE_TEST'}>;
export type ResourceMutation=SingleResourceMutation|(Common&{operation:'IMPORT_RESOURCE_ROWS';rows:ImportRow[]});
export type ResourceDetail={
 editions?:{id:string;name:string;previous:boolean}[];
 educationLevel:SchoolLevel;resourceId:string;name:string;publisher:string|null;gradeLevel:number;subjectId:string|null;totalPages:number|null;startPage:number|null;endPage:number|null;version:string;archived?:boolean;pendingTaskCount?:number;
 units:{id:string;code:string;name:string;archived?:boolean}[];unitCount:number;
 topics:{id:string;name:string;unitId:string|null;startPage:number;endPage:number}[];topicCount:number;
 tests:{id:string;topicId:string;number:number;questions:number;startPage:number|null;endPage:number|null;state:'DRAFT'|'PUBLISHED'|'ARCHIVED';revision:number;evidence:string|null;used?:boolean}[];testCount:number;
 targets:{kind:ResourceTargetKind;id:string;name:string}[];targetCount:number;
 assignments:{kind:ResourceTargetKind;id:string;targetId:string;name:string}[];assignmentCount:number;
};
function fail():never{throw Error('Invalid resource data');}
function rec(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function text(v:unknown,max=1000){if(typeof v!=='string'||!v.trim()||v.length>max)return fail();return v;}
function optional(v:unknown,max=1000){if(v===null)return null;if(typeof v!=='string'||v.length>max)return fail();return v.trim()||null;}
function integer(v:unknown,min=0,max=100000000){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)return fail();return v;}
function nullableInt(v:unknown,min=0){return v===null?null:integer(v,min);}
function keys(r:Record<string,unknown>,k:string[]){if(Object.keys(r).length!==k.length||Object.keys(r).some(x=>!k.includes(x)))fail();}
function bool(v:unknown){if(typeof v!=='boolean')return fail();return v;}
function uuid(v:unknown){const s=text(v,36).toLowerCase();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s))return fail();return s;}
function version(v:unknown){const s=text(v,64);if(!/^[0-9a-f]{64}$/.test(s))return fail();return s;}
function kind(v:unknown):ResourceTargetKind{if(v==='CLASS'||v==='STUDENT'||v==='TEACHER')return v;return fail();}
function pagePair(v:Record<string,unknown>,optionalPages=false):[number|null,number|null]{
 const lo=optionalPages?nullableInt(v.startPage,1):integer(v.startPage,1),hi=optionalPages?nullableInt(v.endPage,1):integer(v.endPage,1);
 if((lo===null)!==(hi===null)||(lo!==null&&hi!==null&&hi<lo))return fail();return [lo,hi];
}
export function parseResourceDetailInput(v:unknown){const r=rec(v);keys(r,['resourceId']);return {resourceId:text(r.resourceId)};}
export function parseResourceMutation(v:unknown):ResourceMutation{
 const r=rec(v),operation=r.operation,requestId=uuid(r.requestId),root=['requestId','operation'];
 if(operation==='IMPORT_RESOURCE_ROWS'){
  keys(r,[...root,'rows']);
  if(!Array.isArray(r.rows)||r.rows.length<1||r.rows.length>100)return fail();
  const rows=r.rows.map((value):ImportRow=>{
   const x=rec(value);
   if(!['CREATE_RESOURCE','CREATE_RESOURCE_UNIT','CREATE_RESOURCE_TOPIC','SAVE_RESOURCE_TEST'].includes(String(x.operation)))return fail();
   const parsed=parseResourceMutation(x) as ImportRow;
   if(parsed.operation==='SAVE_RESOURCE_TEST'&&(parsed.testId!==null||parsed.expectedRevision!==null))return fail();
   return parsed;
  });
  const first=rows[0];
  if(new Set([requestId,...rows.map(x=>x.requestId)]).size!==rows.length+1||rows.some(x=>x.operation!==first.operation))return fail();
  if(first.operation!=='CREATE_RESOURCE'&&rows.some(x=>x.operation==='CREATE_RESOURCE'||x.resourceId!==first.resourceId||x.expectedVersion!==first.expectedVersion))return fail();
  return {operation,requestId,rows};
 }
 if(operation==='CREATE_RESOURCE'){
  const linked=r.previousId!==undefined;
  keys(r,[...root,...(linked?['previousId','previousVersion']:[]),'name','publisher','gradeLevel','subjectId','totalPages','startPage','endPage']);
  const gradeLevel=integer(r.gradeLevel,5,12),totalPages=integer(r.totalPages,1,10000),startPage=integer(r.startPage,1,totalPages),endPage=integer(r.endPage,startPage,totalPages);
  return {operation,requestId,...(linked?{previousId:text(r.previousId),previousVersion:version(r.previousVersion)}:{}),name:text(r.name,160).trim(),publisher:optional(r.publisher,120),gradeLevel,subjectId:text(r.subjectId),totalPages,startPage,endPage};
 }
 const common={requestId,resourceId:text(r.resourceId),expectedVersion:version(r.expectedVersion)},base=[...root,'resourceId','expectedVersion'];
 if(operation==='UPDATE_RESOURCE_LABEL'){keys(r,[...base,'name','publisher']);return {...common,operation,name:text(r.name,160).trim(),publisher:optional(r.publisher,120)};}
 if(operation==='UPDATE_RESOURCE_PAGES'){keys(r,[...base,'totalPages','startPage','endPage']);const totalPages=integer(r.totalPages,1,10000),startPage=integer(r.startPage,1,totalPages),endPage=integer(r.endPage,startPage,totalPages);return {...common,operation,totalPages,startPage,endPage};}
 if(operation==='SET_RESOURCE_ARCHIVED'){keys(r,[...base,'archived']);return {...common,operation,archived:bool(r.archived)};}
 if(operation==='SET_RESOURCE_UNIT_ARCHIVED'){keys(r,[...base,'unitId','archived']);return {...common,operation,unitId:uuid(r.unitId),archived:bool(r.archived)};}
 if(operation==='SET_RESOURCE_TEST_ARCHIVED'){keys(r,[...base,'testId','expectedRevision','archived']);return {...common,operation,testId:uuid(r.testId),expectedRevision:integer(r.expectedRevision,1),archived:bool(r.archived)};}
 if(operation==='UPDATE_RESOURCE_UNIT'){keys(r,[...base,'unitId','name','code']);const code=text(r.code,30).trim().toUpperCase();if(!/^[A-Z0-9_-]{1,30}$/.test(code))return fail();return {...common,operation,unitId:uuid(r.unitId),name:text(r.name,120).trim(),code};}
 if(operation==='UPDATE_RESOURCE_TOPIC'){keys(r,[...base,'topicId','name','unitId','startPage','endPage']);const [lo,hi]=pagePair(r);return {...common,operation,topicId:text(r.topicId),name:text(r.name,160).trim(),unitId:r.unitId===null?null:uuid(r.unitId),startPage:lo!,endPage:hi!};}
 if(operation==='CREATE_RESOURCE_UNIT'){keys(r,[...base,'name','code']);const code=text(r.code,30).trim().toUpperCase();if(!/^[A-Z0-9_-]{1,30}$/.test(code))return fail();return {...common,operation,name:text(r.name,120).trim(),code};}
 if(operation==='CREATE_RESOURCE_TOPIC'){keys(r,[...base,'name','unitId','startPage','endPage']);const [lo,hi]=pagePair(r);return {...common,operation,name:text(r.name,160).trim(),unitId:r.unitId===null?null:uuid(r.unitId),startPage:lo!,endPage:hi!};}
 if(operation==='SAVE_RESOURCE_TEST'||operation==='CORRECT_RESOURCE_TEST'){
  keys(r,[...base,'testId','expectedRevision','topicId','number','questions','startPage','endPage','state','evidence']);
  const testId=r.testId===null?null:uuid(r.testId),expectedRevision=nullableInt(r.expectedRevision,1),[startPage,endPage]=pagePair(r,true),state=r.state,evidence=optional(r.evidence,500);
  if((testId===null)!==(expectedRevision===null)||(state!=='DRAFT'&&state!=='PUBLISHED')||(state==='PUBLISHED'&&!evidence))return fail();
  const fields={...common,topicId:text(r.topicId),number:integer(r.number,1,100000),questions:integer(r.questions,1,10000),startPage,endPage,evidence};
  if(operation==='CORRECT_RESOURCE_TEST'){if(testId===null||expectedRevision===null||state!=='PUBLISHED')return fail();return {...fields,operation,testId,expectedRevision,state};}
  return {...fields,operation,testId,expectedRevision,state};
 }
 if(operation==='ASSIGN_RESOURCE'){keys(r,[...base,'kind','targetId']);return {...common,operation,kind:kind(r.kind),targetId:text(r.targetId)};}
 if(operation==='REVOKE_RESOURCE'){keys(r,[...base,'kind','targetId','assignmentId']);return {...common,operation,kind:kind(r.kind),targetId:text(r.targetId),assignmentId:text(r.assignmentId)};}
 return fail();
}
function rows<T>(value:unknown,count:number,cap:number,parse:(v:Record<string,unknown>)=>T,key:(t:T)=>string):T[]{
 if(!Array.isArray(value)||value.length!==Math.min(count,cap))return fail();const a=value.map(v=>parse(rec(v)));if(new Set(a.map(key)).size!==a.length)return fail();return a;
}
export function parseResourceDetail(v:unknown,l:SchoolLevel,id:string):ResourceDetail{
 const r=rec(v),gradeLevel=integer(r.gradeLevel,5,12);
 if(r.educationLevel!==l||r.resourceId!==id||schoolLevelForGrade(gradeLevel)!==l)return fail();
 const unitCount=integer(r.unitCount),topicCount=integer(r.topicCount),testCount=integer(r.testCount),targetCount=integer(r.targetCount),assignmentCount=integer(r.assignmentCount);
 const units=rows(r.units,unitCount,500,x=>({id:uuid(x.id),code:text(x.code),name:text(x.name),...(x.archived===undefined?{}:{archived:bool(x.archived)})}),x=>x.id);
 const topics=rows(r.topics,topicCount,1000,x=>({id:text(x.id),name:text(x.name),unitId:x.unitId===null?null:uuid(x.unitId),startPage:integer(x.startPage),endPage:integer(x.endPage)}),x=>x.id);
 const tests=rows<ResourceDetail['tests'][number]>(r.tests,testCount,3000,x=>{
  const state=x.state;if(state!=='DRAFT'&&state!=='PUBLISHED'&&state!=='ARCHIVED')return fail();
  const [startPage,endPage]=pagePair(x,true),topicId=text(x.topicId);
  if(topicCount===topics.length&&!topics.some(t=>t.id===topicId))return fail();
  const evidence=optional(x.evidence,5000);if(state==='PUBLISHED'&&!evidence)return fail();
  return {id:uuid(x.id),topicId,number:integer(x.number,1,100000),questions:integer(x.questions,1,10000),startPage,endPage,state,revision:integer(x.revision,1),evidence,...(x.used===undefined?{}:{used:bool(x.used)})};
 },x=>x.id);
 const targets=rows(r.targets,targetCount,2000,x=>({kind:kind(x.kind),id:text(x.id),name:text(x.name)}),x=>x.kind+':'+x.id);
 const assignments=rows(r.assignments,assignmentCount,2000,x=>({kind:kind(x.kind),id:text(x.id),targetId:text(x.targetId),name:text(x.name)}),x=>x.kind+':'+x.id);
 const editions=r.editions===undefined?[]:rows(r.editions,Array.isArray(r.editions)?r.editions.length:0,1000,x=>({id:text(x.id),name:text(x.name),previous:bool(x.previous)}),x=>x.id);
 return {educationLevel:l,resourceId:id,...(r.editions===undefined?{}:{editions}),name:text(r.name),publisher:optional(r.publisher),gradeLevel,subjectId:optional(r.subjectId),totalPages:nullableInt(r.totalPages),startPage:nullableInt(r.startPage),endPage:nullableInt(r.endPage),version:version(r.version),...(r.archived===undefined?{}:{archived:bool(r.archived)}),...(r.pendingTaskCount===undefined?{}:{pendingTaskCount:integer(r.pendingTaskCount)}),units,unitCount,topics,topicCount,tests,testCount,targets,targetCount,assignments,assignmentCount};
}
