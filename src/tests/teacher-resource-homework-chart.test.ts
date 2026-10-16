import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

describe('teacher resource homework chart placement', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'), 'utf8');

  it('keeps class and student homework charts visible outside either detail tab', () => {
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

  it('keeps assignment and progress summaries out of resource cards while retaining them in the detail panel', () => {
    const cardStart = source.indexOf('<div className="tarhan-resource-list');
    const cardEnd = source.indexOf('{/* Right Column: Selected Resource Details', cardStart);
    const cardMarkup = source.slice(cardStart, cardEnd);

    expect(cardStart).toBeGreaterThan(-1);
    expect(cardEnd).toBeGreaterThan(cardStart);
    expect(cardMarkup).not.toContain('Kaynakta verilen farklı sayfalar');
    expect(cardMarkup).not.toContain('Sınıf bazında kaynak ödevi:');
    expect(cardMarkup).not.toContain('Özel öğrenci ödevi:');
    expect(cardMarkup).not.toContain('sayfa ödevi kapsamı');
    expect(cardMarkup).not.toContain('Sınıf ·');
    expect(cardMarkup).toContain('{topicsCount} Konu');
    expect(source.slice(cardEnd)).toContain('Atamalar & Öğrenci İlerlemesi');
    expect(source.slice(cardEnd)).toContain('Sınıf Bazında Verilen Ödev');
    expect(source.slice(cardEnd)).toContain('Öğrenci Bazında Verilen Ödev');
  });
});
