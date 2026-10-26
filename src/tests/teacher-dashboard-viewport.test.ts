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

  it('keeps the teacher dashboard scrollable and reuses responsive student card styles', () => {
    expect(styles).toContain('.tarhan-dashboard-shell .student-dashboard.tarhan-teacher-dashboard { flex:1 1 auto; min-height:0; overflow-y:auto; overscroll-behavior:contain; }');
    expect(styles).toContain('.student-dashboard { width: 100%; max-width: 1180px; margin: 0 auto; padding: 34px 0 48px; }');
    expect(styles).toContain('.student-dashboard-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-bottom: 18px; }');
    expect(styles).toContain('.student-stat-card { display: flex; min-width: 0; align-items: center; gap: 14px; padding: 18px 20px;');
    expect(styles).toContain('.student-homework-card { display: block; width: 100%; margin-bottom: 30px; padding: 24px 26px 22px;');
    expect(styles).toContain('.student-dashboard-link-card { display: flex; min-width: 0; min-height: 114px;');
    expect(styles).not.toMatch(/\.student-dashboard\.tarhan-teacher-dashboard\s*\{[^}]*max-width:/);
    expect(styles).toContain('.student-dashboard.tarhan-teacher-dashboard .tarhan-teacher-homework-card { min-height:0;');
    expect(styles).toContain('.tarhan-teacher-task-metric { display:flex; min-width:0; min-height:96px;');
    expect(styles).toContain('.tarhan-teacher-task-metrics { display:grid; grid-template-columns:repeat(4,minmax(0,1fr));');
    expect(styles).toContain('.tarhan-teacher-task-metric { min-height:74px;');
    expect(styles).toContain('@media (min-width:640px) and (max-width:1199px)');
    expect(styles).toContain('.tarhan-teacher-task-metrics { grid-template-columns:repeat(2,minmax(0,1fr)); }');
    expect(styles).toContain('.tarhan-teacher-task-metrics { grid-template-columns:minmax(0,1fr); gap:8px; }');
    expect(styles).toContain('.student-dashboard.tarhan-teacher-dashboard .student-dashboard-links { grid-template-columns:repeat(2,minmax(0,1fr)); }');
    expect(styles).toContain('.student-dashboard.tarhan-teacher-dashboard .student-dashboard-links { grid-template-columns:repeat(3,minmax(0,1fr)); }');
    expect(styles).toContain('@media (max-width: 639px)');
    expect(styles).toContain('.student-dashboard-links { grid-template-columns: 1fr; gap: 10px; }');
    expect(styles).toContain('.student-dashboard-link-card { min-height: 82px; }');
  });
});
