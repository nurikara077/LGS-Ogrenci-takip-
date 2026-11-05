import React from 'react';
import {GraduationCap} from 'lucide-react';
import './LgsCountdown.css';

interface LgsCountdownProps {
  today: string;
}

const LGS_EXAM_DATE = '2027-06-13';
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function daysBetweenCalendarDates(startDate: string, endDate: string): number {
  const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
  const [endYear, endMonth, endDay] = endDate.split('-').map(Number);
  const start = Date.UTC(startYear, startMonth - 1, startDay);
  const end = Date.UTC(endYear, endMonth - 1, endDay);
  return Math.round((end - start) / MILLISECONDS_PER_DAY);
}

export const LgsCountdown: React.FC<LgsCountdownProps> = ({today}) => {
  const daysRemaining = daysBetweenCalendarDates(today, LGS_EXAM_DATE);
  const label = daysRemaining < 0
    ? 'Sınav tarihi geçti'
    : daysRemaining === 0
      ? 'LGS bugün'
      : "LGS'ye kalan";

  return (
    <aside className="arena-student-countdown" aria-label="LGS geri sayımı">
      <span className="arena-student-countdown-icon" aria-hidden="true"><GraduationCap /></span>
      <span className="arena-student-countdown-copy">
        <span>{label}</span>
        <strong>13 Haziran 2027</strong>
      </span>
      <span className="arena-student-countdown-value" aria-live="polite">
        <strong>{Math.max(0, daysRemaining)}</strong>
        <span>gün</span>
      </span>
    </aside>
  );
};
