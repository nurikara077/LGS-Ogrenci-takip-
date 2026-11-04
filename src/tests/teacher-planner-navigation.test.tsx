import React from 'react';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

const appState = vi.hoisted(() => ({value: {} as Record<string, unknown>}));

vi.mock('../context/AppContext', () => ({useApp: () => appState.value}));

import {Navbar} from '../components/Navbar';

const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

function renderNavbar(role: 'TEACHER' | 'STUDENT') {
  appState.value = {
    currentUser: {id: `${role.toLowerCase()}-user`, fullName: 'Test Kullanıcı', role},
    logout: () => undefined,
    notifications: [],
  };

  return renderToStaticMarkup(
    <Navbar
      activeTab={role === 'TEACHER' ? 'teacher-dashboard' : 'student-dashboard'}
      onBack={() => undefined}
      onOpenNotifications={() => undefined}
    />,
  );
}

describe('teacher weekly planner navigation', () => {
  it('hides the weekly planner shortcut from the teacher top navigation', () => {
    expect(renderNavbar('TEACHER')).not.toContain('aria-label="Haftalık Plan"');
  });

  it('keeps the weekly planner shortcut hidden from students', () => {
    expect(renderNavbar('STUDENT')).not.toContain('aria-label="Haftalık Plan"');
  });

  it('removes the top-navigation callback while keeping the planner route teacher-only', () => {
    expect(appSource).not.toContain('onOpenTeacherPlanner');
    expect(appSource).toContain("{activeTab === 'teacher-planner' && currentUser.role === 'TEACHER' && (");
  });
});
