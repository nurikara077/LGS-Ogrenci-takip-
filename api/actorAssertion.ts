import {createHmac, randomBytes} from 'node:crypto';

const DEFAULT_AUDIENCE = 'lgs-ogrenci-takip-sheets';
const DEFAULT_TTL_SECONDS = 60;

type ActorAssertionPayload = {
  sub: string;
  aud: string;
  iat: number;
  exp: number;
  nonce: string;
};

function base64url(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

export function createActorAssertion(userId: string): string {
  if (!userId) throw new Error('Actor user ID gerekli.');
  const secret = process.env.ACTOR_ASSERTION_SECRET;
  if (!secret) throw new Error('ACTOR_ASSERTION_SECRET Vercel ortamında tanımlı değil.');

  const now = Math.floor(Date.now() / 1000);
  const configuredTtl = Number.parseInt(process.env.ACTOR_ASSERTION_TTL_SECONDS || '', 10);
  const ttl = Number.isSafeInteger(configuredTtl) && configuredTtl > 0
    ? configuredTtl
    : DEFAULT_TTL_SECONDS;
  const payload: ActorAssertionPayload = {
    sub: userId,
    aud: process.env.ACTOR_ASSERTION_AUDIENCE || DEFAULT_AUDIENCE,
    iat: now,
    exp: now + ttl,
    nonce: randomBytes(16).toString('base64url'),
  };
  const encodedPayload = base64url(JSON.stringify(payload));
  const signature = createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${signature}`;
}
