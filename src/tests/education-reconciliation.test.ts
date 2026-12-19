import {describe, expect, it, vi} from 'vitest';
import {resolveEducationLevelSelection} from '../utils/educationLevel';
import {getSchoolYearQuestionTotals, legacyQuestionMetrics} from '../utils/testHomeworkMetrics';
import {academicRestRequest} from '../../api/_lib/middleSchoolRest';
import {issueSession, selectSessionEducationLevel, sessionEducationLevel} from '../../api/_lib/session';
import {isEducationLevelSelectionEnabled} from '../../api/_lib/educationLevelAccess';
import type {StudyRecord} from '../types';

describe('education pilot integration', () => {
  it('requires an explicit choice for two levels and discards expired grants', () => {
    expect(resolveEducationLevelSelection(['MIDDLE_SCHOOL', 'HIGH_SCHOOL'], undefined).activeLevel).toBeNull();
    expect(resolveEducationLevelSelection(['MIDDLE_SCHOOL'], 'HIGH_SCHOOL').activeLevel).toBe('MIDDLE_SCHOOL');
    expect(resolveEducationLevelSelection([], 'HIGH_SCHOOL').activeLevel).toBeNull();
  });
  it('never enables the pilot for production', () => {
    try {
      vi.stubEnv('VERCEL', '1');
      vi.stubEnv('VERCEL_ENV', 'production');
      vi.stubEnv('VERCEL_TARGET_ENV', 'production');
      vi.stubEnv('EDUCATION_LEVEL_SELECTION_ENABLED', 'true');
      expect(isEducationLevelSelectionEnabled()).toBe(false);
    } finally { vi.unstubAllEnvs(); }
  });
  it('binds selection to one authenticated session', async () => {
    try {
      vi.stubEnv('AUTH_SESSION_SECRET', 'fixture-only');
      let cookie = '';
      const res = {setHeader: (_key: string, value: string) => {cookie = value.split(';')[0];}};
      await issueSession(res, {id:'teacher'});
      const first = cookie;
      expect(selectSessionEducationLevel({headers:{cookie:first}}, res, 'HIGH_SCHOOL')).toBe(true);
      const level = cookie;
      expect(sessionEducationLevel({headers:{cookie:first+'; '+level}})).toBe('HIGH_SCHOOL');
      await issueSession(res, {id:'teacher'});
      expect(sessionEducationLevel({headers:{cookie:cookie+'; '+level}})).toBeUndefined();
    } finally { vi.unstubAllEnvs(); }
  });
  it('applies the selected scope to academic reads and writes', () => {
    const origin = 'https://example.invalid';
    const [url, init] = academicRestRequest(origin+'/rest/v1/tasks', {method:'PATCH',body:'{"education_level":"MIDDLE_SCHOOL"}'}, origin, 'HIGH_SCHOOL');
    expect(String(url)).toContain('education_level=eq.HIGH_SCHOOL');
    expect(JSON.parse(String(init?.body)).education_level).toBe('HIGH_SCHOOL');
  });
  it('avoids counting test tasks as legacy work and starts the school year in September', () => {
    expect(legacyQuestionMetrics([{id:'t',taskType:'TEST_TARGET'}], [{dailyTaskId:'t'}]).records).toHaveLength(0);
    const records = ['2026-08-31','2026-09-01','2026-10-02'].map(recordDate => ({recordDate,actualQuestionCount:5} as StudyRecord));
    expect(getSchoolYearQuestionTotals([],records,'2026-10-01')).toEqual({academicYear:'2026–2027',total:5});
  });
});
