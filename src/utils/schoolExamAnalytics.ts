import {pointKeysFor,validDocumentPoint,lgsSessionNets,examScoreIssues,parseExamSnapshot,YKS_SECTIONS,type ExamResult,type ExamType} from './teacherSchoolExams.js';
import {LGS_EXAM_SUBJECTS} from './examResultMetrics.js';
import {getExamSubjectKey} from './examResultSubjects.js';
import type {SchoolLevel} from './schoolLevelScope.js';
export const ANALYTICS_CAP=2000;
export type ExamAnalyticsFilter={examType:ExamType;from:string;to:string;classId:string|null;privateOnly:boolean};
export {pointKeysFor};
export type ExamAnalyticsRow={invalidPoints?:boolean;points?:Record<string,number>;revision?:string;studentId:string;name:string;classId:string|null;className:string|null;result:ExamResult};
export type AnalyticsClass={gradeLevel?:number;id:string|null;name:string;studentCount:number};
export type ExamAnalyticsSnapshot={educationLevel:SchoolLevel;filter:ExamAnalyticsFilter;classCount:number;classes:AnalyticsClass[];cohortCount:number;resultCount:number;invalidCount:number;rows:ExamAnalyticsRow[]};
function fail():never{throw Error('Invalid exam analytics');}
function obj(v:unknown){if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function str(v:unknown){if(typeof v!=='string'||!v.trim()||v.length>1000)return fail();return v;}
function nullable(v:unknown){return v===null?null:str(v);}
function int(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail();return v;}
function day(v:unknown){const s=str(v),t=Date.parse(s+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s||s<'2000-01-01'||s>'2100-01-01')return fail();return s;}
export function parseExamAnalyticsFilter(v:unknown,level:SchoolLevel):ExamAnalyticsFilter{
 const r=obj(v);if(Object.keys(r).length!==5||!['examType','from','to','classId','privateOnly'].every(k=>Object.hasOwn(r,k)))return fail();
 const examType=r.examType;
 if(level==='MIDDLE_SCHOOL'?examType!=='LGS':examType!=='TYT'&&examType!=='AYT'&&examType!=='YDT')return fail();
 const from=day(r.from),to=day(r.to),classId=nullable(r.classId),privateOnly=r.privateOnly;
 if(typeof privateOnly!=='boolean'||privateOnly&&classId!==null||to<from||Date.parse(to)-Date.parse(from)>366*86400000)return fail();
 return {examType:examType as ExamType,from,to,classId,privateOnly};
}
export function parseExamAnalyticsSnapshot(v:unknown,level:SchoolLevel,filter:ExamAnalyticsFilter,source:'database'|'api'='database'):ExamAnalyticsSnapshot{
 const r=obj(v);if(r.educationLevel!==level||JSON.stringify(parseExamAnalyticsFilter(r.filter,level))!==JSON.stringify(filter))return fail();
 const classCount=int(r.classCount),cohortCount=int(r.cohortCount),resultCount=int(r.resultCount),alreadyInvalid=r.invalidCount===undefined?0:int(r.invalidCount);
 if(alreadyInvalid>resultCount||resultCount>ANALYTICS_CAP&&alreadyInvalid!==0)return fail();
 if(!Array.isArray(r.classes)||r.classes.length!==Math.min(classCount,500)||!Array.isArray(r.rows)||r.rows.length!==(resultCount>ANALYTICS_CAP?0:resultCount-alreadyInvalid))return fail();
 const classes:AnalyticsClass[]=r.classes.map(x=>{const c=obj(x);const studentCount=int(c.studentCount);if(!studentCount)return fail();
  const gradeLevel=c.gradeLevel==null?undefined:int(c.gradeLevel);
  if(gradeLevel!==undefined&&(c.id===null||(level==='MIDDLE_SCHOOL'?(gradeLevel<5||gradeLevel>8):(gradeLevel<9||gradeLevel>12))))return fail();
  return {id:nullable(c.id),name:str(c.name),studentCount,...(gradeLevel===undefined?{}:{gradeLevel})};});
 if(new Set(classes.map(c=>c.id)).size!==classes.length)return fail();
 if(classCount===classes.length){
  const count=classes.filter(c=>filter.privateOnly?c.id===null:filter.classId===null||c.id===filter.classId).reduce((n,c)=>n+c.studentCount,0);
  if(count!==cohortCount||filter.classId!==null&&!classes.some(c=>c.id===filter.classId))return fail();
 }
 const ids=new Set<string>(),pupils=new Map<string,string>();let invalidCount=alreadyInvalid;const rows:ExamAnalyticsRow[]=[];
 for(const x of r.rows){
  const row=obj(x),studentId=str(row.studentId),name=str(row.name),classId=nullable(row.classId),className=nullable(row.className),result=obj(row.result);
  const resultId=str(result.id),date=day(result.examDate);
  if(ids.has(resultId)||result.examType!==filter.examType||date<filter.from||date>filter.to||filter.classId!==null&&classId!==filter.classId||filter.privateOnly&&classId!==null||(classId===null)!==(className===null))return fail();
  if(classCount===classes.length&&!classes.some(c=>c.id===classId&&(classId===null||c.name===className)))return fail();
  const identity=JSON.stringify([name,classId,className]);if(pupils.has(studentId)&&pupils.get(studentId)!==identity)return fail();pupils.set(studentId,identity);ids.add(resultId);
  // Historic malformed score rows are excluded, never treated as zero.
  try{const parsed=parseExamSnapshot({educationLevel:level,studentId,resultCount:1,results:[result]},level,studentId).results[0];const points:Record<string,number>={};
   // SQL nests document metadata in result. The API returns it alongside result.
   const meta=source==='api'?row:result;
   const allowed=pointKeysFor(filter.examType);
   let invalidPoints=source==='api'&&row.invalidPoints===true;
   if(meta.points!==undefined){
    if(!meta.points||typeof meta.points!=='object'||Array.isArray(meta.points))invalidPoints=true;
    else for(const [k,v] of Object.entries(meta.points)){
     if(!allowed.includes(k)||!validDocumentPoint(v)){
      invalidPoints=true;
      continue;
     }
     points[k]=v;
    }
   }
   rows.push({studentId,name,classId,className,result:parsed,...(invalidPoints?{invalidPoints}:{}),
    ...(typeof meta.revision==='string'?{revision:meta.revision,points}:{})});}
  catch{invalidCount++;}
 }
 if(pupils.size>cohortCount)return fail();
 return {educationLevel:level,filter,classCount,classes,cohortCount,resultCount,invalidCount,rows};
}
export type ComparableScore={key:string;label:string;questions:number;correct:number;incorrect:number;net:number};
export type ComparableResult={signature:string;label:string;full:boolean;questions:number;net:number;scores:ComparableScore[]};
/** Compare only identical recorded subject sets AND question counts; never infer omitted tests as zero. */
export function comparableResult(r:ExamResult):ComparableResult|null{
 if(examScoreIssues(r.examType,r.scores).length)return null;
 const sections=r.examType==='LGS'?LGS_EXAM_SUBJECTS.map(s=>({key:s.key,label:s.label,questions:s.questionCount})):YKS_SECTIONS[r.examType];
 const scores:ComparableScore[]=[];
 for(const s of r.scores){
  const key=r.examType==='LGS'?getExamSubjectKey('',s.section):s.section;
  const section=sections.find(y=>y.key===key);
  if(!section||scores.some(y=>y.key===key)||s.questionCount===null||!Number.isSafeInteger(s.questionCount)||s.questionCount<1||s.correct+s.incorrect>s.questionCount)return null;
  scores.push({key:section.key,label:section.label,questions:s.questionCount,correct:s.correct,incorrect:s.incorrect,net:s.correct-s.incorrect/(r.examType==='LGS'?3:4)});
 }
 if(!scores.length)return null;
 scores.sort((a,b)=>sections.findIndex(s=>s.key===a.key)-sections.findIndex(s=>s.key===b.key));
 const full=scores.length===sections.length&&scores.every(s=>sections.find(y=>y.key===s.key)?.questions===s.questions);
 const questions=scores.reduce((n,s)=>n+s.questions,0);
 return {signature:JSON.stringify(scores.map(s=>[s.key,s.questions])),label:full?r.examType+' · tüm testler':r.examType+' · '+scores.map(s=>s.label+' ('+s.questions+')').join(' + '),full,questions,net:scores.reduce((n,s)=>n+s.net,0),scores};
}
export const rounded=(n:number)=>Math.round(n*100)/100;
export type ComparisonRow=ExamAnalyticsRow&{metrics:ComparableResult};
export function compareGroups(rows:ExamAnalyticsRow[]){
 const groups=new Map<string,{signature:string;label:string;full:boolean;questions:number;rows:ComparisonRow[]}>();let excluded=0;
 for(const row of rows){const m=comparableResult(row.result);if(!m){excluded++;continue;}const key=row.result.examType+':'+m.signature;
  let g=groups.get(key);if(!g){g={signature:key,label:m.label,full:m.full,questions:m.questions,rows:[]};groups.set(key,g);}g.rows.push({...row,metrics:m});
 }
 return {groups:[...groups.values()].sort((a,b)=>Number(b.full)-Number(a.full)||b.rows.length-a.rows.length||a.label.localeCompare(b.label,'tr')),excluded};
}
const average=(v:number[])=>v.length?rounded(v.reduce((n,x)=>n+x,0)/v.length):null;
export function summarizeComparison(rows:ComparisonRow[]){
 const classMap=new Map<string|null,ComparisonRow[]>(),studentMap=new Map<string,ComparisonRow[]>(),subjects=new Map<string,ComparableScore[]>(),dates=new Map<string,ComparisonRow[]>();
 for(const row of rows){
  const add=<K,V>(m:Map<K,V[]>,k:K,v:V)=>{const list=m.get(k)??[];list.push(v);m.set(k,list);};
  add(classMap,row.classId,row);add(studentMap,row.studentId,row);add(dates,row.result.examDate,row);
  for(const s of row.metrics.scores)add(subjects,s.key,s);
 }
 const summary=(a:ComparisonRow[])=>({attempts:a.length,students:new Set(a.map(r=>r.studentId)).size,averageNet:a[0]?.result.examType==='LGS'?lgsSessionNets(a.map(r=>r.result.scores))?.total??null:average(a.map(r=>r.metrics.net))});
 return {total:summary(rows),
  classes:[...classMap].map(([id,a])=>({id,name:a[0].className??'Bireysel',...summary(a)})).sort((a,b)=>a.name.localeCompare(b.name,'tr')),
  students:[...studentMap].map(([id,a])=>({id,name:a[0].name,className:a[0].className??'Bireysel',...summary(a)})).sort((a,b)=>a.name.localeCompare(b.name,'tr')),
  subjects:[...subjects].map(([key,a])=>({key,label:a[0].label,questions:a[0].questions,attempts:a.length,averageNet:average(a.map(s=>s.net)),averageCorrect:average(a.map(s=>s.correct)),averageIncorrect:average(a.map(s=>s.incorrect)),averageBlank:average(a.map(s=>s.questions-s.correct-s.incorrect))})),
  dates:[...dates].map(([date,a])=>({date,...summary(a)})).sort((a,b)=>a.date.localeCompare(b.date))};
}
export function individualExamGroups(results:ExamResult[]){
 return compareGroups(results.map(result=>({studentId:'self',name:'',classId:null,className:null,result})));
}

/** Use the same eligible pupils as the net table. Recompute places after excluding missing points. */
export function rankDocumentPoints(eligible:ReturnType<typeof rankSitting>,key:string){
 const entries=eligible.flatMap(({row,net})=>{
  const points=row.points?.[key];
  return pointKeysFor(row.result.examType).includes(key)&&validDocumentPoint(points)?[{row,points,net}]:[];
 });
 entries.sort((a,b)=>b.points-a.points||a.row.name.localeCompare(b.row.name,'tr'));
 let rank=0;
 return entries.map((entry,index)=>{
  if(index===0||entry.points!==entries[index-1].points)rank=index+1;
  return {...entry,rank};
 });
}

/** Within one comparable group, rank only unique pupils in one sitting. */
export function rankSitting(rows:ComparisonRow[]){
 const counts=new Map<string,number>();
 for(const row of rows)counts.set(row.studentId,(counts.get(row.studentId)??0)+1);
 const units=(r:ComparisonRow)=>r.metrics.scores.reduce((n,x)=>n+x.correct*(r.result.examType==='LGS'?3:4)-x.incorrect,0);
 const unique=rows.filter(r=>counts.get(r.studentId)===1)
  .sort((a,b)=>units(b)-units(a)||a.name.localeCompare(b.name,'tr'));
 let rank=0;
 return unique.map((row,index)=>{
  if(index===0||units(row)!==units(unique[index-1]))rank=index+1;
  return {row,rank,net:rounded(row.metrics.net),rate:rounded(100*row.metrics.net/row.metrics.questions)};
 });
}

// The caller supplies one student and one comparison group (type, sections and counts).
export function dailyExamProgress(rows: ComparisonRow[]) {
  const byDate = new Map<string, ComparisonRow[]>();
  for (const row of rows) {
    const date = row.result.examDate;
    const day = byDate.get(date) ?? [];
    day.push(row);
    byDate.set(date, day);
  }
  const days = [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, day]) => {
    const mean = (value: (row: ComparisonRow) => number) =>
      day.reduce((sum, row) => sum + value(row), 0) / day.length;
    // comparableResult sorts scores in the same section order within each group.
    const scores = day[0].metrics.scores.map(({key, label}, index) => ({
      key, label, net: mean(row => row.metrics.scores[index].net),
    }));
    return {date, label: day.length + ' kayıt', net: mean(row => row.metrics.net), scores};
  });
  const latest = days[days.length - 1];
  const previous = days[days.length - 2];
  return {
    days,
    fromFirst: previous ? rounded(latest.net - days[0].net) : null,
    fromPrevious: previous ? rounded(latest.net - previous.net) : null,
  };
}

// One authorized, comparable sitting. Only unique participants enter any denominator.
export function sittingBreakdown(attempts: ComparisonRow[], classes: AnalyticsClass[]) {
  const ranking = rankSitting(attempts);
  const gradeByClass = new Map(classes.map(c => [c.id, c.gradeLevel]));
  const grades = new Map<number, ComparisonRow[]>();
  const sections = new Map<string, ComparisonRow[]>();
  const add = <K>(map: Map<K, ComparisonRow[]>, key: K, row: ComparisonRow) => {
    const members = map.get(key) ?? [];
    members.push(row);
    map.set(key, members);
  };
  const missingGrade = ranking.some(({row}) => row.classId !== null && !gradeByClass.get(row.classId));
  for (const {row} of ranking) {
    if (row.classId === null) continue;
    add(sections, row.classId, row);
    const grade = gradeByClass.get(row.classId);
    if (grade && !missingGrade) add(grades, grade, row);
  }
  const summarize = (rows: ComparisonRow[]) => ({
    participants: rows.length, averageNet: average(rows.map(row => row.metrics.net)),
  });
  const ranks = (groups: Iterable<ComparisonRow[]>) => {
    const result = new Map<string, number>();
    for (const members of groups) {
      for (const {row, rank} of rankSitting(members)) result.set(row.studentId, rank);
    }
    return result;
  };
  const sectionRank = ranks(sections.values()), gradeRank = ranks(grades.values());
  return {
    missingGrade,
    total: summarize(ranking.map(entry => entry.row)),
    grades: [...grades].sort(([a],[b])=>a-b).map(([grade, rows])=>({grade,...summarize(rows)})),
    sections: [...sections].map(([id, rows])=>({id,name:rows[0].className,grade:gradeByClass.get(id),...summarize(rows)}))
      .sort((a,b)=>(a.name??'').localeCompare(b.name??'','tr')),
    ranking: ranking.map(entry => ({...entry, sectionRank: sectionRank.get(entry.row.studentId) ?? null,
      gradeRank: gradeRank.get(entry.row.studentId) ?? null})),
  };
}
