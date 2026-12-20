import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach, describe, expect, it, vi} from 'vitest';
const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));
import {StudentWeeklyProgram} from '../components/student/StudentWeeklyProgram';
import {StudentTasksView} from '../components/student/StudentTasksView';

afterEach(()=>vi.useRealTimers());
const setup = (dueDate='2026-10-12') => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-06T12:00:00'));
  const getTaskRealization = vi.fn((_id: string) => ({verificationStatus:'PENDING',solvedPages:[],actualQuestions:0,actualMinutes:0,status:'PLANNED',statusLabel:'Planlandı',statusColor:{badgeBg:'',badgeText:'',badgeBorder:'',dotColor:''}}));
  state.value = {
    currentUser:{id:'user'},studentProfiles:[{id:'student',userId:'user'}],
    dailyTasks:[{id:'original-id',studentId:'student',subjectId:'subject',taskDate:'2026-10-05',dueDate,startPage:10,endPage:30,isCompleted:false,description:'Test ödevi'}],
    studyRecords:[],subjects:[],resources:[],getTaskRealization,
    isTaskActiveOnDate:()=>true,isTaskOverdue:()=>false,
  };
  return getTaskRealization;
};
describe('student homework schedule screens',()=>{
  it('shows the daily page portion in the weekly program, using the original homework id',()=>{
    const realization=setup();
    const html=renderToStaticMarkup(<StudentWeeklyProgram/>);
    expect(html).toContain('Bugünün hedefi: Sayfa 13 - 15');
    expect(html).toContain('(3 sayfa)');
    expect(realization.mock.calls.every(args=>args[0]==='original-id')).toBe(true);
  });
  it('does not put a daily portion on the control date',()=>{
    setup('2026-10-06');
    const html=renderToStaticMarkup(<StudentWeeklyProgram/>);
    expect(html).toContain('Toplam 0 Görev');
    expect(html).not.toContain('Bugünün hedefi');
  });
  it('does not show tasks from a fallback student when the profile is missing',()=>{
    setup();
    state.value.studentProfiles=[];
    state.value.dailyTasks=[{...(state.value.dailyTasks as Array<Record<string,unknown>>)[0],studentId:'sp-mehmet'}];
    const html=renderToStaticMarkup(<StudentWeeklyProgram/>);
    expect(html).toContain('Toplam 0 Görev');
    expect(html).not.toContain('Bugünün hedefi');
  });
  it('shows the full daily plan and control date in the homework list',()=>{
    setup();
    const html=renderToStaticMarkup(<StudentTasksView/>);
    expect(html).toContain('Günlük sayfa planı (7 gün)');
    expect(html).toContain('Sayfa 10 - 12 (3 sayfa)');
    expect(html).toContain('Sayfa 28 - 30 (3 sayfa)');
    expect(html).toContain('Kontrol günü: 2026-10-12');
  });
  it('keeps submitted homework waiting for teacher approval',()=>{
    setup();
    (state.value.dailyTasks as Array<{isCompleted:boolean}>)[0].isCompleted=true;
    const html=renderToStaticMarkup(<StudentTasksView/>);
    expect(html).toContain('Öğretmen Onayı Bekliyor');
    expect(html).not.toContain('Ödevi Yaptım');
    const daily=renderToStaticMarkup(<StudentWeeklyProgram/>);
    expect(daily).toContain('Öğretmen Onayı Bekliyor');
  });
  it('marks homework completed only after teacher verification',()=>{
    const realization=setup();
    realization.mockReturnValue({...realization('original-id'),verificationStatus:'VERIFIED'});
    const html=renderToStaticMarkup(<StudentTasksView/>);
    expect(html).toContain('Tamamlandı');
    expect(html).not.toContain('Öğretmen Onayı Bekliyor');
    expect(html).not.toContain('Ödevi Yaptım');
  });

  it('counts homework due today even though the control date has no daily allocation',()=>{
    setup('2026-10-06');
    const html=renderToStaticMarkup(<StudentTasksView/>);
    expect(html).toMatch(/Bugün[\s\S]*?>1<\/span>/);
  });
  it('does not count an ongoing assignment as due today',()=>{
    setup('2026-10-12');
    const html=renderToStaticMarkup(<StudentTasksView/>);
    expect(html).toMatch(/Bugün[\s\S]*?>0<\/span>/);
  });

});

vi.mock('../components/teacher/WeeklyPlanControls', () => ({WeeklyPlanControls: () => null}));
import {WeeklyPlanner} from '../components/teacher/WeeklyPlanner';

it('shows matching daily targets and separates control reminders from progress', () => {
  setup('2026-10-11');
  Object.assign(state.value, {
    currentUser: {id:'teacher', role:'TEACHER'},
    users: [], classes: [],
    getTeacherStudents: () => state.value.studentProfiles,
    canTeacherAccessTask: () => true,
    getTaskRealization: () => ({solvedPages:[10,11,12,13], verificationStatus:'PENDING'}),
  });
  const teacher = renderToStaticMarkup(<WeeklyPlanner/>);
  expect(teacher).toContain('Bugünün hedefi: Sayfa 10 - 13');
  expect(teacher).toContain('Bugünün hedefi: Sayfa 30 - 30');
  expect(teacher.match(/Tamamlandı/g)).toHaveLength(1);
  expect(teacher).toContain('Kontrol günü');
  state.value.currentUser = {id:'user'};
  vi.setSystemTime(new Date('2026-10-11T12:00:00'));
  const student = renderToStaticMarkup(<StudentWeeklyProgram/>);
  expect(student).toContain('Kontrol günü');
  expect(student).toContain('Toplam 0 Görev');
  expect(student).not.toContain('Dinlenebilir');
});
