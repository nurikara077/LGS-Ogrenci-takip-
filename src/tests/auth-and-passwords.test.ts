import { afterEach, describe, it, expect, vi } from 'vitest';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import authHandler from '../../api/auth';
import {
  normalizeTurkishChars,
  emailLocalPart,
  createUniqueUserEmail,
} from '../utils/accountUtils';
import {
  hashPbkdf2Password,
  verifyPbkdf2Password,
} from '../../api/authCrypto';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('/api/auth create-user kimlik bilgisi kalıcılığı', () => {
  it('oluşturulan kullanıcının passwordHash ve mustChangePassword alanlarını doğrular', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    let createdPasswordHash = '';
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {
        action: string;
        data?: {passwordHash?: string; mustChangePassword?: boolean};
      };
      if (body.action === 'list' && !createdPasswordHash) {
        return {ok: true, json: async () => ({success: true, data: []})};
      }
      if (body.action === 'create') {
        createdPasswordHash = String(body.data?.passwordHash ?? '');
        return {ok: true, json: async () => ({success: true, data: [{id: 'user-student-1'}]})};
      }
      if (body.action === 'update') {
        expect(body.data).toEqual({passwordHash: createdPasswordHash, mustChangePassword: true});
        return {ok: true, json: async () => ({success: true})};
      }
      return {ok: true, json: async () => ({success: true, data: [{
        id: 'user-student-1',
        email: 'yeni.ogrenci@tarhankoleji.k12.tr',
        fullName: 'Yeni Öğrenci',
        role: 'STUDENT',
        organizationId: 'kurum-1',
        createdAt: '2026-09-11T00:00:00.000Z',
        isActive: true,
        passwordHash: createdPasswordHash,
        mustChangePassword: true,
      }]})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result: {statusCode?: number; body?: unknown; status: (code: number) => typeof result; json: (body: unknown) => typeof result} = {
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };

    await authHandler({method: 'POST', body: {
      action: 'create-user',
      id: 'user-student-1',
      fullName: 'Yeni Öğrenci',
      role: 'STUDENT',
      organizationId: 'kurum-1',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(createdPasswordHash).toMatch(/^pbkdf2\$120000\$/);
    expect(result.body).toMatchObject({success: true, user: {id: 'user-student-1', mustChangePassword: true}});
  });

  it('şifre değişikliğini tekrar okuyup doğrular ve string boolean alanlarını işler', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubEnv('GOOGLE_SHEETS_API_URL', 'https://example.test/apps-script');
    const salt = randomBytes(16);
    const initialHash = `pbkdf2$120000$${salt.toString('hex')}$${pbkdf2Sync('12345', salt, 120_000, 32, 'sha256').toString('hex')}`;
    let persistedHash = initialHash;
    let mustChangePassword: boolean | string = 'TRUE';
    const fetchMock = vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
      const body = JSON.parse(String(options?.body)) as {
        action: string;
        data?: {passwordHash?: string; mustChangePassword?: boolean};
      };
      if (body.action === 'update') {
        persistedHash = String(body.data?.passwordHash ?? '');
        mustChangePassword = body.data?.mustChangePassword ?? true;
        return {ok: true, json: async () => ({success: true})};
      }
      return {ok: true, json: async () => ({success: true, data: [{
        id: 'user-student-1',
        email: 'yeni.ogrenci@tarhankoleji.k12.tr',
        fullName: 'Yeni Öğrenci',
        role: 'STUDENT',
        organizationId: 'kurum-1',
        createdAt: '2026-09-11T00:00:00.000Z',
        isActive: 'TRUE',
        passwordHash: persistedHash,
        mustChangePassword,
      }]})};
    });
    vi.stubGlobal('fetch', fetchMock);
    const result: {statusCode?: number; body?: unknown; status: (code: number) => typeof result; json: (body: unknown) => typeof result} = {
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };

    await authHandler({method: 'POST', body: {
      action: 'change-password',
      id: 'user-student-1',
      email: 'yeni.ogrenci@tarhankoleji.k12.tr',
      newPassword: 'YeniGucluSifre*2026',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [, iterations, persistedSalt, expectedHash] = persistedHash.split('$');
    const actualHash = pbkdf2Sync(
      'YeniGucluSifre*2026',
      Buffer.from(persistedSalt, 'hex'),
      Number(iterations),
      expectedHash.length / 2,
      'sha256',
    ).toString('hex');
    expect(actualHash).toBe(expectedHash);
    expect(result.body).toMatchObject({
      success: true,
      user: {id: 'user-student-1', isActive: true, mustChangePassword: false},
    });
  });
});

describe('/api/auth login kararlılığı', () => {
  function apiHash(password: string): string {
    const salt = randomBytes(16);
    return `pbkdf2$120000$${salt.toString('hex')}$${pbkdf2Sync(password, salt, 120_000, 32, 'sha256').toString('hex')}`;
  }

  function mockResponse() {
    const result: {statusCode?: number; body?: unknown; status: (code: number) => typeof result; json: (body: unknown) => typeof result} = {
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
    };
    return result;
  }

  it('ilk giriş kullanıcısını başlangıç parolası ve string TRUE alanlarıyla kabul eder', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => ({success: true, data: [{
      id: 'user-student-1',
      email: 'ilk.giris@tarhankoleji.k12.tr',
      fullName: 'İlk Giriş',
      role: 'STUDENT',
      createdAt: '2026-09-11T00:00:00.000Z',
      isActive: 'TRUE',
      passwordHash: apiHash('12345'),
      mustChangePassword: 'TRUE',
    }]})})));
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: ' ILK.GIRIS@TARHANKOLEJI.K12.TR ',
      password: '12345',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, user: {isActive: true, mustChangePassword: true}});
  });

  it('şifresi değiştirilmiş kullanıcıda başlangıç parolasını reddeder, yeni parolayı kabul eder', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const changedHash = apiHash('YeniGucluSifre*2026');
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => ({success: true, data: [{
      id: 'user-student-1',
      email: 'degismis@tarhankoleji.k12.tr',
      fullName: 'Şifresi Değişmiş',
      role: 'STUDENT',
      createdAt: '2026-09-11T00:00:00.000Z',
      isActive: 'TRUE',
      passwordHash: changedHash,
      mustChangePassword: 'FALSE',
    }]})})));

    const initialPasswordResult = mockResponse();
    await authHandler({method: 'POST', body: {
      email: 'degismis@tarhankoleji.k12.tr', password: '12345',
    }}, initialPasswordResult);
    expect(initialPasswordResult.statusCode).toBe(401);

    const changedPasswordResult = mockResponse();
    await authHandler({method: 'POST', body: {
      email: 'degismis@tarhankoleji.k12.tr', password: 'YeniGucluSifre*2026',
    }}, changedPasswordResult);
    expect(changedPasswordResult.statusCode).toBe(200);
    expect(changedPasswordResult.body).toMatchObject({success: true, user: {mustChangePassword: false}});
  });

  it('aynı e-postalı pasif satır önce gelse bile aktif kullanıcıyla giriş yapar', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test-token');
    const activeHash = apiHash('AktifSifre*2026');
    vi.stubGlobal('fetch', vi.fn(async () => ({ok: true, json: async () => ({success: true, data: [
      {
        id: 'user-inactive',
        email: 'ortak@tarhankoleji.k12.tr',
        fullName: 'Pasif Kayıt',
        role: 'STUDENT',
        createdAt: '2026-09-10T00:00:00.000Z',
        isActive: 'FALSE',
        passwordHash: apiHash('EskiSifre'),
        mustChangePassword: 'FALSE',
      },
      {
        id: 'user-active',
        email: 'ortak@tarhankoleji.k12.tr',
        fullName: 'Aktif Kayıt',
        role: 'STUDENT',
        createdAt: '2026-09-11T00:00:00.000Z',
        isActive: 'TRUE',
        passwordHash: activeHash,
        mustChangePassword: 'FALSE',
      },
    ]})})));
    const result = mockResponse();

    await authHandler({method: 'POST', body: {
      email: 'ortak@tarhankoleji.k12.tr', password: 'AktifSifre*2026',
    }}, result);

    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({success: true, user: {id: 'user-active', isActive: true}});
  });

  it('admin fallback giriş davranışını korur', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
    vi.stubEnv('ADMIN_PASSWORD_HASH', '');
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
  it('Varsayılan şifre 12345 için güvenli PBKDF2 hash üretmeli ve doğrulamalı', () => {
    const hash = hashPbkdf2Password('12345');
    expect(hash).toMatch(/^pbkdf2\$120000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);

    // Doğru şifre başarılı doğrulanmalı
    expect(verifyPbkdf2Password('12345', hash)).toBe(true);

    // Yanlış şifre reddedilmeli
    expect(verifyPbkdf2Password('yanlis_sifre', hash)).toBe(false);
    expect(verifyPbkdf2Password('123456', hash)).toBe(false);
    expect(verifyPbkdf2Password('', hash)).toBe(false);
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
