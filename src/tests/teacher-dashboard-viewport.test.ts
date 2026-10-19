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

  it('fits the home cards into the available height on desktop and mobile', () => {
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-home-tiles { flex: 1 1 auto; min-height: 0; grid-template-rows: repeat(2, minmax(0, 1fr)); }');
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-home-tiles { grid-template-rows: repeat(3, minmax(0, 1fr)); }');
    expect(styles).toContain('@media (max-height: 640px)');
    expect(styles).toContain('.tarhan-dashboard-shell .tarhan-home-tile-copy small { display: none; }');
  });
});
