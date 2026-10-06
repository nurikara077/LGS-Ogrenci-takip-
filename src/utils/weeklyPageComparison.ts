import type {StudyRecord} from '../types';
export function monthWeeks(year: number, month: number) {
  const end = new Date(Date.UTC(year,month,0)).getUTCDate();
  const weeks: {start:string;end:string}[]=[];
  for (let day=1;day<=end;) {
    const weekday=new Date(Date.UTC(year,month-1,day)).getUTCDay();
    const last=Math.min(end,day+(7-weekday)%7);
    const date=(value:number)=>`${year}-${String(month).padStart(2,'0')}-${String(value).padStart(2,'0')}`;
    weeks.push({start:date(day),end:date(last)});day=last+1;
  }
  return weeks;
}
export function weeklyPageComparison(records: StudyRecord[], studentId:string, subjectId:string, year:number) {
  const months=[monthWeeks(year,10),monthWeeks(year,11)];
  const count=(week:{start:string;end:string}|undefined)=>{
    const pages=new Set<string>();
    if (!week) return null;
    for (const record of records) {
      if (record.isDeleted || record.studentId!==studentId || record.subjectId!==subjectId || record.recordDate<week.start || record.recordDate>week.end
        || !record.resourceId || !Number.isSafeInteger(record.completedStartPage) || !Number.isSafeInteger(record.completedEndPage)) continue;
      for(let page=record.completedStartPage!;page<=record.completedEndPage!;page++) pages.add(`${record.resourceId}:${page}`);
    }
    return pages.size;
  };
  return Array.from({length:Math.max(...months.map(month=>month.length))},(_,index)=>({
    week:`${index+1}. hafta`,ekim:count(months[0][index]),kasim:count(months[1][index]),
    ekimDates:months[0][index],kasimDates:months[1][index],
  }));
}
