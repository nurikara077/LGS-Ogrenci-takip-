import {addCalendarDays,schoolMonday,type ReportSnapshot} from './teacherSchoolLearning';
import type {StudentPortalSnapshot} from './studentSchoolPortal';
import type {studentStudyPeriods} from './studentStudyPeriods';

export function weeklyQuestions(target:number,actual:number,partialTarget=false,partialActual=false){
 const percent=target>0&&!partialTarget&&!partialActual?Math.min(100,Math.floor(actual*100/target)):null;
 return {target,actual,partialTarget,partialActual,percent};
}

export function studentWeeklyQuestions(data:{taskCount:number;tasks:Pick<StudentPortalSnapshot['tasks'][number],'id'|'taskDate'|'targetQuestions'>[]},week:ReturnType<typeof studentStudyPeriods>['week']){
 const end=addCalendarDays(week.start,6);
 const targets=new Map<string,number>();
 for(const t of data.tasks){
  if(t.taskDate>=week.start&&t.taskDate<=end&&t.targetQuestions!=null&&t.targetQuestions>0)targets.set(t.id,t.targetQuestions);
 }
 const oldest=data.tasks[data.tasks.length-1]?.taskDate;
 const partial=data.taskCount>data.tasks.length&&(!oldest||oldest>=week.start);
 return weeklyQuestions([...targets.values()].reduce((a,b)=>a+b,0),week.questions,partial,week.partial);
}

export function teacherWeeklyQuestions(report:ReportSnapshot,today:string){
 if(report.period!=='WEEKLY'||!report.studentId||report.startDate!==schoolMonday(today))throw Error('Unexpected weekly report');
 // The service aggregates all rows, but sends only the latest 300 records.
 const future=report.studyRecords.filter(r=>r.date>today);
 const actual=report.totals.questions-future.reduce((sum,r)=>sum+r.questions,0);
 if(actual<0)throw Error('Inconsistent weekly question count');
 const unknown=report.totals.studyCount>report.studyRecords.length&&future.length===report.studyRecords.length;
 return weeklyQuestions(report.totals.targetQuestions,unknown?0:actual,false,unknown);
}
