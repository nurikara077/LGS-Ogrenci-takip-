import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const app = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
const teacherResources = readFileSync(resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'), 'utf8');
const studentResources = readFileSync(resolve(process.cwd(), 'src/components/student/StudentResourcesView.tsx'), 'utf8');

describe('module scroll consistency', () => {
  it('starts every module and drill-down at the top', () => {
    expect(app).toContain("window.scrollTo({top: 0, left: 0, behavior: 'auto'})");
    expect(app).toContain("[data-module-scroll-region]");
    expect(app).toContain('[isAuthenticated, isRestoringSession, legacyPortalOpen, activeTab, selectedStudentId, selectedClassId, managingEducationAccess, currentUser.role]');
    expect(app).toContain('ref={mainRef}');
  });

  it('prevents horizontal page drift and reserves a stable vertical scrollbar gutter', () => {
    expect(styles).toContain('html { scrollbar-gutter: stable; }');
    expect(styles).toContain('body { min-width: 0; overflow-x: hidden; }');
    expect(styles).toContain('.tarhan-main { padding-block: 0 48px; min-width: 0; overflow-x: clip; }');
    expect(styles).toContain('.tarhan-main > * { width: 100%; min-width: 0; }');
    expect(styles).toContain('.tarhan-resource-shell > footer { flex: 0 0 auto; }');
  });

  it('resets resource lists on filter changes and details on resource changes', () => {
    for (const source of [teacherResources, studentResources]) {
      expect(source).toContain('resourceListRef.current.scrollTop = 0');
      expect(source).toContain('resourceDetailRef.current.scrollTop = 0');
      expect(source).toContain('data-module-scroll-region');
    }
  });
});
