export type ExamStudentIdentity={
 id:string;name:string;className?:string|null;gradeLevel?:number|null;studentNumber?:string|null;
};
export type ExamStudentOption={id:string;name:string;label:string;ambiguous:boolean};

const normalize=(value:string)=>value.normalize('NFC').trim().toLocaleLowerCase('tr-TR').normalize('NFD')
 .replace(/\p{Diacritic}/gu,'').replace(/ı/g,'i').replace(/[^\p{L}\p{N}]+/gu,' ').trim();

export function maskExamSchoolNumber(number:string|null|undefined):string|undefined{
 const chars=Array.from(number?.trim()??'');
 // Never reveal a complete number, including one-character school numbers.
 return chars.length>1?'••'+chars.slice(-Math.min(2,chars.length-1)).join(''):undefined;
}

export function buildExamStudentOptions(students:readonly ExamStudentIdentity[]):ExamStudentOption[]{
 const rows=students.map(student=>{
  const name=student.name.trim(),className=student.className?.trim()??'';
  const grade=typeof student.gradeLevel==='number'&&Number.isInteger(student.gradeLevel)&&student.gradeLevel>=1&&student.gradeLevel<=12?student.gradeLevel:null;
  const hasClass=!!className&&grade!==null;
  const nameKey=normalize(name);
  const classKey=hasClass?JSON.stringify([grade,normalize(className)]):'';
  return {student,name,nameKey,classKey,context:hasClass?`${grade}. sınıf · ${className}`:'Sınıf/şube doğrulanamadı'};
 });
 const names=new Map<string,number>(),groups=new Map<string,number>();
 const key=(row:typeof rows[number])=>JSON.stringify([row.nameKey,row.classKey]);
 for(const row of rows){
  names.set(row.nameKey,(names.get(row.nameKey)??0)+1);
  groups.set(key(row),(groups.get(key(row))??0)+1);
 }
 const labelled=rows.map(row=>{
  const needsMask=(groups.get(key(row))??0)>1||(!row.classKey&&(names.get(row.nameKey)??0)>1);
  const mask=needsMask?maskExamSchoolNumber(row.student.studentNumber):undefined;
  return {...row,mask,needsMask,identity:JSON.stringify([row.nameKey,row.classKey,mask??''])};
 });
 const identities=new Map<string,number>();
 for(const row of labelled)identities.set(row.identity,(identities.get(row.identity)??0)+1);
 return labelled.map(row=>{
  const ambiguous=(row.needsMask&&!row.mask)||(identities.get(row.identity)??0)>1;
  return {id:row.student.id,name:row.name,label:row.name+' · '+row.context
   +(row.mask?' · Okul no: '+row.mask:'')+(ambiguous?' · Ayrıştırılamadı':''),ambiguous};
 }).sort((a,b)=>a.label.localeCompare(b.label,'tr')||a.id.localeCompare(b.id));
}

export function parseExamStudentOptions(value:unknown):ExamStudentOption[]{
 if(!Array.isArray(value))throw Error('Geçersiz öğrenci listesi.');
 const ids=new Set<string>();
 return value.map(raw=>{
  if(!raw||typeof raw!=='object'||typeof raw.id!=='string'||!raw.id.trim()||ids.has(raw.id)
   ||typeof raw.name!=='string'||!raw.name.trim()||typeof raw.label!=='string'||!raw.label.trim()
   ||typeof raw.ambiguous!=='boolean')throw Error('Öğrenci eşleştirme listesi doğrulanamadı.');
  ids.add(raw.id);
  return {id:raw.id,name:raw.name,label:raw.label,ambiguous:raw.ambiguous};
 });
}

export function selectableExamStudent(options:readonly ExamStudentOption[],id:string|undefined):ExamStudentOption|undefined{
 return id?options.find(option=>option.id===id&&!option.ambiguous):undefined;
}
