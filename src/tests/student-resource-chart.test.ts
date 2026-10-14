import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const studentResourceView = readFileSync(
  resolve(process.cwd(), 'src/components/student/StudentResourcesView.tsx'),
  'utf8'
);

describe('student resource page chart', () => {
  it('removes the resource homework chart while preserving per-book progress', () => {
    expect(studentResourceView).not.toContain('recharts');
    expect(studentResourceView).not.toContain('resourceHomeworkChartData');
    expect(studentResourceView).not.toContain('Kaynaklara Göre Sayfa Ödevi');
    expect(studentResourceView).toContain('Ödev sayfalarının ilerlemesi');
    expect(studentResourceView).toContain('const homeworkProgress = resourceHomeworkProgress(book.id)');
  });
});
