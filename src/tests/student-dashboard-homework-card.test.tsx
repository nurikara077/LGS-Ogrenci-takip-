import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const state = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => state.value}));

import {StudentDashboard} from '../components/student/StudentDashboard';

function baseState() {
  return {
    currentUser: {id:'student-user', fullName:'Test Öğrenci', role:'STUDENT'},
    studentProfiles: [{id:'student-1', userId:'student-user'}],
    dailyTasks: [], studyRecords: [], subjects: [], resources: [], studentResources: [], classResourceAssignments: [],
    getResourceProgress: () => ({percentage:0, completedCount:0, totalCount:0}),
    getTaskRealization: () => ({status:'PLANNED', statusColor:{badgeBg:'',badgeText:'',badgeBorder:'',dotColor:''},statusLabel:'Planlandı'}),
    isTaskActiveOnDate: () => false,
    isTaskOverdue: (task: {isCompleted?: boolean; dueDate?: string; taskDate: string}, today: string) => (
      !task.isCompleted && (task.dueDate || task.taskDate) < today
    ),
  };
}

describe('student dashboard homework card', () => {
  it('shows accessible page status counts for only the authenticated student', () => {
    state.value = {
      ...baseState(),
      dailyTasks: [
        {id:'done',studentId:'student-1',teacherId:'teacher',subjectId:'math',resourceId:'book',taskDate:'2026-10-01',dueDate:'2026-10-02',taskType:'PAGE_TARGET',startPage:1,endPage:2,isCompleted:true,createdAt:''},
        {id:'late',studentId:'student-1',teacherId:'teacher',subjectId:'math',resourceId:'book',taskDate:'2026-10-01',dueDate:'2026-10-02',taskType:'PAGE_TARGET',startPage:3,endPage:3,isCompleted:false,createdAt:''},
        {id:'foreign',studentId:'student-2',teacherId:'teacher',subjectId:'math',resourceId:'book',taskDate:'2026-10-01',dueDate:'2026-10-02',taskType:'PAGE_TARGET',startPage:4,endPage:99,isCompleted:false,createdAt:''},
      ],
    };
    const html = renderToStaticMarkup(<StudentDashboard onNavigateTab={() => undefined} />);
    expect(html).toContain('aria-label="Ödev sayfalarının tamamlanma durumu"');
    expect(html).toContain('aria-label="Tamam: 2 sayfa"');
    expect(html).toContain('aria-label="Geciken: 1 sayfa"');
    expect(html).toContain('aria-label="Devam: 0 sayfa"');
  });

  it('shows a truthful no-data state when the student profile is unavailable', () => {
    state.value = {...baseState(), studentProfiles: []};
    const html = renderToStaticMarkup(<StudentDashboard onNavigateTab={() => undefined} />);
    expect(html).toContain('Sayfa verisi yok');
    expect(html).not.toContain('aria-label="Ödev sayfalarının tamamlanma durumu"');
  });

  it('keeps the three statuses in one compact row for narrow home cards', () => {
    const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(styles).toContain('.tarhan-home-tile-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));');
    expect(styles).toContain('.tarhan-home-tile-stat { display: flex; min-width: 0; flex-direction: column;');
  });
});
