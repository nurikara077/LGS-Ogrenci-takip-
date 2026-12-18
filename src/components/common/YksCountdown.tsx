import React from 'react';
import {GraduationCap} from 'lucide-react';
import {getYksCountdown} from '../../utils/yksCalendar';
import './LgsCountdown.css';
export function YksCountdown({today}:{today:string}){
 const value=getYksCountdown(today);
 return <aside className="arena-student-countdown" aria-label="YKS geri sayımı">
  <span className="arena-student-countdown-icon" aria-hidden="true"><GraduationCap/></span>
  <span className="arena-student-countdown-copy"><span>{value.label}</span><strong>TYT: 19 Haziran 2027</strong><span>AYT / YDT: 20 Haziran 2027</span></span>
  <span className="arena-student-countdown-value" aria-live="polite"><strong>{value.remaining??'—'}</strong><span>gün</span></span>
 </aside>;
}
