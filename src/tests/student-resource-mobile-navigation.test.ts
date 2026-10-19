import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const app = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
const navbar = readFileSync(resolve(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
const studentResources = readFileSync(
  resolve(process.cwd(), 'src/components/student/StudentResourcesView.tsx'),
  'utf8',
);

describe('student resource mobile list-detail navigation', () => {
  it('shows one pane at a time below the desktop breakpoint', () => {
    expect(studentResources).toContain('tarhan-student-resource-sidebar min-w-0 flex-col');
    expect(studentResources).toContain("isMobileDetailOpen ? 'hidden lg:flex' : 'flex'");
    expect(studentResources).toContain("isMobileDetailOpen ? 'block' : 'hidden lg:block'");
    expect(navbar).toContain('aria-label="Geri"');
    expect(navbar).toContain('onClick={onBack}');
    expect(navbar).toContain('className="tarhan-nav sticky top-0 z-40"');
    expect(app).toContain('onBack={() => navigateBack(getDefaultTab(currentUser.role))}');
    expect(studentResources).not.toContain('Kaynaklara dön');
  });

  it('supports browser back while preserving the resource list state', () => {
    expect(studentResources).toContain("studentResourceNavigation: true");
    expect(studentResources).toContain("studentResourceView: 'list'");
    expect(studentResources).toContain("studentResourceView: 'detail'");
    expect(app).toContain('window.history.back()');
    expect(studentResources).toContain('mobileListWindowScrollRef.current');
    expect(app).toContain("event.state?.studentResourceNavigation === true && event.state.tab === activeTab");
  });
});
