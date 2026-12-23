import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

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
