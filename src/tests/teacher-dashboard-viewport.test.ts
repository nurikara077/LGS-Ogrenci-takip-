import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const app = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

describe('teacher dashboard viewport layout', () => {
  it('locks only the teacher dashboard to the viewport', () => {
    expect(app).toContain("currentUser.role === 'TEACHER' && activeTab === 'teacher-dashboard'");
    expect(app).toContain("${isTeacherDashboard ? ' tarhan-dashboard-shell' : ''}");
    expect(styles).toMatch(/\.tarhan-dashboard-shell \{ height: 100dvh; min-height: 0; overflow: hidden; \}/);
    expect(styles).toMatch(/\.tarhan-dashboard-shell > \.tarhan-main \{[\s\S]*?min-height: 0;[\s\S]*?overflow: hidden;/);
  });

  it('keeps the teacher home tiles and pending review section in a scrollable responsive layout', () => {
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-teacher-home { display: flex; flex: 1 1 auto; flex-direction: column; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-bottom: 16px; }');
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-teacher-home > section { flex: 0 0 auto; }');
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-teacher-home .tarhan-home-tiles { flex: 0 0 auto; min-height: auto; grid-template-rows: none; }');
    expect(styles).toContain('@media (max-height: 640px)');
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-home-tile-copy small { display: none; }');
  });
});
