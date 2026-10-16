import React from 'react';
import {renderToString} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
const state = vi.hoisted(() => ({value: {} as any}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));
import {ClassDetailView} from '../components/admin/ClassDetailView';
describe('class resource panel isolation', () => {
  it('renders only the selected class grants and offers class-only removal', () => {
    state.value = {
      currentUser:{id:'admin',organizationId:'kurum-1'},
      classes:[{id:'a',name:'8-A',gradeLevel:8},{id:'b',name:'8-B',gradeLevel:8}],
      resources:[{id:'one',title:'Assigned A',publisher:'Test Publisher',gradeLevel:8,organizationId:'kurum-1'}, {id:'two',title:'Assigned B',publisher:'Test Publisher',gradeLevel:8,organizationId:'kurum-1'}, {id:'foreign',title:'Foreign',publisher:'Test Publisher',gradeLevel:8,organizationId:'another'}],
      classResourceAssignments:[{id:'ca',classId:'a',resourceId:'one',organizationId:'kurum-1',isActive:true},{id:'cb',classId:'b',resourceId:'two',organizationId:'kurum-1',isActive:true}],
      studentProfiles:[],teacherProfiles:[],users:[],subjects:[],teacherClassRelations:[],dailyTasks:[],studyRecords:[],
    };
    const html = renderToString(React.createElement(ClassDetailView,{classId:'a',onBack:()=>{},onSelectStudent:()=>{}}));
    expect(html.replace(/<!-- -->/g, '')).toContain('8-A Sınıfına Atanan Kaynaklar');
    expect(html).toContain('<span>TEST PUBLİSHER — 8. Sınıf Assigned A</span>');
    expect(html).not.toContain('<span>TEST PUBLİSHER — 8. Sınıf Assigned B</span>');
    expect(html).not.toContain('Foreign');
    expect(html).toContain('Yalnız Bu Sınıftan Kaldır');
  });
});