/**
 * Password Security & Cryptographic Utilities
 * 
 * ARCHITECTURAL JUSTIFICATION (Requirement 5):
 * Raw SHA-256 without salt is NOT secure for passwords because:
 *  1. Rainbow Tables: Pre-computed tables can reverse common SHA-256 hashes instantly.
 *  2. High-Speed Brute Force: Modern GPUs can compute billions of raw SHA-256 hashes per second.
 *  3. Identical Hashes: Two users with the same password have identical hashes.
 * 
 * SOLUTION:
 * We employ PBKDF2 (Password-Based Key Derivation Function 2) using HMAC-SHA256
 * with a unique 16-byte cryptographically random salt per user and 100,000 iterations.
 * Format: "pbkdf2$<iterations>$<saltHex>$<derivedKeyHex>"
 */

const DEFAULT_ITERATIONS = 100000;
const KEY_LENGTH_BITS = 256;
const SALT_LENGTH_BYTES = 16;

/**
 * Converts ArrayBuffer to Hex string
 */
function bufferToHex(buffer: ArrayBuffer): string {
  const byteArray = new Uint8Array(buffer);
  return Array.from(byteArray)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Converts Hex string to Uint8Array
 */
function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

/**
 * Constant-time comparison between two strings to prevent timing attacks
 */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Derives a key using Web Crypto PBKDF2
 */
async function derivePbkdf2Key(password: string, saltBytes: Uint8Array, iterations: number): Promise<string> {
  const encoder = new TextEncoder();
  const passwordKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    passwordKey,
    KEY_LENGTH_BITS
  );

  return bufferToHex(derivedBits);
}

/**
 * Hashes a plaintext password securely using PBKDF2-HMAC-SHA256 + Salt
 * Format: pbkdf2$100000$<saltHex>$<hashHex>
 */
export async function hashPassword(password: string, customSalt?: string): Promise<string> {
  if (!password) {
    throw new Error('Şifre boş olamaz.');
  }

  let saltBytes: Uint8Array;
  if (customSalt) {
    saltBytes = hexToBytes(customSalt);
  } else {
    saltBytes = new Uint8Array(SALT_LENGTH_BYTES);
    crypto.getRandomValues(saltBytes);
  }

  const saltHex = bufferToHex(saltBytes.buffer);
  const derivedKeyHex = await derivePbkdf2Key(password, saltBytes, DEFAULT_ITERATIONS);

  return `pbkdf2$${DEFAULT_ITERATIONS}$${saltHex}$${derivedKeyHex}`;
}

/**
 * Verifies a plaintext password against a stored PBKDF2 hash string
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash) {
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') {
    // Unsupported or legacy hash format
    return false;
  }

  const iterations = parseInt(parts[1], 10);
  const saltHex = parts[2];
  const expectedKeyHex = parts[3];

  if (isNaN(iterations) || !saltHex || !expectedKeyHex) {
    return false;
  }

  const saltBytes = hexToBytes(saltHex);
  const computedKeyHex = await derivePbkdf2Key(password, saltBytes, iterations);

  return timingSafeEqual(computedKeyHex, expectedKeyHex);
}

/**
 * Synchronous lightweight fallback for unit tests or environments without WebCrypto async
 */
export function simpleSaltedHashSync(password: string, salt: string = 'app-salt'): string {
  let hash = 0;
  const str = `${salt}:${password}:${salt}`;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return `sync$${Math.abs(hash).toString(16)}`;
}
