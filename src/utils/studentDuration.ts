import {durationPercent} from './durationDisplay';
import type {StudentPortalSnapshot} from './studentSchoolPortal';
import type {studentStudyPeriods} from './studentStudyPeriods';

type Targets=Pick<StudentPortalSnapshot,'today'|'taskCount'>&{
  tasks:Pick<StudentPortalSnapshot['tasks'][number],'id'|'taskDate'|'targetMinutes'>[];
};
type Window=Pick<ReturnType<typeof studentStudyPeriods>['day'],'start'|'minutes'|'partial'>&{records?:{minutesMissing?:boolean}[]};

export function studentDuration({tasks,taskCount,today}:Targets,period:Window){
  // Tasks arrive newest first. A cutoff on the first day can split that day's assignments.
  const oldest=tasks[tasks.length-1]?.taskDate;
  const partialTarget=taskCount>tasks.length&&(!oldest||oldest>=period.start);
  const targets=new Map<string,number>();
  for(const task of tasks){
    if(task.taskDate>=period.start&&task.taskDate<=today&&task.targetMinutes!=null&&task.targetMinutes>0){
      targets.set(task.id,task.targetMinutes);
    }
  }
  const target=Array.from(targets.values()).reduce((sum,n)=>sum+n,0);
  const actual=period.minutes;
  // Never round an unfinished goal up to 100%. Keep extra minutes visible separately.
  const percent=durationPercent(target,actual,partialTarget||period.partial||Boolean(period.records?.some(r=>r.minutesMissing))||period.records?.length===0);
  return {target,actual,percent,partialTarget,partialActual:period.partial};
}
