import {afterEach, describe, it, expect, vi} from 'vitest';
import authHandler from '../../api/auth';
import {
  normalizeTurkishChars,
  emailLocalPart,
  createUniqueUserEmail,
} from '../utils/accountUtils';
import {
  generateTemporaryPassword,
  hashPbkdf2Password,
  verifyPbkdf2Password,
} from '../../api/_lib/authCrypto';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('/api/auth login kararlılığı', () => {
  function mockResponse() {
    const result: {setHeader: () => void; statusCode?: number; body?: unknown; status: (code: number) => typeof result; json: (body: unknown) => typeof result} = {
      setHeader() {},
    status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    return result;
  }

  it('admin fallback giriş davranışını korur', async () => {
    vi.stubEnv('AUTH_SESSION_SECRET', 'unit-test-session-secret');
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ADMIN_PASSWORD_HASH', '');
    vi.stubEnv('NODE_ENV', 'development');
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'nuri.kara@tarhankoleji.k12.tr', password: '12345',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({
      success: true,
      user: {id: 'admin-nuri-kara', role: 'INSTITUTE_ADMIN', mustChangePassword: false},
    });
  });

});

describe('Otomatik E-posta Üretimi ve Türkçe Karakter Normalizasyonu', () => {
  it('Türkçe karakterleri kurallara uygun olarak İngilizce karşılıklarına dönüştürmeli', () => {
    // ç->c, ğ->g, ı->i, ö->o, ş->s, ü->u, İ->i, I->i, Ç->c, Ğ->g, Ö->o, Ş->s, Ü->u
    expect(normalizeTurkishChars('çğışöüÇĞİŞÖÜ')).toBe('cgisoucgisou');
    expect(normalizeTurkishChars('Nuri Kara')).toBe('nuri kara');
    expect(normalizeTurkishChars('Yusuf Eren Kara')).toBe('yusuf eren kara');
    expect(normalizeTurkishChars('Şule Çağlar')).toBe('sule caglar');
    expect(normalizeTurkishChars('Ömür Özgül')).toBe('omur ozgul');
  });

  it('Ad-soyaddan doğru yerel e-posta parçası oluşturmalı', () => {
    expect(emailLocalPart('Nuri Kara')).toBe('nuri.kara');
    expect(emailLocalPart('Yusuf Eren Kara')).toBe('yusuf.eren.kara');
    expect(emailLocalPart('Çağla Öztürk')).toBe('cagla.ozturk');
    expect(emailLocalPart('Ahmet')).toBe('ahmet');
    expect(emailLocalPart('Ali   Veli   Can')).toBe('ali.veli.can');
  });

  it('@tarhankoleji.k12.tr alan adıyla tekil e-posta oluşturmalı', () => {
    const existingEmails = ['nuri.kara@tarhankoleji.k12.tr', 'yusuf.eren.kara@tarhankoleji.k12.tr'];

    // İlk defa eklenen
    const email1 = createUniqueUserEmail('Zeynep Demir', existingEmails);
    expect(email1).toBe('zeynep.demir@tarhankoleji.k12.tr');

    // Çakışan isim (aynı isimde ikinci kişi)
    const emailCollision = createUniqueUserEmail('Nuri Kara', existingEmails);
    expect(emailCollision).toBe('nuri.kara2@tarhankoleji.k12.tr');

    // Üçüncü çakışma
    const emailCollision3 = createUniqueUserEmail('Nuri Kara', [...existingEmails, 'nuri.kara2@tarhankoleji.k12.tr']);
    expect(emailCollision3).toBe('nuri.kara3@tarhankoleji.k12.tr');
  });
});

describe('PBKDF2 Parola Güvenliği ve Hash Doğrulama', () => {
  it('farklı parolalar için güvenli PBKDF2 hash üretmeli ve doğrulamalı', () => {
    const hash = hashPbkdf2Password('12345');
    expect(hash).toMatch(/^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);

    // Doğru şifre başarılı doğrulanmalı
    expect(verifyPbkdf2Password('12345', hash)).toBe(true);

    // Yanlış şifre reddedilmeli
    expect(verifyPbkdf2Password('yanlis_sifre', hash)).toBe(false);
    expect(verifyPbkdf2Password('123456', hash)).toBe(false);
    expect(verifyPbkdf2Password('', hash)).toBe(false);
  });

  it('creates high-entropy unique temporary passwords', () => {
    const first = generateTemporaryPassword();
    const second = generateTemporaryPassword();
    expect(first).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(second).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(first).not.toBe(second);
    expect(first).not.toBe('12345');
  });

  it('Rastgele tuz (salt) nedeniyle aynı şifre için farklı hashler üretilmeli', () => {
    const hash1 = hashPbkdf2Password('12345');
    const hash2 = hashPbkdf2Password('12345');
    expect(hash1).not.toBe(hash2);
    expect(verifyPbkdf2Password('12345', hash1)).toBe(true);
    expect(verifyPbkdf2Password('12345', hash2)).toBe(true);
  });

  it('Farklı ve karmaşık şifreleri de başarıyla hashleyip doğrulamalı', () => {
    const newPassword = 'YeniGucluSifre*2026';
    const hash = hashPbkdf2Password(newPassword);
    expect(verifyPbkdf2Password(newPassword, hash)).toBe(true);
    expect(verifyPbkdf2Password('YeniGucluSifre', hash)).toBe(false);
  });
});
