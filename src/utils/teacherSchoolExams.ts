import {optionalHeader,parseDelimitedRows} from './delimitedImport.js';
import {LGS_EXAM_SUBJECTS} from './examResultMetrics.js';
import {getExamSubjectKey} from './examResultSubjects.js';
import type {SchoolLevel} from './schoolLevelScope.js';
export type YksType='TYT'|'AYT'|'YDT';
export type ExamType='LGS'|YksType;
export const YKS_SECTIONS:Record<YksType,{key:string;label:string;questions:number}[]>={
 TYT:[{key:'TURKISH',label:'Türkçe',questions:40},{key:'SOCIAL',label:'Sosyal Bilimler',questions:20},{key:'MATH',label:'Temel Matematik',questions:40},{key:'SCIENCE',label:'Fen Bilimleri',questions:20}],
 AYT:[{key:'LITERATURE_SOCIAL1',label:'Edebiyat–Sosyal 1',questions:40},{key:'SOCIAL2',label:'Sosyal Bilimler 2',questions:40},{key:'MATH',label:'Matematik',questions:40},{key:'SCIENCE',label:'Fen Bilimleri',questions:40}],
 YDT:[{key:'LANGUAGE',label:'Yabancı Dil',questions:80}]
};
export type ExamScore={section:string;correct:number;incorrect:number;questionCount:number|null};
export function validDocumentPoint(value:unknown):value is number {
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=500&&Number(value.toFixed(5))===value;
}
export const pointKeysFor=(type:ExamType):string[]=>type==='AYT'?['SAY','EA','SÖZ']:[type==='YDT'?'DİL':type];
function readYksPoints(type:YksType,raw:unknown):Record<string,number> {
 const points:Record<string,number>={};
 if(raw && typeof raw==='object' && !Array.isArray(raw)){
  for(const key of pointKeysFor(type)){
   const value=(raw as Record<string,unknown>)[key];
   if(validDocumentPoint(value))points[key]=value;
  }
 }
 return points;
}
export type ExamResult={yksPoints?:Record<string,number>;lgsPoint?:number;id:string;examType:ExamType;title:string;examDate:string;scores:ExamScore[]};
export type ExamSnapshot={incompleteTytCount?:number;educationLevel:SchoolLevel;studentId:string;resultCount:number;results:ExamResult[]};
export type ExamStudent={id:string;name:string;studentNumber:string|null;className:string|null};
export type ExamRoster={educationLevel:'HIGH_SCHOOL';studentCount:number;students:ExamStudent[]};
export type YksScore={section:string;correct:number;incorrect:number};
export type YksRow={studentId:string;expectedName:string;expectedNumber:string|null;scores:YksScore[]};
export type YksFileSource={kind:'PDF';sha256:string}|{kind:'EXCEL'|'CSV'|'TSV'|'TXT'};
export type YksCreate={fileSource?:YksFileSource;requestId:string;examType:YksType;title:string;examDate:string;rows:YksRow[]};
const fail=()=>{throw new Error('Invalid exam preview');};
function rec(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))return fail();return v as Record<string,unknown>;}
function str(v:unknown){if(typeof v!=='string'||!v.trim()||v.length>1000)return fail();return v;}
function optional(v:unknown){if(v===null)return null;return typeof v==='string'&&v.length<=1000?v:fail();}
function int(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail();return v;}
function date(v:unknown){const s=str(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return fail();const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==s)return fail();return s;}
function keys(r:Record<string,unknown>,k:string[]){if(Object.keys(r).length!==k.length||Object.keys(r).some(x=>!k.includes(x)))return fail();}
function array<T>(v:unknown,max:number,parse:(x:Record<string,unknown>)=>T,id:(x:T)=>string):T[]{
 if(!Array.isArray(v)||v.length>max)return fail();const a=v.map(x=>parse(rec(x)));if(new Set(a.map(id)).size!==a.length)return fail();return a;
}
function examType(v:unknown):YksType{if(v==='TYT'||v==='AYT'||v==='YDT')return v;return fail();}
export function parseExamPreviewInput(v:unknown){const r=rec(v);keys(r,['studentId']);return {studentId:str(r.studentId)};}
export function parseExamSnapshot(v:unknown,l:SchoolLevel,studentId:string,studentView=false):ExamSnapshot{
 const r=rec(v);if(r.educationLevel!==l||r.studentId!==studentId)return fail();
 const resultCount=int(r.resultCount),results=array(r.results,200,x=>{
  const type=l==='MIDDLE_SCHOOL'?(x.examType==='LGS'?'LGS':fail()):examType(x.examType);
  const scores=array(x.scores,30,y=>{
   const section=str(y.section),correct=int(y.correct),incorrect=int(y.incorrect);
   let questionCount=y.questionCount===null?null:int(y.questionCount);
   if(type==='LGS'&&questionCount===null){
    const known=LGS_EXAM_SUBJECTS.find(s=>s.key===getExamSubjectKey('',section))?.questionCount;
    if(known!==undefined&&correct+incorrect<=known)questionCount=known;
   }
   // Preserve historical LGS rows for review without blocking other results.
   if(type!=='LGS'&&questionCount!==null&&(questionCount<1||correct+incorrect>questionCount))return fail();
   if(type!=='LGS'&&questionCount!==YKS_SECTIONS[type].find(s=>s.key===section)?.questions)return fail();
   return {section,correct,incorrect,questionCount};
  },y=>y.section);
  if(type==='TYT' ? (!studentView && scores.length!==4) : (!scores.length || (type==='YDT' && scores.length!==1)))return fail();
  return {id:str(x.id),examType:type as ExamType,title:str(x.title),examDate:date(x.examDate),scores,
    ...(type!=='LGS'&&x.yksPoints!=null?{yksPoints:readYksPoints(type,x.yksPoints)}:{}),
    ...(type==='LGS'&&validDocumentPoint(x.lgsPoint)&&!lgsIssues(scores).length?{lgsPoint:x.lgsPoint}:{})};
 },x=>x.id);
 // The API and browser both validate this snapshot. Count rows already omitted by the API.
 const omitted=studentView && l==='HIGH_SCHOOL' && r.incompleteTytCount!==undefined ? int(r.incompleteTytCount) : 0;
 if(results.length+omitted!==Math.min(resultCount,200))return fail();
 const visible=studentView ? results.filter(row=>row.examType!=='TYT'||row.scores.length===4) : results;
 const incompleteTytCount=omitted+results.length-visible.length;
 return {educationLevel:l,studentId,resultCount,results:visible,...(incompleteTytCount?{incompleteTytCount}:{})};
}
export function parseExamRoster(v:unknown):ExamRoster{
 const r=rec(v);if(r.educationLevel!=='HIGH_SCHOOL')return fail();
 const students=array(r.students,1000,x=>({id:str(x.id),name:str(x.name),studentNumber:optional(x.studentNumber),className:optional(x.className)}),x=>x.id),studentCount=int(r.studentCount);
 if(students.length!==Math.min(studentCount,1000))return fail();
 return {educationLevel:'HIGH_SCHOOL',studentCount,students};
}
export function parseYksCreate(v:unknown):YksCreate{
 const r=rec(v);
 keys(r,['requestId','examType','title','examDate','rows',...('fileSource' in r?['fileSource']:[])]);
 let fileSource:YksFileSource|undefined;
 if('fileSource' in r){
  const source=rec(r.fileSource),kind=source.kind;
  if(kind==='PDF'){
   keys(source,['kind','sha256']);
   if(typeof source.sha256!=='string'||!/^[0-9a-f]{64}$/.test(source.sha256))return fail();
   fileSource={kind,sha256:source.sha256};
  }else{
   keys(source,['kind']);
   if(kind!=='EXCEL'&&kind!=='CSV'&&kind!=='TSV'&&kind!=='TXT')return fail();
   fileSource={kind};
  }
 }
 const requestId=str(r.requestId).toLowerCase(),type=examType(r.examType),title=str(r.title).trim(),examDate=date(r.examDate);
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(requestId)||title.length>120||examDate<'2000-01-01'||examDate>'2100-01-01')return fail();
 const rows=array(r.rows,100,x=>{
  keys(x,['studentId','expectedName','expectedNumber','scores']);
  const scores=array(x.scores,4,y=>{
   keys(y,['section','correct','incorrect']);const section=str(y.section),correct=int(y.correct),incorrect=int(y.incorrect),max=YKS_SECTIONS[type].find(s=>s.key===section)?.questions;
   if(max===undefined||correct+incorrect>max)return fail();return {section,correct,incorrect};
  },s=>s.section).sort((a,b)=>a.section.localeCompare(b.section));
  if(!scores.length||(type==='TYT'&&scores.length!==4)||(type==='YDT'&&scores.length!==1))return fail();
  return {studentId:str(x.studentId),expectedName:str(x.expectedName),expectedNumber:optional(x.expectedNumber),scores};
 },x=>x.studentId).sort((a,b)=>a.studentId.localeCompare(b.studentId));
 if(!rows.length)return fail();return {requestId,examType:type,title,examDate,rows,...(fileSource?{fileSource}:{})};
}
export function parseYksCreateResult(v:unknown,p:YksCreate){const r=rec(v);if(r.educationLevel!=='HIGH_SCHOOL'||r.requestId!==p.requestId||r.createdCount!==p.rows.length||typeof r.replayed!=='boolean')return fail();return {educationLevel:'HIGH_SCHOOL' as const,requestId:p.requestId,createdCount:p.rows.length,replayed:r.replayed};}
export function examSectionLabel(type:ExamType,section:string){return type==='LGS'?section:YKS_SECTIONS[type].find(x=>x.key===section)?.label??section;}
export function examNet(type:ExamType,correct:number,incorrect:number){return Math.round((correct-incorrect/(type==='LGS'?3:4))*100)/100;}
type ScoreInput = YksScore & {questionCount?: number | null};

export function lgsIssues(scores: ScoreInput[]): string[] {
  const seen = new Set<string>();
  const issues: string[] = [];
  for (const {section, correct, incorrect, questionCount} of scores) {
    const key = getExamSubjectKey('', section);
    const maximum = LGS_EXAM_SUBJECTS.find(s => s.key === key)?.questionCount;
    if (!key || !maximum) {
      issues.push(section + ' · LGS dersi doğrulanamadı');
      continue;
    }
    if (seen.has(key)) issues.push(section + ' · Ders tekrarlanmış');
    seen.add(key);
    const count = questionCount ?? maximum;
    if (!Number.isSafeInteger(count) || count < 1 || count > maximum) {
      issues.push(`${section} · Soru sayısı 1–${maximum} arasında olmalı`);
    } else if (![correct, incorrect].every(n => Number.isSafeInteger(n) && n >= 0) || correct + incorrect > count) {
      issues.push(`${section} · ${correct} doğru + ${incorrect} yanlış, sınır ${count} soru`);
    }
  }
  return issues;
}

// A comparison group has the same subjects and question counts for each attempt.
// Keep thirds as integers until the final division, including for group averages.
export function lgsSessionNets(attempts: ScoreInput[][]) {
  if (!attempts.length || attempts.some(scores => !scores.length || lgsIssues(scores).length)) return null;
  const units = {verbal: 0, numeric: 0};
  const questions = {verbal: 0, numeric: 0};
  for (const scores of attempts) {
    for (const score of scores) {
      const key = getExamSubjectKey('', score.section);
      const subject = LGS_EXAM_SUBJECTS.find(item => item.key === key)!;
      units[subject.session] += 3 * score.correct - score.incorrect;
      questions[subject.session] += score.questionCount ?? subject.questionCount;
    }
  }
  const net = (thirds: number) => Math.round(thirds * 100 / (3 * attempts.length)) / 100;
  return {
    verbal: questions.verbal ? net(units.verbal) : null,
    numeric: questions.numeric ? net(units.numeric) : null,
    total: net(units.verbal + units.numeric),
    verbalQuestions: questions.verbal / attempts.length,
    numericQuestions: questions.numeric / attempts.length,
  };
}

// Import previews omit questionCount. Persisted YKS rows must match the section limit.
export function examScoreIssues(type: ExamType, scores: ScoreInput[]): string[] {
  if (!scores.length) return ['Ders veya test sonucu bulunamadı.'];
  if (type === 'LGS') return lgsIssues(scores);
  const sections = YKS_SECTIONS[type];
  const seen = new Set<string>();
  const issues: string[] = [];
  for (const {section, correct, incorrect, questionCount} of scores) {
    const expected = sections.find(item => item.key === section);
    if (!expected || seen.has(section)) {
      issues.push(section + ' · Tanımsız veya tekrarlanan test');
      continue;
    }
    seen.add(section);
    if ((questionCount !== undefined && questionCount !== expected.questions)
      || ![correct, incorrect].every(n => Number.isSafeInteger(n) && n >= 0)
      || correct + incorrect > expected.questions) {
      issues.push(expected.label + ' · Doğru, yanlış ve soru sayıları kontrol edilmeli.');
    }
  }
  if (type !== 'AYT' && seen.size !== sections.length) issues.push(type + ' testleri eksik.');
  return issues;
}

export function examRecordedNet(result:ExamResult){
 if(result.examType==='LGS') return lgsSessionNets([result.scores])?.total ?? null;
 return examBreakdown(result.examType,result.scores).net;
}
// Exact student number AND displayed name. No surname-only or fuzzy matches.
export function parseYksPastedRows(text:string,type:YksType,students:ExamStudent[]):YksRow[]{
 const sections=YKS_SECTIONS[type];
 const lines=optionalHeader(parseDelimitedRows(text,101),['No','Ad Soyad',...sections.flatMap(s=>[s.label+' D',s.label+' Y'])]);
 if(!lines.length||lines.length>100)return fail();
 const normalize=(x:string)=>x.trim().normalize('NFC').toLocaleLowerCase('tr-TR').replace(/\s+/g,' ');
 const rows=lines.map(cells=>{if(cells.length!==2+sections.length*2||!cells[0]||!cells[1])return fail();
  const matches=students.filter(s=>s.studentNumber!==null&&s.studentNumber.trim()===cells[0]&&normalize(s.name)===normalize(cells[1]));
  if(matches.length!==1)return fail();const student=matches[0];
  const scores=sections.flatMap((s,i)=>{
   const a=cells[2+i*2],b=cells[3+i*2];
   if(type==='AYT'&&!a&&!b)return [];
   if(!/^\d{1,3}$/.test(a)||!/^\d{1,3}$/.test(b)||Number(a)+Number(b)>s.questions)return fail();
   return [{section:s.key,correct:Number(a),incorrect:Number(b)}];
  });
  if(!scores.length)return fail();return {studentId:student.id,expectedName:student.name,expectedNumber:student.studentNumber,scores};
 });
 if(new Set(rows.map(r=>r.studentId)).size!==rows.length)return fail();return rows;
}

/** A missing AYT section is outside the recorded denominator. */
export function examBreakdown(type:ExamType, scores:ScoreInput[]){
 const issues=examScoreIssues(type,scores);
 if(issues.length)return {issues,rows:[],correct:null,incorrect:null,blank:null,net:null};
 const rows=scores.map(score=>{
  const count=type==='LGS'?(score.questionCount??LGS_EXAM_SUBJECTS.find(s=>s.key===getExamSubjectKey('',score.section))?.questionCount):YKS_SECTIONS[type].find(s=>s.key===score.section)?.questions;
  return {...score,label:examSectionLabel(type,score.section),
   blank:count==null?null:count-score.correct-score.incorrect,
   net:examNet(type,score.correct,score.incorrect)};
 });
 const correct=rows.reduce((sum,r)=>sum+r.correct,0);
 const incorrect=rows.reduce((sum,r)=>sum+r.incorrect,0);
 const blank=rows.some(r=>r.blank===null)?null:rows.reduce((sum,r)=>sum+(r.blank??0),0);
 return {issues,rows,correct,incorrect,blank,net:examNet(type,correct,incorrect)};
}
