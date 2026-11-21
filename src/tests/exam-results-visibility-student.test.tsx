import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const appState = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
const featureState = vi.hoisted(() => ({enabled: null as boolean | null}));

vi.mock('../context/AppContext', () => ({useApp: () => appState.value}));
vi.mock('../hooks/useExamResultsFeatureStatus', () => ({
  useExamResultsFeatureStatus: () => ({enabled: featureState.enabled, loading: featureState.enabled === null}),
}));

import {StudentPerformanceView} from '../components/student/StudentPerformanceView';

describe('student exam results panel visibility', () => {
  beforeEach(() => {
    featureState.enabled = null;
    appState.value = {
      currentUser: {id: 'student-user', fullName: 'Öğrenci Test', role: 'STUDENT'},
      studentProfiles: [{id: 'sp1', userId: 'student-user'}],
      studyRecords: [],
      dailyTasks: [],
      subjects: [],
    };
  });

  it('hides the exam results panel while feature status is loading', () => {
    featureState.enabled = null;
    const html = renderToStaticMarkup(<StudentPerformanceView />);
    expect(html).not.toContain('Deneme Sonuçları');
  });

  it('hides the exam results panel when the feature is disabled', () => {
    featureState.enabled = false;
    const html = renderToStaticMarkup(<StudentPerformanceView />);
    expect(html).not.toContain('Deneme Sonuçları');
  });

  it('shows the exam results panel when the feature is enabled', () => {
    featureState.enabled = true;
    const html = renderToStaticMarkup(<StudentPerformanceView />);
    expect(html).toContain('Deneme Sonuçları');
  });
});
