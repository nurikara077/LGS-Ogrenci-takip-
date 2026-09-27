import {createActorAssertion} from '../../api/_lib/actorAssertion';
import {afterEach, describe, expect, it, vi} from 'vitest';

describe('actor assertion', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('creates a short-lived signed payload for the session actor', () => {
    vi.stubEnv('ACTOR_ASSERTION_SECRET', 'test-assertion-secret');
    vi.stubEnv('ACTOR_ASSERTION_AUDIENCE', 'lgs-ogrenci-takip-sheets');
    vi.stubEnv('ACTOR_ASSERTION_TTL_SECONDS', '60');

    const assertion = createActorAssertion('teacher-a');
    const [encodedPayload, signature] = assertion.split('.');
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));

    expect(payload).toMatchObject({
      sub: 'teacher-a',
      aud: 'lgs-ogrenci-takip-sheets',
    });
    expect(payload.exp - payload.iat).toBe(60);
    expect(payload.nonce).toEqual(expect.any(String));
    expect(signature).toEqual(expect.any(String));
  });

  it('fails closed when the server-only signing secret is missing', () => {
    vi.stubEnv('ACTOR_ASSERTION_SECRET', '');
    expect(() => createActorAssertion('teacher-a')).toThrow('ACTOR_ASSERTION_SECRET');
  });
});
