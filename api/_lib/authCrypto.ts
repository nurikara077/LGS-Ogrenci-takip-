import { promisify } from 'node:util';
import { pbkdf2, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

// Server-side deny rule only. Never issue this credential.
const retiredPassword = '12345';
export const isRetiredPassword = (value: string) => value === retiredPassword;
const derive = promisify(pbkdf2);

// Keep the on-demand aggregate off the main event loop.
export async function usesRetiredPassword(storedHash: string): Promise<boolean> {
  const [algorithm, rounds, salt, encoded, ...extra] = storedHash.split('$');
  const iterations = Number(rounds);
  if (algorithm !== 'pbkdf2' || extra.length || !Number.isSafeInteger(iterations)
    || iterations < 1000 || !/^[a-f0-9]+$/i.test(salt) || salt.length % 2
    || !/^[a-f0-9]{64}$/i.test(encoded)) throw Error('Unsupported credential format');
  const derived = await derive(retiredPassword, Buffer.from(salt, 'hex'), iterations, PASSWORD_BYTES, 'sha256');
  return timingSafeEqual(derived, Buffer.from(encoded, 'hex'));
}

export const PASSWORD_ITERATIONS = 120_000;
export const PASSWORD_BYTES = 32;

// Only the successful creation response carries the plaintext, never a profile.
export function issueInitialCredential() {
  const initialPassword = randomBytes(18).toString('base64url');
  return {initialPassword, passwordHash: hashPbkdf2Password(initialPassword)};
}

export function hashPbkdf2Password(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = pbkdf2Sync(password, Buffer.from(salt, 'hex'), PASSWORD_ITERATIONS, PASSWORD_BYTES, 'sha256');
  return `pbkdf2$${PASSWORD_ITERATIONS}$${salt}$${derivedKey.toString('hex')}`;
}

export function verifyPbkdf2Password(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4) return false;
  const [algorithm, iterStr, salt, expectedHashHex] = parts;
  if (algorithm !== 'pbkdf2' || !iterStr || !salt || !expectedHashHex) return false;

  const iterations = parseInt(iterStr, 10);
  if (isNaN(iterations) || iterations < 1000) return false;

  try {
    const derivedKey = pbkdf2Sync(password, Buffer.from(salt, 'hex'), iterations, expectedHashHex.length / 2, 'sha256');
    const expectedBuffer = Buffer.from(expectedHashHex, 'hex');
    if (derivedKey.length !== expectedBuffer.length) return false;
    return timingSafeEqual(derivedKey, expectedBuffer);
  } catch {
    return false;
  }
}
