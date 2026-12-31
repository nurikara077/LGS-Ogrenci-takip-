type WeeklyTask = {
  startPage: number | null;
  endPage: number | null;
  targetQuestions: number | null;
  targetMinutes: number | null;
  status: string;
  verificationStatus: string;
  dueDate: string;
} & ({completed: boolean} | {isCompleted: boolean});

// Only pages are allocated by day. Questions and minutes belong to the entire task.
export function weeklyTargets(task: WeeklyTask) {
  const {startPage, endPage, targetQuestions, targetMinutes} = task;
  const targets: string[] = [];
  if (startPage && startPage > 0 && endPage && endPage > 0) targets.push(`Sayfa ${startPage}–${endPage}`);
  if (targetQuestions && targetQuestions > 0) targets.push(`${targetQuestions} soru`);
  if (targetMinutes && targetMinutes > 0) targets.push(`${targetMinutes} dakika`);
  return targets.length ? 'Toplam · ' + targets.join(' · ') : '';
}

export function weeklyStatus(task: WeeklyTask, today: string) {
  const completed = 'completed' in task ? task.completed : task.isCompleted;
  const overdue = task.dueDate < today || task.status === 'OVERDUE';
  const late = task.status === 'LATE_COMPLETED' ? 'Geç tamamlandı · ' : '';
  if (task.verificationStatus === 'REJECTED') {
    return overdue && !late ? 'Gecikmiş · Reddedildi' : late + 'Reddedildi';
  }
  if (task.verificationStatus === 'VERIFIED') return late + 'Onaylandı';
  if (completed || task.status === 'COMPLETED' || task.status === 'LATE_COMPLETED') return late + 'Teslim edildi · Onay bekliyor';
  if (overdue) return 'Gecikmiş';
  if (task.status === 'IN_PROGRESS') return 'Devam ediyor';
  if (task.status === 'INCOMPLETE') return 'Eksik';
  return 'Bekliyor';
}

// Match report attribution. Page allocations and reminders must not multiply whole-task targets.
export function dayTargets(tasks:readonly {taskDate:string;targetQuestions:number|null;targetMinutes:number|null}[],date:string){
 let questions=0,minutes=0;
 for(const task of tasks){
  if(task.taskDate!==date)continue;
  questions+=task.targetQuestions??0;
  minutes+=task.targetMinutes??0;
 }
 return [questions?questions+' soru':'',minutes?minutes+' dk':''].filter(Boolean).join(' · ')||'Belirlenmedi';
}
