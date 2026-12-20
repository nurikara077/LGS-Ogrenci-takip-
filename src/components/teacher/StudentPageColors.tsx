import React, {useState} from 'react';
import type {DailyTask, ResourceTopic, StudyRecord} from '../../types';
import {getLocalToday} from '../../utils/dateUtils';
import {matchingStudentResourceTasks, studentPageStatus} from '../../utils/studentPageStatus';
import {isTaskIncludedInMetrics} from '../../utils/taskMetricEligibility';

interface Props {
  studentId: string;
  resourceId: string;
  range: {startPage: number; endPage: number};
  tasks: DailyTask[];
  records: StudyRecord[];
  topics: ResourceTopic[];
}

export function PageColors({studentId, resourceId, range, tasks, records, topics}: Props) {
  const visible = matchingStudentResourceTasks(tasks, studentId, resourceId, topics).filter(isTaskIncludedInMetrics);
  const ids = new Set(visible.map(task => task.id));
  const work = records.filter(record => record.studentId === studentId && record.resourceId === resourceId
    && (!record.dailyTaskId || ids.has(record.dailyTaskId)));
  const today = getLocalToday();
  return (
    <div className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
      <p className="mb-3 leading-5">Yeşil · Onaylandı / Sarı · Onay bekliyor / Mavi · Geç tamamlandı ve onaylandı / Kırmızı · Yapılmadı veya gecikti / Beyaz · Planlandı veya boş</p>
      <div className="flex max-h-80 flex-wrap gap-1 overflow-y-auto" tabIndex={0} aria-label="Sayfa durumları" role="group">
        {Array.from({length: range.endPage - range.startPage + 1}, (_, index) => {
          const page = range.startPage + index;
          const {cellClass, statusText} = studentPageStatus(visible, work, studentId, resourceId, page, today, topics);
          const label = `Sayfa ${page}: ${statusText}`;
          return <span key={page} role="img" aria-label={label} title={label}
            className={`grid h-9 w-9 place-items-center rounded-lg font-bold ${cellClass}`}>{page}</span>;
        })}
      </div>
    </div>
  );
}

export function StudentPageColors(props: Props & {label: string}) {
  const [open, setOpen] = useState(false);
  return (
    <details className="w-full text-xs" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer py-2 font-semibold text-indigo-700" aria-label={props.label + ' sayfa matrisi'}>
        Sayfa matrisini {open ? 'gizle' : 'göster'}
      </summary>
      {open && <PageColors {...props} />}
    </details>
  );
}
