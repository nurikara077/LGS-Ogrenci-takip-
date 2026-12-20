import {afterEach, expect, it, vi} from 'vitest';
import {auditValue} from '../utils/auditValue';
import {lgsPortalScope} from '../../api/_lib/lgsTeacherScope';

afterEach(() => vi.unstubAllEnvs());

it('renders structured status changes as text and preserves zero and false', () => {
  expect(auditValue({verificationStatus:'VERIFIED'})).toBe('Onay durumu: VERIFIED');
  expect(auditValue([0,false,null])).toBe('0, false, (boş)');
});

it('limits the legacy staging portal to middle school without changing production queries', () => {
  const query = {eq: vi.fn().mockReturnThis()};
  vi.stubEnv('VERCEL_PROJECT_ID','prj_AcaZNUogGu4WCmt7aP1fQDcXObpV');
  vi.stubEnv('VERCEL_ENV','production');
  expect(lgsPortalScope(query)).toBe(query);
  expect(query.eq).not.toHaveBeenCalled();
  vi.stubEnv('VERCEL_ENV','preview');
  expect(lgsPortalScope(query)).toBe(query);
  expect(query.eq).toHaveBeenCalledWith('education_level','MIDDLE_SCHOOL');
});
