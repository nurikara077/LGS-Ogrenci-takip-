import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const appState = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
const featureState = vi.hoisted(() => ({enabled: null as boolean | null}));

vi.mock('../context/AppContext', () => ({useApp: () => appState.value}));
vi.mock('../hooks/useExamResultsFeatureStatus', () => ({
  useExamResultsFeatureStatus: () => ({enabled: featureState.enabled, loading: featureState.enabled === null}),
}));

import {StudentDetail} from '../components/teacher/StudentDetail';

function buildState() {
  return {
    users: [
      {id: 'teacher-user', fullName: 'Öğretmen', role: 'TEACHER', organizationId: 'org-1'},
      {id: 'student-user', fullName: 'Öğrenci', role: 'STUDENT', organizationId: 'org-1'},
    ],
    studentProfiles: [{id: 'student-1', userId: 'student-user', organizationId: 'org-1', gradeLevel: 8, examTarget: 'LGS', assignedTeacherIds: []}],
    resources: [],
    resourceTopics: [],
    studentResources: [],
    studyRecords: [],
    dailyTasks: [],
    subjects: [],
    classes: [],
    studentClassEnrollments: [],
    classResourceAssignments: [],
    teacherProfiles: [{id: 'teacher-profile-1', userId: 'teacher-user', organizationId: 'org-1', branchSubjectId: 'subject-1'}],
    teacherClassRelations: [],
    teacherStudentRelations: [],
    getResourceProgress: () => ({completed: 0, total: 0, percentage: 0}),
    getStudentSummary: () => ({totalTasks: 0, completedTasks: 0, pendingTasks: 0, overdueTasks: 0, totalMinutes: 0, totalQuestions: 0}),
    getTaskRealization: () => ({actualQuestions: 0, actualMinutes: 0, verificationStatus: 'NONE'}),
    updateStudentResource: async () => undefined,
    removeStudentResource: async () => undefined,
    setDailyTaskApproval: async () => undefined,
    currentUser: {id: 'teacher-user', fullName: 'Öğretmen', role: 'TEACHER', organizationId: 'org-1'},
    auditLogs: [],
    canTeacherAccessTask: () => true,
  } as Record<string, unknown>;
}

function renderDetail() {
  return renderToStaticMarkup(
    <StudentDetail
      studentId="student-1"
      onBack={() => undefined}
      onOpenPlanner={() => undefined}
      onOpenAssignResource={() => undefined}
    />,
  );
}

describe('teacher exam results tab visibility', () => {
  beforeEach(() => {
    featureState.enabled = null;
    appState.value = buildState();
  });

  it('hides the exam results tab while feature status is loading', () => {
    featureState.enabled = null;
    const html = renderDetail();
    expect(html).not.toContain('Deneme Sonuçları');
  });

  it('hides the exam results tab when the feature is disabled', () => {
    featureState.enabled = false;
    const html = renderDetail();
    expect(html).not.toContain('Deneme Sonuçları');
  });

  it('shows the exam results tab when the feature is enabled', () => {
    featureState.enabled = true;
    const html = renderDetail();
    expect(html).toContain('Deneme Sonuçları');
  });
});
