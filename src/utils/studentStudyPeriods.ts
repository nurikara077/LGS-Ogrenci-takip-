import {recordedDuration} from './durationDisplay';
import type {StudentPortalSnapshot} from './studentSchoolPortal';
import {schoolMonday} from './teacherSchoolLearning';

type History=Pick<StudentPortalSnapshot,'today'|'study'|'studyCount'>;

// Portal dates are validated school calendar days. Each window ends today,
// including weeks that start in a different month or academic year.
export function studentStudyPeriods({today,study,studyCount}:History){
  const year=Number(today.slice(0,4))-(today.slice(5)<'09-01'?1:0);
  const oldest=study[study.length-1]?.date;
  const unique=new Map<string,History['study'][number]>();
  for(const row of study){
    if(row.date<=today&&!unique.has(row.id))unique.set(row.id,row);
  }
  const rows=Array.from(unique.values());
  function period(start:string){
    const records=rows.filter(row=>row.date>=start);
    return {
      start,records,
      questions:records.reduce((n,row)=>n+row.questions,0),
      minutes:records.reduce((n,row)=>n+row.minutes,0),
      partial:studyCount>study.length&&(!oldest||oldest>=start),
    };
  }
  const day=period(today);
  const prefix=day.partial?'Son '+study.length+' kayıtta bugün':'Bugün';
  return {
    year,day,week:period(schoolMonday(today)),month:period(today.slice(0,7)+'-01'),
    schoolYear:period(year+'-09-01'),
    dailyLabel:prefix+' · '+day.records.length+' çalışma · '+(day.records.length?recordedDuration(day.minutes,day.records):'0 dk')+' · '+day.questions+' soru',
  };
}
