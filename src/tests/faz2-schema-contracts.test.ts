import { describe, it, expect } from 'vitest';
import { SHEETS_SCHEMA, MIGRATION_DEPENDENCY_SEQUENCE } from '../schema/sheetsSchema';
import { calculateBookProgress } from '../utils/bookProgress';
import { hashPassword, verifyPassword, timingSafeEqual } from '../utils/cryptoUtils';

describe('FAZ 2: Google Sheets Schema, Contracts & Security Tests', () => {
  describe('1. Google Sheets Schema & Dependency Integrity', () => {
    const requiredSheets = [
      'Organization',
      'Users',
      'TeacherProfiles',
      'StudentProfiles',
      'TeacherStudentRelations',
      'TeacherClassRelations',
      'Classes',
      'Subjects',
      'Resources',
      'ResourceTopics',
      'TeacherResources',
      'StudentResources',
      'StudentCompletedPages',
      'WeeklyPlans',
      'DailyTasks',
      'StudyRecords',
      'Notifications',
      'AuditLogs',
      'AppSettings',
    ];

    it('Tüm 19 zorunlu sayfa şemada eksiksiz tanımlanmalıdır', () => {
      const definedSheets = Object.keys(SHEETS_SCHEMA);
      expect(definedSheets.length).toBe(19);
      requiredSheets.forEach((sheet) => {
        expect(definedSheets).toContain(sheet);
        expect(SHEETS_SCHEMA[sheet].primaryKey).toBeDefined();
        expect(SHEETS_SCHEMA[sheet].columns.length).toBeGreaterThan(0);
      });
    });

    it('Migration topological dependency sırası 19 sayfayı eksiksiz ve doğru sırada içermelidir', () => {
      expect(MIGRATION_DEPENDENCY_SEQUENCE.length).toBe(19);
      // Organization first
      expect(MIGRATION_DEPENDENCY_SEQUENCE[0]).toBe('Organization');
      // Users before profiles
      expect(MIGRATION_DEPENDENCY_SEQUENCE.indexOf('Users')).toBeLessThan(
        MIGRATION_DEPENDENCY_SEQUENCE.indexOf('TeacherProfiles')
      );
      expect(MIGRATION_DEPENDENCY_SEQUENCE.indexOf('Users')).toBeLessThan(
        MIGRATION_DEPENDENCY_SEQUENCE.indexOf('StudentProfiles')
      );
      // Profiles before relations
      expect(MIGRATION_DEPENDENCY_SEQUENCE.indexOf('TeacherProfiles')).toBeLessThan(
        MIGRATION_DEPENDENCY_SEQUENCE.indexOf('TeacherStudentRelations')
      );
      expect(MIGRATION_DEPENDENCY_SEQUENCE.indexOf('StudentProfiles')).toBeLessThan(
        MIGRATION_DEPENDENCY_SEQUENCE.indexOf('TeacherStudentRelations')
      );
      // Resources before topics & student resources
      expect(MIGRATION_DEPENDENCY_SEQUENCE.indexOf('Resources')).toBeLessThan(
        MIGRATION_DEPENDENCY_SEQUENCE.indexOf('ResourceTopics')
      );
      expect(MIGRATION_DEPENDENCY_SEQUENCE.indexOf('Resources')).toBeLessThan(
        MIGRATION_DEPENDENCY_SEQUENCE.indexOf('StudentResources')
      );
      // Tasks before StudyRecords
      expect(MIGRATION_DEPENDENCY_SEQUENCE.indexOf('DailyTasks')).toBeLessThan(
        MIGRATION_DEPENDENCY_SEQUENCE.indexOf('StudyRecords')
      );
      // StudyRecords before StudentCompletedPages
      expect(MIGRATION_DEPENDENCY_SEQUENCE.indexOf('StudyRecords')).toBeLessThan(
        MIGRATION_DEPENDENCY_SEQUENCE.indexOf('StudentCompletedPages')
      );
    });
  });

  describe('2. Book Progress Calculation Engine (totalPages Rule)', () => {
    it('240 sayfalık kitabın 1-40 sayfaları atanıp 20 sayfa tamamlandığında ilerleme %50 DEĞİL, %8.3 olmalıdır', () => {
      // 20 unique completed pages
      const completedPages = Array.from({ length: 20 }, (_, i) => i + 1); // 1..20
      const result = calculateBookProgress({
        completedPageNumbers: completedPages,
        totalPages: 240,
        assignedStartPage: 1,
        assignedEndPage: 40,
      });

      // (20 / 240) * 100 = 8.333... -> 8.3%
      expect(result.percentage).toBe(8.3);
      expect(result.completedCount).toBe(20);
      expect(result.totalCount).toBe(240);
      expect(result.remainingCount).toBe(220);

      // Slice metrics can be tracked separately without breaking total progress
      expect(result.assignedTotalPages).toBe(40);
      expect(result.assignedCompletedCount).toBe(20);
      expect(result.assignedPercentage).toBe(50.0);
    });

    it('Mükerrer ve geçersiz sayfa numaraları filtrelenmelidir', () => {
      const result = calculateBookProgress({
        completedPageNumbers: [5, 5, 5, 12, 12, -1, 0, 999], // 999 is outside totalPages 100
        totalPages: 100,
      });

      expect(result.completedPages).toEqual([5, 12]);
      expect(result.completedCount).toBe(2);
      expect(result.percentage).toBe(2.0);
    });
  });

  describe('3. Password Hashing & Security Verification', () => {
    it('Şifre hash PBKDF2 formatında (pbkdf2$100000$salt$hash) olmalıdır', async () => {
      const password = 'GuvenliSifre.12345';
      const hash = await hashPassword(password);

      expect(hash.startsWith('pbkdf2$100000$')).toBe(true);
      const parts = hash.split('$');
      expect(parts.length).toBe(4);
      expect(parts[2].length).toBe(32); // 16 bytes salt in hex
      expect(parts[3].length).toBe(64); // 256 bits (32 bytes) in hex
    });

    it('Doğru şifre doğrulanmalı, yanlış şifre reddedilmelidir', async () => {
      const password = 'DogruSifre123!';
      const hash = await hashPassword(password);

      const isValid = await verifyPassword(password, hash);
      expect(isValid).toBe(true);

      const isInvalid = await verifyPassword('YanlisSifre456!', hash);
      expect(isInvalid).toBe(false);
    });

    it('timingSafeEqual doğru karşılaştırma yapmalıdır', () => {
      expect(timingSafeEqual('abcdef', 'abcdef')).toBe(true);
      expect(timingSafeEqual('abcdef', 'abcdeg')).toBe(false);
      expect(timingSafeEqual('abcdef', 'abc')).toBe(false);
    });
  });
});
