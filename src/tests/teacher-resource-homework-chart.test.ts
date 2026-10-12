import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

describe('teacher resource homework chart placement', () => {
  it('keeps class and student homework charts visible outside either detail tab', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'), 'utf8');
    const navigationIndex = source.indexOf('Atamalar & Öğrenci İlerlemesi');
    const chartIndex = source.indexOf('aria-label="Kaynak için verilen sayfa ödevleri"');
    const topicsTabIndex = source.indexOf('{detailTab === \'topics\' && (');
    const assignmentsTabIndex = source.indexOf('{detailTab === \'assignments\' && (');

    expect(navigationIndex).toBeGreaterThan(-1);
    expect(chartIndex).toBeGreaterThan(navigationIndex);
    expect(chartIndex).toBeLessThan(topicsTabIndex);
    expect(chartIndex).toBeLessThan(assignmentsTabIndex);
    expect(source.match(/aria-label="Kaynak için verilen sayfa ödevleri"/g)).toHaveLength(1);
    expect(source).toContain('Sınıf Bazında Verilen Ödev');
    expect(source).toContain('Öğrenci Bazında Verilen Ödev');
  });
});
