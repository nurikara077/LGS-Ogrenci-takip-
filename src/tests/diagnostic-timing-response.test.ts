import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const code = readFileSync('Code.gs', 'utf8');
const timingSource = code.slice(
  code.indexOf('function createTeacherArchiveTiming'),
  code.indexOf('function prepareTeacherArchiveBatch'),
);
const phases = [
  'authorization',
  'lockAcquisition',
  'initialPlan',
  'prepareUsers',
  'prepareRelations',
  'prepareClassRelations',
  'prepareResourceAssignments',
  'prepareTasks',
  'prepareTotal',
  'writeUsers',
  'writeRelations',
  'writeClassRelations',
  'writeResourceAssignments',
  'writeTasks',
  'writeTotal',
  'residualPlan',
  'residualVerification',
  'cacheInvalidation',
  'audit',
  'total',
];

describe('TEACHER_ARCHIVE diagnostic timing response', () => {
  it('uses request-local timing and adds it only to the execute result', () => {
    expect(code).toContain('createTeacherArchiveTiming');
    expect(code).toContain('teacherArchiveDiagnosticTiming');
    expect(code).toContain('diagnosticTiming: timing ? teacherArchiveDiagnosticTiming(timing) : undefined');
    expect(code).toContain('operation: "TEACHER_ARCHIVE"');
    expect(code).toContain('var timing = operation === "TEACHER_ARCHIVE" ? createTeacherArchiveTiming() : null;');
  });

  it('whitelists every stable phase key', () => {
    phases.forEach((phase) => {
      expect(code).toContain(`${phase}:`);
    });
  });

  it('does not add diagnostic I/O or sensitive object forwarding', () => {
    expect(timingSource).not.toContain('PropertiesService');
    expect(timingSource).not.toContain('getSheet(');
    expect(timingSource).not.toContain('diagnosticTiming: data');
    expect(timingSource).not.toContain('diagnosticTiming: latest');
    expect(timingSource).not.toContain('diagnosticTiming: auth');
    expect(timingSource).not.toContain('teacherId');
    expect(timingSource).not.toContain('organizationId');
    expect(timingSource).not.toContain('archiveIds');
    expect(timingSource).not.toContain('targetIds');
  });
});
