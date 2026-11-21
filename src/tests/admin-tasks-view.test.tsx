import React from 'react';
import {renderToString} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
const state = vi.hoisted(()=>({value:{} as any}));
vi.mock('../context/AppContext',()=>({useApp:()=>state.value}));
import {AdminTasksView} from '../components/admin/AdminTasksView';

describe('admin homework overview',()=>{
  it('shows all institution teachers, approval states, filters and no mutation actions',()=>{
    state.value={
      currentUser:{id:'admin',role:'INSTITUTE_ADMIN',organizationId:'kurum-1'},
      dailyTasks:[
        {id:'a',teacherId:'t1',studentId:'s1',resourceId:'r',organizationId:'org-1',taskDate:'2026-10-04',description:'First homework'},
        {id:'b',teacherId:'t2',studentId:'s1',resourceId:'r',organizationId:'kurum-1',taskDate:'2026-10-04',description:'Second homework'},
        {id:'foreign',teacherId:'t2',studentId:'s1',organizationId:'other',taskDate:'2026-10-04',description:'Foreign homework'},
        {id:'deleted',teacherId:'t2',studentId:'s1',organizationId:'kurum-1',taskDate:'2026-10-04',isDeleted:true,description:'Deleted homework'},
      ],
      teacherProfiles:[{id:'t1',userId:'u1'},{id:'t2',userId:'u2'}],
      studentProfiles:[{id:'s1',userId:'us',organizationId:'kurum-1'}],
      users:[{id:'u1',fullName:'Teacher One'},{id:'u2',fullName:'Teacher Two'},{id:'us',fullName:'Student'}],
      resources:[{id:'r',title:'Book',publisher:'Test Yayınları',gradeLevel:8}],classes:[],
      getTaskRealization:(id:string)=>({verificationStatus:id==='a'?'VERIFIED':'PENDING',actualQuestions:0,actualMinutes:0}),
    };
    const html=renderToString(<AdminTasksView/>);
    expect(html).toContain('First homework');expect(html).toContain('Second homework');
    expect(html).toContain('TEST YAYINLARI — 8. Sınıf Book');
    expect(html).toContain('Teacher One');expect(html).toContain('Teacher Two');
    expect(html).toContain('Onaylandı');expect(html).toContain('Onaylanmadı');
    expect(html).toContain('Öğrenci filtresi');expect(html).toContain('Tüm Öğrenciler');expect(html).not.toContain('0 / 0 soru');expect(html).toContain('Öğretmen filtresi');expect(html).toContain('Onay durumu filtresi');
    expect(html).not.toContain('Foreign homework');expect(html).not.toContain('Deleted homework');
    expect(html).not.toContain('<button');expect(html).not.toContain('Yeni Ödev Ver');
  });

  it('distinguishes free tasks from missing resource records and preserves legacy behavior',()=>{
    state.value={
      currentUser:{id:'admin',role:'INSTITUTE_ADMIN',organizationId:'kurum-1'},
      dailyTasks:[
        {id:'free',teacherId:'t1',studentId:'s1',subjectId:'sub',organizationId:'kurum-1',taskDate:'2026-12-01',taskType:'FREE_TASK',description:'Free homework'},
        {id:'linked',teacherId:'t1',studentId:'s1',subjectId:'sub',resourceId:'r',organizationId:'kurum-1',taskDate:'2026-12-01',taskType:'TOPIC_TARGET',description:'Linked homework'},
        {id:'missing',teacherId:'t1',studentId:'s1',subjectId:'sub',resourceId:'missing-r',organizationId:'kurum-1',taskDate:'2026-12-01',taskType:'TOPIC_TARGET',description:'Missing resource homework'},
        {id:'legacy',teacherId:'t1',studentId:'s1',subjectId:'sub',organizationId:'kurum-1',taskDate:'2026-12-01',description:'Legacy homework'},
      ],
      teacherProfiles:[{id:'t1',userId:'u1'}],
      studentProfiles:[{id:'s1',userId:'us',organizationId:'kurum-1'}],
      users:[{id:'u1',fullName:'Teacher One'},{id:'us',fullName:'Student'}],
      resources:[{id:'r',title:'Book',publisher:'Test Yayınları',gradeLevel:8}],classes:[],
      getTaskRealization:()=>({verificationStatus:'PENDING',actualQuestions:0,actualMinutes:0}),
    };

    const html=renderToString(<AdminTasksView/>);
    const rowForDescription=(description:string) => html.split('<tr').find(row=>row.includes(description)) || '';

    expect(rowForDescription('Free homework')).toContain('Serbest Görev');
    expect(rowForDescription('Linked homework')).toContain('TEST YAYINLARI — 8. Sınıf Book');
    expect(rowForDescription('Missing resource homework')).toContain('Kaynak kaydı bulunamadı');
    expect(rowForDescription('Legacy homework')).toContain('Kaynak kaydı bulunamadı');
  });
});
