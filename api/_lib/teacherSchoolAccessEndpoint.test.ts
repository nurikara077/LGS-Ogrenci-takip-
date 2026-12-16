import {beforeEach, describe, expect, it, vi} from 'vitest';
const {passwordGuard, previewEnabled, readAccess} = vi.hoisted(() => ({
  passwordGuard: vi.fn(), previewEnabled: vi.fn(), readAccess: vi.fn(),
}));
vi.mock('./firstLoginGuard.js', () => ({requireCompletedPasswordChange: passwordGuard}));
vi.mock('./teacherSchoolAccess.js', () => ({
  isTeacherSchoolAccessPreviewEnabled: previewEnabled,
  readEffectiveTeacherSchoolAccess: readAccess,
}));
import handler from '../data.js';
import {SupabaseActorAuthenticationError} from './supabaseActor.js';

function response() {
  const res = {status: vi.fn(), json: vi.fn(), setHeader: vi.fn()};
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}
beforeEach(() => {
  vi.resetAllMocks();
  passwordGuard.mockResolvedValue('session-teacher');
  previewEnabled.mockReturnValue(true);
});
describe('authenticated staging school access endpoint', () => {
  const body = {action: 'teacher-school-access-preview', userId: 'forged-other-user', organizationId: 'forged-org'};
  it('uses only the verified session ID, not request fields, and disables caching', async () => {
    const data = {allowedLevels: ['HIGH_SCHOOL'], defaultLevel:'HIGH_SCHOOL', status:'READY'};
    readAccess.mockResolvedValue(data);
    const res = response();
    await handler({method:'POST',body},res);
    expect(readAccess).toHaveBeenCalledExactlyOnceWith('session-teacher');
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({success:true,data});
  });
  it('does not invoke the reader outside staging', async () => {
    previewEnabled.mockReturnValue(false);
    const res = response();
    await handler({method:'POST',body},res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(readAccess).not.toHaveBeenCalled();
  });
  it('does not invoke the reader without an authenticated completed-password session', async () => {
    passwordGuard.mockResolvedValue(undefined);
    await handler({method:'POST',body},response());
    expect(readAccess).not.toHaveBeenCalled();
  });
  it('rejects non-teachers without leaking database details', async () => {
    readAccess.mockRejectedValue(new SupabaseActorAuthenticationError('private diagnostic'));
    const res = response();
    await handler({method:'POST',body},res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('private diagnostic');
  });
  it('fails closed on data read failure and does not return raw error details', async () => {
    readAccess.mockRejectedValue(new Error('private diagnostic'));
    const res = response();
    await handler({method:'POST',body},res);
    expect(res.status).toHaveBeenCalledWith(502);
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('private diagnostic');
  });
});
