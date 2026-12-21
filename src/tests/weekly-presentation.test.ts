import {describe,expect,it} from 'vitest';
import {weeklyStatus,weeklyTargets} from '../utils/weeklyPresentation';

const today='2026-12-23';
const task={startPage:84,endPage:100,targetQuestions:12,targetMinutes:15,dueDate:today};
describe('weekly teacher and student cards',()=>{
  it('labels whole-task totals without dropping mixed targets',()=>{
    const row={...task,completed:false,status:'PLANNED',verificationStatus:'PENDING'};
    expect(weeklyTargets(row)).toBe('Toplam · Sayfa 84–100 · 12 soru · 15 dakika');
    expect(weeklyTargets({...row,targetQuestions:0,targetMinutes:0})).toBe('Toplam · Sayfa 84–100');
    expect(weeklyTargets({...row,startPage:null,endPage:null,targetQuestions:0,targetMinutes:null})).toBe('');
  });
  it.each([
    ['PLANNED','PENDING',false,today,'Bekliyor'],
    ['PLANNED','PENDING',false,'2026-12-22','Gecikmiş'],
    ['IN_PROGRESS','PENDING',false,today,'Devam ediyor'],
    ['OVERDUE','PENDING',false,today,'Gecikmiş'],
    ['INCOMPLETE','PENDING',false,today,'Eksik'],
    ['COMPLETED','PENDING',true,'2026-12-22','Teslim edildi · Onay bekliyor'],
    ['COMPLETED','VERIFIED',true,'2026-12-22','Onaylandı'],
    ['LATE_COMPLETED','VERIFIED',true,'2026-12-22','Geç tamamlandı · Onaylandı'],
    ['LATE_COMPLETED','PENDING',true,'2026-12-22','Geç tamamlandı · Teslim edildi · Onay bekliyor'],
    ['COMPLETED','REJECTED',true,today,'Reddedildi'],
    ['PLANNED','REJECTED',false,'2026-12-22','Gecikmiş · Reddedildi'],
  ] as const)('matches both roles for %s %s %s %s',(status,verificationStatus,done,dueDate,label)=>{
    const row={...task,status,verificationStatus,dueDate};
    expect(weeklyStatus({...row,isCompleted:done},today)).toBe(label);
    expect(weeklyStatus({...row,completed:done},today)).toBe(label);
  });
});
