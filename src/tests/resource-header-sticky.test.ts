import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const navbar = readFileSync(resolve(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
const app = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
const resourceView = readFileSync(resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'), 'utf8');
const studentResourceView = readFileSync(resolve(process.cwd(), 'src/components/student/StudentResourcesView.tsx'), 'utf8');
const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

describe('resource header sticky behavior', () => {
  it('does not measure the navigation height for page content positioning', () => {
    expect(navbar).not.toContain('--tarhan-nav-height');
    expect(navbar).not.toContain('ResizeObserver');
    expect(navbar).not.toContain('navRef');
  });

  it('does not reserve a separate row for the administrator resource action', () => {
    expect(resourceView).not.toContain('tarhan-resource-header');
    expect(resourceView).not.toContain('has-toolbar');
  });

  it('keeps teacher, administrator, and student resource views compact', () => {
    expect(resourceView).not.toContain('Kaynak Kitap Kütüphanesi');
    expect(resourceView).toContain('className="tarhan-resource-page space-y-6"');
    expect(studentResourceView).not.toContain('Kaynak Kitaplarım');
    expect(studentResourceView).not.toContain('tarhan-resource-sticky-bar');
    expect(studentResourceView).toContain('className="tarhan-resource-page max-w-7xl mx-auto space-y-6"');
    expect(resourceView).not.toContain('aria-label="Kaynak kitaplarda ara"');
    expect(studentResourceView).not.toContain('aria-label="Kaynak kitaplarda ara"');
    expect(studentResourceView).not.toContain('Kitap ara...');
    expect(studentResourceView).toMatch(
      /className=\{`[^`]*tarhan-student-resource-detail[^`]*\$\{isMobileDetailOpen \? 'block' : 'hidden lg:block'\}`\}/,
    );
  });

  it('keeps student subject filters in the left panel while the book list and details scroll independently on desktop', () => {
    expect(studentResourceView).toContain('className="tarhan-student-resource-layout');
    expect(studentResourceView).toContain('aria-label="Derse göre kaynakları filtrele"');
    expect(studentResourceView).toContain('className="tarhan-student-resource-list');
    expect(styles).toMatch(/\.tarhan-resource-shell \.tarhan-student-resource-sidebar,\s*\.tarhan-resource-shell \.tarhan-student-resource-detail/);
    expect(styles).toContain('.tarhan-resource-shell .tarhan-student-resource-sidebar,');
    expect(styles).toContain('height: 100%;');
    expect(styles).toMatch(/\.tarhan-resource-shell \.tarhan-student-resource-sidebar \{\s*display: flex;\s*flex-direction: column;\s*overflow: hidden;/);
    expect(styles).toContain('.tarhan-resource-shell .tarhan-student-resource-detail { overflow-y: auto; }');
    expect(styles).toMatch(/\.tarhan-resource-shell \.tarhan-student-resource-list \{\s*min-height: 0;\s*flex: 1 1 auto;\s*overflow-y: auto;/);
  });

  it('places the resource heading and subject groups above the list in every role view', () => {
    const sidebarStart = resourceView.indexOf('className="tarhan-resource-sidebar');
    const titleIndex = resourceView.indexOf('>Kaynaklar</h2>', sidebarStart);
    const groupsIndex = resourceView.indexOf('aria-label="Derse göre kaynakları filtrele"', sidebarStart);
    const listIndex = resourceView.indexOf('className="tarhan-resource-list', sidebarStart);
    const layoutStart = resourceView.indexOf('className="tarhan-resource-layout');
    const studentSidebarStart = studentResourceView.indexOf('className={`tarhan-student-resource-sidebar');
    const studentTitleIndex = studentResourceView.indexOf('>Kaynaklar</h2>', studentSidebarStart);
    const studentGroupsIndex = studentResourceView.indexOf('aria-label="Derse göre kaynakları filtrele"', studentSidebarStart);
    const studentListIndex = studentResourceView.indexOf('className="tarhan-student-resource-list', studentSidebarStart);
    const studentSidebarClass = studentResourceView.match(
      /className=\{`([^`]*tarhan-student-resource-sidebar[^`]*)`\}/,
    )?.[1] || '';

    expect(sidebarStart).toBeGreaterThan(-1);
    expect(resourceView).not.toContain('aria-label="Kaynak kitaplarda ara"');
    expect(titleIndex).toBeLessThan(groupsIndex);
    expect(groupsIndex).toBeLessThan(listIndex);
    expect(resourceView).toContain('visibleResources.length > 1');
    expect(resourceView).toContain('{group.name} ({group.count})');
    expect(resourceView).toContain('<select');
    expect(resourceView).toContain('value={selectedSubjectFilter}');
    expect(resourceView).toContain('<option value="ALL">Tümü ({visibleResources.length})</option>');
    expect(resourceView).not.toContain("onClick={() => setSelectedSubjectFilter('ALL')}");
    expect(resourceView).toContain('getResourceCardHomeworkSummaries(res)');
    expect(resourceView).toContain("summary.type === 'CLASS'");
    expect(resourceView).toContain('{summary.assignedPageCount} / {summary.totalBookPages} sayfa · %{summary.percentage}');
    expect(resourceView).toContain('role="progressbar"');
    expect(resourceView).not.toContain('getResourceCardHomeworkMatrix');
    expect(resourceView.slice(0, layoutStart)).not.toContain('aria-label="Derse göre kaynakları filtrele"');
    expect(studentSidebarStart).toBeGreaterThan(-1);
    expect(studentSidebarClass).toContain("isMobileDetailOpen ? 'hidden lg:flex' : 'flex'");
    expect(studentTitleIndex).toBeLessThan(studentGroupsIndex);
    expect(studentGroupsIndex).toBeLessThan(studentListIndex);
    expect(resourceView).toContain('className="tarhan-resource-detail');
    expect(app).toContain("['teacher-resources', 'student-resources', 'admin-resources'].includes(activeTab)");
    expect(app).toContain("' tarhan-resource-shell'");
    expect(styles).toMatch(/\.tarhan-resource-shell \{\s*height: 100dvh;\s*min-height: 0;\s*overflow: hidden;/);
    expect(styles).toMatch(/\.tarhan-resource-shell > \.tarhan-main \{\s*display: flex;\s*flex: 1 1 auto;\s*flex-direction: column;\s*min-height: 0;\s*overflow: hidden;/);
    expect(styles).toMatch(/\.tarhan-resource-shell \.tarhan-resource-layout,\s*\.tarhan-resource-shell \.tarhan-student-resource-layout \{\s*flex: 1 1 auto;\s*height: auto;\s*min-height: 0;/);
    expect(styles).toMatch(/\.tarhan-resource-shell \.tarhan-resource-layout \.tarhan-resource-sidebar \{\s*display: flex;\s*flex-direction: column;\s*height: 100%;/);
    expect(styles).toMatch(/\.tarhan-resource-shell \.tarhan-resource-layout \.tarhan-resource-detail \{\s*height: 100%;/);
  });

  it('places the shared back button beside notifications and hides it on the dashboard', () => {
    expect(navbar.match(/aria-label="Geri"/g)).toHaveLength(1);
    expect(navbar).toContain('onClick={onBack}');
    expect(navbar.match(/\{!isHomeTab && \(/g)).toHaveLength(1);
    expect(navbar.indexOf('{!isHomeTab && (')).toBeGreaterThan(navbar.indexOf('className="tarhan-nav-actions"'));
    expect(navbar.indexOf('{!isHomeTab && (')).toBeLessThan(navbar.indexOf('aria-label="Bildirimler"'));
    expect(navbar).not.toContain('Ana Sayfa');
    expect(navbar).not.toContain('tarhan-desktop-links');
    expect(navbar).not.toContain('tarhan-mobile-tabs');
    expect(navbar).not.toContain('Öğrencilerim');
    expect(navbar).not.toContain('Ödevlerim');
    expect(navbar).not.toContain('Kaynaklarım');
    expect(navbar).not.toContain('Haftalık Programım');
    expect(navbar).not.toContain('Veri Yönetimi');
    expect(navbar).not.toContain('Genel Bakış');
    expect(navbar).not.toContain('tarhan-home-return');
    expect(styles).not.toContain('.tarhan-desktop-links.is-home');
    expect(styles).not.toContain('.tarhan-mobile-tabs.is-home');
  });

  it('removes the administrator quick menu from the navigation', () => {
    expect(navbar).not.toContain('QuickSwitchModal');
    expect(navbar).not.toContain('isQuickMenuOpen');
    expect(navbar).not.toContain('Hızlı Menü');
    expect(styles).not.toContain('.tarhan-quick-menu');
  });

  it('keeps the administrator add-book action in the resource heading row', () => {
    expect(resourceView).not.toContain('Kaynak Kitap Kütüphanesi');
    const sidebarStart = resourceView.indexOf('className="tarhan-resource-sidebar');
    const headingIndex = resourceView.indexOf('>Kaynaklar</h2>', sidebarStart);
    const addButtonIndex = resourceView.indexOf('Yeni Kaynak Kitap Ekle', sidebarStart);
    const listIndex = resourceView.indexOf('className="tarhan-resource-list', sidebarStart);

    expect(headingIndex).toBeGreaterThan(sidebarStart);
    expect(addButtonIndex).toBeGreaterThan(headingIndex);
    expect(addButtonIndex).toBeLessThan(listIndex);
    expect(resourceView).toContain('Yeni Kaynak Kitap Ekle');
  });

  it('removes top spacing from every module at desktop, tablet, and phone sizes', () => {
    expect(app).toContain('className="tarhan-main flex-1"');
    expect(styles).toContain('.tarhan-main { padding-block: 0 48px; min-width: 0; overflow-x: clip; }');
    expect(styles).toContain('.tarhan-main { padding: 0 16px 32px; }');
    expect(styles).toContain('.tarhan-main { padding: 0 12px 24px; }');
    expect(styles).toContain('.tarhan-resource-page .tarhan-resource-sidebar, .tarhan-resource-page .tarhan-student-resource-sidebar { position: static; max-height: none; }');
    expect(resourceView).toContain('className="tarhan-resource-list space-y-2.5');
    expect(studentResourceView).toContain('className="tarhan-student-resource-list space-y-2');
    expect(styles).toContain('.tarhan-resource-page .tarhan-resource-list, .tarhan-resource-page .tarhan-student-resource-list { min-height: auto; max-height: none; flex: initial; overflow: visible; padding-right: 0; }');
  });
});
