import {describe, expect, it} from 'vitest';
import {resolveGoogleSheetsSyncResults} from '../context/AppContext';
import {User} from '../types';

const admin: User = {
  id: 'admin-nuri-kara',
  email: 'nuri.kara@tarhankoleji.k12.tr',
  fullName: 'Nuri Kara',
  role: 'INSTITUTE_ADMIN',
  organizationId: 'kurum-1',
  createdAt: '2026-01-01T08:00:00Z',
  isActive: true,
  mustChangePassword: false,
};

const activeStudent: User = {
  id: 'student-active',
  email: 'aktif.ogrenci@tarhankoleji.k12.tr',
  fullName: 'Aktif Öğrenci',
  role: 'STUDENT',
  organizationId: 'kurum-1',
  createdAt: '2026-09-11T08:00:00Z',
  isActive: true,
  mustChangePassword: true,
};

const inactiveStudent: User = {
  ...activeStudent,
  id: 'student-inactive',
  email: 'pasif.ogrenci@tarhankoleji.k12.tr',
  fullName: 'Pasif Öğrenci',
  isActive: false,
};

describe('Google Sheets giriş listesi kararlılığı', () => {
  it('kullanıcı sorgusu hata verirse mevcut users ve studentProfiles state değerlerini korur', () => {
    const result = resolveGoogleSheetsSyncResults(
      {status: 'fulfilled', value: []},
      {status: 'rejected', reason: new Error('Kullanıcı sorgusu başarısız')},
      {status: 'fulfilled', value: []},
      admin,
    );

    expect(result.users).toBeUndefined();
    expect(result.studentProfiles).toBeUndefined();
    expect(result.error).toBeInstanceOf(Error);
  });

  it('organizasyon veya profil sorgusu hata verse de başarılı aktif kullanıcı listesini korur', () => {
    const result = resolveGoogleSheetsSyncResults(
      {status: 'rejected', reason: new Error('Organizasyon sorgusu başarısız')},
      {status: 'fulfilled', value: [activeStudent, inactiveStudent]},
      {status: 'rejected', reason: new Error('Profil sorgusu başarısız')},
      admin,
    );

    expect(result.organizations).toBeUndefined();
    expect(result.users?.map((user) => user.id)).toEqual([admin.id, activeStudent.id]);
    expect(result.studentProfiles).toBeUndefined();
  });

  it('pasif kullanıcıları çıkarır, admini korur ve profilleri aktif userId ile sınırlar', () => {
    const result = resolveGoogleSheetsSyncResults(
      {status: 'fulfilled', value: []},
      {status: 'fulfilled', value: [activeStudent, inactiveStudent]},
      {status: 'fulfilled', value: [
        {id: 'sp-active', userId: activeStudent.id},
        {id: 'sp-inactive', userId: inactiveStudent.id},
      ]},
      admin,
    );

    expect(result.users?.map((user) => user.id)).toEqual([admin.id, activeStudent.id]);
    expect(result.studentProfiles?.map((profile) => profile.id)).toEqual(['sp-active']);
  });
});