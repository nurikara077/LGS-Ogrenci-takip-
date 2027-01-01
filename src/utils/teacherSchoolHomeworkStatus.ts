import type {HomeworkRow,HomeworkSnapshot} from './teacherSchoolHomework.js';

export const HOMEWORK_FILTERS=['ALL','WAITING','ACTIVE','OVERDUE','DELIVERED','PENDING','VERIFIED','REJECTED'] as const;
export type HomeworkFilter=typeof HOMEWORK_FILTERS[number];
export type HomeworkCounts=Record<HomeworkFilter,number>;
type State='VERIFIED'|'PENDING'|'REJECTED'|'OPEN';

// The four exclusive buckets match the weekly student-detail completion report.
export function homeworkState(task:HomeworkRow):State{
 if(task.verificationStatus==='VERIFIED')return 'VERIFIED';
 if(task.verificationStatus==='REJECTED')return 'REJECTED';
 if(task.isCompleted||task.status==='COMPLETED'||task.status==='LATE_COMPLETED')return 'PENDING';
 return 'OPEN';
}

export function matchesHomeworkFilter(task:HomeworkRow,filter:HomeworkFilter,today:string):boolean{
 const state=homeworkState(task);
 const waiting=state==='OPEN'||state==='REJECTED';
 switch(filter){
  case 'ALL':return true;
  case 'WAITING':return waiting;
  case 'ACTIVE':return waiting&&task.dueDate>=today;
  case 'OVERDUE':return waiting&&task.dueDate<today;
  case 'DELIVERED':return state==='VERIFIED'||state==='PENDING';
  default:return state===filter;
 }
}

export function countHomeworkRows(tasks:readonly HomeworkRow[],today:string):HomeworkCounts{
 return Object.fromEntries(HOMEWORK_FILTERS.map(filter=>[filter,tasks.filter(task=>matchesHomeworkFilter(task,filter,today)).length])) as HomeworkCounts;
}

export function homeworkStatusLabel(task:HomeworkRow,today:string):string{
 const state=homeworkState(task);
 if(state==='VERIFIED')return 'Onaylandı';
 if(state==='PENDING')return 'Kontrol bekliyor';
 if(state==='REJECTED')return task.dueDate<today?'Reddedildi · Gecikti':'Reddedildi · Yeniden teslim bekliyor';
 return task.dueDate<today?'Gecikti':'Aktif';
}

const normalize=(value:string)=>value.trim().toLocaleLowerCase('tr-TR');
export function homeworkListScope(snapshot:HomeworkSnapshot|null,search:string,filter:HomeworkFilter,today:string){
 const all=snapshot?.tasks??[],packages=snapshot?.packages??[];
 const allById=new Map(all.map(row=>[row.id,row]));
 const titles=new Map(packages.flatMap(p=>p.parts.map(part=>[part.taskId,p.title] as const)));
 const term=normalize(search);
 const searched=all.filter(t=>!term||normalize(`${t.studentName} ${t.subjectName} ${t.title??''} ${t.resourceName??''} ${titles.get(t.id)??''}`).includes(term));
 const counts=countHomeworkRows(searched,today);
 const rows=searched.filter(t=>matchesHomeworkFilter(t,filter,today));
 const ids=new Set(rows.map(row=>row.id));
 // A package is context for its matching task rows, not another counted task.
 // All keeps accessible package cards even if their parts fall outside the 500-row page.
 const packageRows=packages.filter(p=>p.parts.some(part=>ids.has(part.taskId))||
  (filter==='ALL'&&(!term||normalize(`${p.title} ${p.studentName}`).includes(term))));
 return {counts,rows,packageRows,ids,allById};
}
