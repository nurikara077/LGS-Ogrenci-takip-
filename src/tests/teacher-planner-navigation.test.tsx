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
      onOpenTeacherPlanner={() => undefined}
    />,
  );
}

describe('teacher weekly planner navigation', () => {
  it('shows the weekly planner link to teachers', () => {
    expect(renderNavbar('TEACHER')).toContain('aria-label="Haftalık Plan"');
  });

  it('hides the weekly planner link from students even if a callback is provided', () => {
    expect(renderNavbar('STUDENT')).not.toContain('aria-label="Haftalık Plan"');
  });

  it('only passes the planner navigation callback for teachers and keeps the planner route teacher-only', () => {
    expect(appSource).toMatch(/onOpenTeacherPlanner=\{currentUser\.role === 'TEACHER' \?[\s\S]*?: undefined\}/);
    expect(appSource).toContain("{activeTab === 'teacher-planner' && currentUser.role === 'TEACHER' && (");
  });
});
