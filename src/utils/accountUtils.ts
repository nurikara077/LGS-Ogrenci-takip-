export const USER_EMAIL_DOMAIN = '@tarhankoleji.k12.tr';

const TURKISH_CHARACTER_MAP: Record<string, string> = {
  ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', İ: 'i', ö: 'o', Ö: 'o',
  ş: 's', Ş: 's', ü: 'u', Ü: 'u',
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailLocalPart(fullName: string): string {
  return fullName
    .trim()
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (character) => TURKISH_CHARACTER_MAP[character] || character)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/\.+/g, '.')
    .replace(/^\.|\.$/g, '');
}

export function createUniqueUserEmail(fullName: string, existingEmails: string[]): string {
  const base = emailLocalPart(fullName) || 'kullanici';
  const existing = new Set(existingEmails.map(normalizeEmail));
  let suffix = 1;
  let localPart = base;
  let email = `${localPart}${USER_EMAIL_DOMAIN}`;
  while (existing.has(email)) {
    suffix += 1;
    localPart = `${base}${suffix}`;
    email = `${localPart}${USER_EMAIL_DOMAIN}`;
  }
  return email;
}
