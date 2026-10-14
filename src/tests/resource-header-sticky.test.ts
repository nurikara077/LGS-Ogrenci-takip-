import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const navbar = readFileSync(resolve(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
const app = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
const resourceView = readFileSync(resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'), 'utf8');
const studentResourceView = readFileSync(resolve(process.cwd(), 'src/components/student/StudentResourcesView.tsx'), 'utf8');
const styles = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

describe('resource header sticky behavior', () => {
  it('uses the measured navigation height as the shared sticky offset', () => {
    expect(navbar).toMatch(/style\.setProperty\([\s\S]*?'--tarhan-nav-height'/);
    expect(navbar).toContain('new ResizeObserver(updateNavHeight)');
    expect(navbar).toContain('ref={navRef}');
    expect(styles).toContain('top: var(--tarhan-nav-height, var(--tarhan-nav-sticky-offset))');
  });

  it('keeps the resource header sticky in teacher, admin, and student resource views', () => {
    expect(resourceView).toContain('className="tarhan-resource-header');
    expect(studentResourceView).toContain('className="tarhan-resource-header');
  });

  it('moves the administrator add-book action into the sticky subject filter row', () => {
    const filterSectionStart = resourceView.indexOf("{currentUser.role !== 'TEACHER' && (");
    const filterSectionEnd = resourceView.indexOf('{/* Main 2-Column Layout */}', filterSectionStart);
    const filterSection = resourceView.slice(filterSectionStart, filterSectionEnd);
    const titleSectionStart = resourceView.indexOf("{currentUser.role === 'TEACHER' && (");
    const titleSection = resourceView.slice(titleSectionStart, filterSectionStart);

    expect(titleSection).toContain('Kaynak Kitap Kütüphanesi');
    expect(filterSection).toContain('className="tarhan-resource-header');
    expect(filterSection).toContain('aria-label="Derse göre kaynakları filtrele"');
    expect(filterSection.indexOf('Derse göre kaynakları filtrele'))
      .toBeLessThan(filterSection.indexOf('Yeni Kaynak Kitap Ekle'));
  });

  it('lets the administrator resource page scroll as one page without a gap above the filters', () => {
    expect(app).toContain("activeTab === 'admin-resources' ? 'tarhan-main--admin-resources' : ''");
    expect(styles).toContain('.tarhan-main.tarhan-main--admin-resources { padding-top: 0; }');
    expect(styles).toContain('.tarhan-main--admin-resources .tarhan-resource-sidebar { position: static; max-height: none; }');
    expect(resourceView).toContain('className="tarhan-resource-list space-y-2.5');
    expect(styles).toContain('.tarhan-main--admin-resources .tarhan-resource-list { min-height: auto; flex: initial; overflow: visible; padding-right: 0; }');
  });
});
