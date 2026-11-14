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
    getTaskRealization: () => ({status:'PLANNED', statusColor:{badgeBg:'',badgeText:'',badgeBorder:'',dotColor:''},statusLabel:'Planlandı',verificationStatus:'PENDING'}),
    isTaskActiveOnDate: () => false,
    isTaskOverdue: (task: {isCompleted?: boolean; dueDate?: string; taskDate: string}, today: string) => (
      !task.isCompleted && (task.dueDate || task.taskDate) < today
    ),
  };
}

describe('student dashboard homework card', () => {
  it('shows the homework completion bar and preserves task metrics and navigation', () => {
    state.value = {
      ...baseState(),
      dailyTasks: [
        {id:'done',studentId:'student-1',teacherId:'teacher',subjectId:'math',taskDate:'2026-10-01',taskType:'QUESTION_TARGET',isCompleted:true,createdAt:''},
        {id:'open',studentId:'student-1',teacherId:'teacher',subjectId:'math',taskDate:'2026-10-02',taskType:'QUESTION_TARGET',isCompleted:false,createdAt:''},
        {id:'foreign',studentId:'student-2',teacherId:'teacher',subjectId:'math',taskDate:'2026-10-01',taskType:'QUESTION_TARGET',isCompleted:false,createdAt:''},
      ],
    };
    const html = renderToStaticMarkup(<StudentDashboard onNavigateTab={() => undefined} />);
    expect(html).toContain('aria-label="Ödev tamamlama durumu"');
    expect(html).toContain('aria-label="Bugüne kadar verilen ödevlerin öğretmen onaylı tamamlanma oranı"');
    expect(html).toContain('aria-valuemax="2"');
    expect(html).toContain('aria-valuenow="0"');
    expect(html).toContain('width:0%');
    expect(html).toContain('Tamamlanmadı / onay bekliyor');
    expect(html).toContain('Bugüne kadar verilen 2 ödev');
    expect(html).not.toContain('Sayfa ilerlemesi');
    expect(html).not.toContain('Ödev sayfalarının tamamlanma durumu');
    expect(html).toContain('arena-student-metric');
    expect(html).toContain('class="arena-student-metrics"');
  });

  it('shows a no-homework message when no student profile is available', () => {
    state.value = {...baseState(), studentProfiles: []};
    const html = renderToStaticMarkup(<StudentDashboard onNavigateTab={() => undefined} />);
    expect(html).toContain('Henüz ödev yok');
    expect(html).not.toContain('role="progressbar"');
  });

  it('keeps the completion bar horizontal, full-width and responsive without changing teacher styling', () => {
    const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

    expect(styles).toContain('.student-dashboard:not(.tarhan-teacher-dashboard) .student-homework-progress-bar { display: flex; width: 100%; height: 12px;');
    expect(styles).toContain('.student-dashboard:not(.tarhan-teacher-dashboard) .student-homework-progress-completed { background: #22c55e; }');
    expect(styles).toContain('.student-dashboard:not(.tarhan-teacher-dashboard) .student-homework-progress-incomplete { background: #ef4444; }');
    expect(styles).toContain('.student-dashboard:not(.tarhan-teacher-dashboard) .student-homework-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));');
    expect(styles).toContain('.student-dashboard:not(.tarhan-teacher-dashboard) .student-homework-content { display: grid; grid-template-columns: minmax(0, 1fr);');
    expect(styles).not.toContain('.student-dashboard:not(.tarhan-teacher-dashboard) .student-page-summary');
  });
});
