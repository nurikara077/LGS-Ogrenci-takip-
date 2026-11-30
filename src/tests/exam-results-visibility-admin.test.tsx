import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const appState = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
const featureState = vi.hoisted(() => ({enabled: null as boolean | null}));

vi.mock('../context/AppContext', () => ({useApp: () => appState.value}));
vi.mock('../hooks/useExamResultsFeatureStatus', () => ({
  useExamResultsFeatureStatus: () => ({enabled: featureState.enabled, loading: featureState.enabled === null}),
}));

import {InstituteDashboard} from '../components/admin/InstituteDashboard';
import {AdminExamResultsView} from '../components/admin/AdminExamResultsView';

describe('admin exam results tile visibility', () => {
  beforeEach(() => {
    featureState.enabled = null;
    appState.value = {
      currentUser: {id: 'admin-1', fullName: 'Admin', role: 'INSTITUTE_ADMIN', organizationId: 'org-1'},
      organizations: [{id: 'org-1', name: 'Test Kurum'}],
      users: [{id: 'admin-1', role: 'INSTITUTE_ADMIN', organizationId: 'org-1'}, {id: 't1', role: 'TEACHER', organizationId: 'org-1'}, {id: 's1', role: 'STUDENT', organizationId: 'org-1'}],
      studentProfiles: [{id: 'sp1', userId: 's1', organizationId: 'org-1'}],
      teacherProfiles: [{id: 'tp1', userId: 't1', organizationId: 'org-1'}],
      classes: [],
      dailyTasks: [],
      studyRecords: [],
    };
  });

  it('hides the exam results tile while feature status is loading', () => {
    featureState.enabled = null;
    const html = renderToStaticMarkup(<InstituteDashboard onNavigateTab={() => undefined} />);
    expect(html).not.toContain('Deneme Sonuçları');
  });

  it('hides the exam results tile when the feature is disabled', () => {
    featureState.enabled = false;
    const html = renderToStaticMarkup(<InstituteDashboard onNavigateTab={() => undefined} />);
    expect(html).not.toContain('Deneme Sonuçları');
  });

  it('shows the exam results tile when the feature is enabled', () => {
    featureState.enabled = true;
    const html = renderToStaticMarkup(<InstituteDashboard onNavigateTab={() => undefined} />);
    expect(html).toContain('Deneme Sonuçları');
  });

  it.each(['TEACHER', 'STUDENT'] as const)('does not render metadata edit controls for %s', (role) => {
    appState.value = {
      ...appState.value,
      currentUser: {id: `${role.toLowerCase()}-1`, fullName: role, role, organizationId: 'org-1'},
    };

    const html = renderToStaticMarkup(<AdminExamResultsView />);

    expect(html).toBe('');
    expect(html).not.toContain('Düzenle');
  });
});
