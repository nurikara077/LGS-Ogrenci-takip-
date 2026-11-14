import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const studentListSource = readFileSync(resolve(process.cwd(), 'src/components/teacher/StudentList.tsx'), 'utf8');
const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');

describe('teacher student list actions', () => {
  it('keeps student detail access and removes the duplicate row assignment action', () => {
    expect(studentListSource).not.toContain('Ödev Planla');
    expect(studentListSource).not.toContain('onOpenPlannerForStudent');
    expect(studentListSource).toContain('onSelectStudent(student.id)');
    expect(studentListSource.match(/>\s*Detay\s*</g)).toHaveLength(2);
  });

  it('does not pass a planner callback to either student list route', () => {
    const studentListUsages: string[] = appSource.match(/<StudentList[\s\S]*?\/>/g) ?? [];

    expect(studentListUsages).toHaveLength(2);
    expect(studentListUsages.every((usage) => usage.includes('onSelectStudent={handleSelectStudent}'))).toBe(true);
    expect(studentListUsages.every((usage) => !usage.includes('onOpenPlannerForStudent'))).toBe(true);
  });
});