import {afterEach, describe, expect, it, vi} from 'vitest';
vi.mock('../../api/_lib/session.js', () => ({sessionUserId: () => 'verified-user'}));
vi.mock('../../api/_lib/firstLoginGuard.js', () => ({requireCompletedPasswordChange: async () => 'verified-user'}));
import handler from '../../api/data.js';
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe('retired credential migration diagnostic', () => {
  it.each(['production', 'development', 'test'])('never contacts an upstream in %s', async (environment) => {
    vi.stubEnv('NODE_ENV', environment);
    const fetchMock = vi.fn(() => { throw new Error('Unexpected upstream request'); });
    vi.stubGlobal('fetch', fetchMock);
    const response = {code: 200, body: undefined as unknown, status(code: number) {this.code = code; return this;}, json(body: unknown) {this.body = body; return this;}, setHeader: vi.fn()};
    await handler({method: 'POST', body: {action: 'authCredentialMigrationDiagnostic'}}, response);
    expect(response.code).toBe(410);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
