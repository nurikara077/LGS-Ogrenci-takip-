import type {DailyTask, ResourceTopic, StudyRecord} from '../types';
export function matchingStudentResourceTasks(
  tasks: DailyTask[],
  studentId: string,
  resourceId: string,
  topics: ResourceTopic[] = [],
): DailyTask[] {
  return tasks.filter(t => !t.isDeleted && t.studentId === studentId
    && (t.resourceId || topics.find(topic => topic.id === t.resourceTopicId)?.resourceId) === resourceId
    && t.startPage != null && t.endPage != null);
}

export function studentPageStatus(tasks: DailyTask[], records: StudyRecord[], studentId: string, resourceId: string, page: number, today: string, topics: ResourceTopic[] = []) {
  const matching = matchingStudentResourceTasks(tasks, studentId, resourceId, topics)
    .filter(t => page >= Math.min(t.startPage!, t.endPage!) && page <= Math.max(t.startPage!, t.endPage!));
  const verified = matching.filter(t => t.verificationStatus === 'VERIFIED');
  const late = verified.some(t => t.status === 'LATE_COMPLETED' || Boolean(t.completionDate && t.completionDate > (t.dueDate || t.taskDate)));
  let color = 'WHITE';
  if (verified.length) color = late ? 'BLUE' : 'GREEN';
  else if (matching.some(t => t.verificationStatus === 'REJECTED')) color = 'RED';
  else if (matching.some(t => t.isCompleted) || records.some(r => !r.isDeleted && r.studentId === studentId && r.resourceId === resourceId && r.completedStartPage != null && r.completedEndPage != null && page >= r.completedStartPage && page <= r.completedEndPage && !tasks.find(t => t.id === r.dailyTaskId)?.isDeleted)) color = 'YELLOW';
  else if (matching.some(t => (t.dueDate || t.taskDate) < today)) color = 'RED';
  const styles: Record<string, [string,string]> = {
    WHITE:['bg-white text-slate-600 border border-slate-200','Planlanmış / Boş (Beyaz)'],
    GREEN:['bg-emerald-500 text-white','Öğretmen Doğruladı (Yeşil)'],
    BLUE:['bg-indigo-500 text-white','Gecikmeli Tamamlandı ve Doğrulandı (Mavi)'],
    RED:['bg-rose-500 text-white','Yapılmadı / Gecikmiş (Kırmızı)'],
    YELLOW:['bg-amber-400 text-amber-950 border border-amber-500','Öğrenci Beyanı / Onay Bekliyor (Sarı)'],
  };
  return {color,cellClass:styles[color][0],statusText:styles[color][1],homeworkAssigned:matching.length > 0};
}
