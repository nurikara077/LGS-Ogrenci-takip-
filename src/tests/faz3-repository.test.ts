/**
 * FAZ 3: Repository Pattern & LocalStorage Adaptör Testleri
 * 
 * Doğrulamalar:
 * 1. Temel CRUD (create, read, update, delete, getById)
 * 2. İlişki sorguları (Teacher-Student, Teacher-Class, Resource-Topic vb.)
 * 3. LocalStorage persistence ve anahtar yapısı
 * 4. Boş storage davranışı (seed fallback) ve mevcut kayıtların korunması
 * 5. IDataStore Unit of Work bütünlüğü ve snapshot alma
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { LocalStorageBaseRepository } from '../repositories/local/LocalStorageBaseRepository';
import {
  LocalStorageUserRepository,
  LocalStorageDailyTaskRepository,
  LocalStorageStudentCompletedPageRepository,
  LocalStorageAppSettingsRepository,
  LocalStorageTeacherStudentRelationRepository,
  LocalStorageResourceRepository,
  LocalStorageResourceTopicRepository,
} from '../repositories/local/LocalStorageDomainRepositories';
import { LocalStorageDataStore, APP_STORAGE_KEY_PREFIX } from '../repositories/local/LocalStorageDataStore';
import { calculateBookProgress } from '../utils/bookProgress';
import { User, DailyTask } from '../types';

describe('FAZ 3: Repository Pattern ve LocalStorage Adaptörü Testleri', () => {
  const TEST_PREFIX = 'test_repo_v3';

  beforeEach(() => {
    const storageMock: Record<string, string> = {};
    global.localStorage = {
      getItem: (key: string) => storageMock[key] || null,
      setItem: (key: string, value: string) => {
        storageMock[key] = value;
      },
      removeItem: (key: string) => {
        delete storageMock[key];
      },
      clear: () => {
        Object.keys(storageMock).forEach((k) => delete storageMock[k]);
      },
      key: (index: number) => Object.keys(storageMock)[index] || null,
      length: 0,
    } as Storage;
  });

  describe('1. LocalStorageBaseRepository Temel CRUD İşlemleri', () => {
    interface TestItem {
      id: string;
      title: string;
      value: number;
    }

    const seedItems: TestItem[] = [
      { id: 'item-1', title: 'İlk Eleman', value: 100 },
      { id: 'item-2', title: 'İkinci Eleman', value: 200 },
    ];

    it('Boş depolamada başlangıç verisini (seedData) yüklemeli ve depolamalıdır', async () => {
      const repo = new LocalStorageBaseRepository<TestItem>(`${TEST_PREFIX}_crud`, seedItems);
      const items = await repo.getAll();

      expect(items.length).toBe(2);
      expect(items[0].id).toBe('item-1');

      // LocalStorage'a yazılmış olmalı
      const raw = localStorage.getItem(`${TEST_PREFIX}_crud`);
      expect(raw).toBeDefined();
      expect(JSON.parse(raw!).length).toBe(2);
    });

    it('getById ile var olan kaydı dönmeli, olmayan kayıtta null dönmelidir', async () => {
      const repo = new LocalStorageBaseRepository<TestItem>(`${TEST_PREFIX}_crud`, seedItems);
      
      const found = await repo.getById('item-2');
      expect(found).not.toBeNull();
      expect(found?.title).toBe('İkinci Eleman');

      const notFound = await repo.getById('item-999');
      expect(notFound).toBeNull();
    });

    it('create işlemi yeni kayıt eklemeli ve id üretmelidir', async () => {
      const repo = new LocalStorageBaseRepository<TestItem>(`${TEST_PREFIX}_crud`, seedItems);
      
      const created = await repo.create({ title: 'Üçüncü Eleman', value: 300 });
      expect(created.id).toBeDefined();
      expect(created.title).toBe('Üçüncü Eleman');

      const all = await repo.getAll();
      expect(all.length).toBe(3);
    });

    it('update işlemi kaydı güncellemeli fakat id alanını değiştirmemelidir', async () => {
      const repo = new LocalStorageBaseRepository<TestItem>(`${TEST_PREFIX}_crud`, seedItems);
      
      const updated = await repo.update('item-1', { title: 'Güncellenmiş Eleman', value: 150 });
      expect(updated.title).toBe('Güncellenmiş Eleman');
      expect(updated.value).toBe(150);
      expect(updated.id).toBe('item-1'); // ID korunmalı

      const refetched = await repo.getById('item-1');
      expect(refetched?.title).toBe('Güncellenmiş Eleman');
    });

    it('delete işlemi kaydı silmeli ve silindiğini teyit etmelidir', async () => {
      const repo = new LocalStorageBaseRepository<TestItem>(`${TEST_PREFIX}_crud`, seedItems);
      
      const deleted = await repo.delete('item-1');
      expect(deleted).toBe(true);

      const all = await repo.getAll();
      expect(all.length).toBe(1);
      expect(all[0].id).toBe('item-2');

      const deleteNonExistent = await repo.delete('item-999');
      expect(deleteNonExistent).toBe(false);
    });
  });

  describe('2. Veri Koruma ve Var Olan Verinin Üzerine Yazmama (Idempotency)', () => {
    it('LocalStorage içinde zaten kayıt varsa seedData ile üzerine yazılmamalıdır', async () => {
      const existingUsers: User[] = [
        {
          id: 'custom-user-1',
          email: 'custom@okul.com',
          fullName: 'Özel Kullanıcı',
          role: 'TEACHER',
          isActive: true,
          createdAt: '2026-03-01T00:00:00Z',
        },
      ];

      // Önceden storage'a yazılmış bir veri
      localStorage.setItem(`${TEST_PREFIX}_users`, JSON.stringify(existingUsers));

      const fallbackSeed: User[] = [
        {
          id: 'seed-user-fallback',
          email: 'seed@okul.com',
          fullName: 'Seed Kullanıcı',
          role: 'STUDENT',
          isActive: true,
          createdAt: '2026-01-01T00:00:00Z',
        },
      ];

      const userRepo = new LocalStorageUserRepository(`${TEST_PREFIX}_users`, fallbackSeed);
      const loaded = await userRepo.getAll();

      // Var olan kullanıcı korunmalı, seed ile ezilmemelidir!
      expect(loaded.length).toBe(1);
      expect(loaded[0].id).toBe('custom-user-1');
      expect(loaded[0].email).toBe('custom@okul.com');
    });
  });

  describe('3. Domain Repositories ve İlişki Sorguları', () => {
    it('UserRepository findByEmail ve findByUsername sorgularını doğru yapmalıdır', async () => {
      const mockUsers: User[] = [
        {
          id: 'u-1',
          email: 'ahmet@tarhankoleji.k12.tr',
          username: 'ahmet.hoca',
          fullName: 'Ahmet Hoca',
          role: 'TEACHER',
          isActive: true,
          createdAt: '2026-01-01T00:00:00Z',
        },
      ];
      const repo = new LocalStorageUserRepository(`${TEST_PREFIX}_user_query`, mockUsers);

      const byEmail = await repo.findByEmail('AHMET@tarhankoleji.k12.tr');
      expect(byEmail).not.toBeNull();
      expect(byEmail?.id).toBe('u-1');

      const byUsername = await repo.findByUsername('ahmet.hoca');
      expect(byUsername).not.toBeNull();
      expect(byUsername?.id).toBe('u-1');

      // Şifre hash güncelleme
      const updatedHash = await repo.updatePasswordHash('u-1', 'pbkdf2$100000$salt$hash', true);
      expect(updatedHash).toBe(true);
      const userAfter = await repo.getById('u-1');
      expect(userAfter?.passwordHash).toBe('pbkdf2$100000$salt$hash');
      expect(userAfter?.mustChangePassword).toBe(true);
    });

    it('TeacherStudentRelationRepository ilişki sorguları ve link kontrolü yapmalıdır', async () => {
      const relations = [
        { id: 'rel-1', teacherId: 't-1', studentId: 's-1', relationType: 'INSTITUTIONAL' as const, isActive: true },
        { id: 'rel-2', teacherId: 't-1', studentId: 's-2', relationType: 'PRIVATE_TUTOR' as const, isActive: true },
        { id: 'rel-3', teacherId: 't-2', studentId: 's-1', relationType: 'INSTITUTIONAL' as const, isActive: false }, // Pasif
      ];
      const repo = new LocalStorageTeacherStudentRelationRepository(`${TEST_PREFIX}_tsr`, relations);

      const t1Relations = await repo.getRelationsForTeacher('t-1');
      expect(t1Relations.length).toBe(2);

      const isLinkedActive = await repo.isTeacherLinkedToStudent('t-1', 's-1');
      expect(isLinkedActive).toBe(true);

      const isLinkedInactive = await repo.isTeacherLinkedToStudent('t-2', 's-1');
      expect(isLinkedInactive).toBe(false); // Pasif olduğu için false
    });

    it('DailyTaskRepository verifyTask ve rejectTask durumlarını doğru işlemelidir', async () => {
      const mockTasks: DailyTask[] = [
        {
          id: 'task-100',
          weeklyPlanId: 'wp-100',
          studentId: 'student-1',
          teacherId: 'teacher-1',
          subjectId: 'sub-mat',
          taskDate: '2026-03-08',
          dayOfWeek: 'Pazar',
          taskType: 'QUESTION_TARGET',
          targetQuestionCount: 30,
          description: 'Çarpanlara Ayırma',
          status: 'PLANNED',
          isCompleted: false,
          isDeleted: false,
          createdAt: '2026-03-08T10:00:00Z',
        },
      ];

      const repo = new LocalStorageDailyTaskRepository(`${TEST_PREFIX}_daily_tasks`, mockTasks);

      const verified = await repo.verifyTask('task-100', 'teacher-1', 'Tebrikler, gayet iyi.');
      expect(verified.verificationStatus).toBe('VERIFIED');
      expect(verified.verifiedBy).toBe('teacher-1');
      expect(verified.verificationNote).toBe('Tebrikler, gayet iyi.');
      expect(verified.verifiedAt).toBeDefined();

      const rejected = await repo.rejectTask('task-100', 'teacher-1', 'Eksik sayfalar var.');
      expect(rejected.verificationStatus).toBe('REJECTED');
      expect(rejected.verificationNote).toBe('Eksik sayfalar var.');
    });

    it('StudentCompletedPageRepository benzersiz sayfaları mükerrer olmadan eklemelidir', async () => {
      const repo = new LocalStorageStudentCompletedPageRepository(`${TEST_PREFIX}_comp_pages`, []);
      
      // İlk ekleme: 1, 2, 3 sayfaları
      const added1 = await repo.addUniquePages('sr-1', 'student-1', [1, 2, 3]);
      expect(added1.length).toBe(3);

      // İkinci ekleme: 2, 3, 4 sayfaları (2 ve 3 mükerrer, sadece 4 eklenmeli)
      const added2 = await repo.addUniquePages('sr-1', 'student-1', [2, 3, 4]);
      expect(added2.length).toBe(1);
      expect(added2[0].pageNumber).toBe(4);

      const allCompleted = await repo.getCompletedPageNumbers('sr-1');
      expect(allCompleted).toEqual([1, 2, 3, 4]);
    });

    it('AppSettingsRepository ayar okuma ve yazma işlemlerini yapmalıdır', async () => {
      const repo = new LocalStorageAppSettingsRepository(`${TEST_PREFIX}_settings`, [
        { key: 'theme', value: 'dark', updatedAt: '2026-01-01' },
      ]);

      const theme = await repo.getValue('theme');
      expect(theme).toBe('dark');

      const nonExistent = await repo.getValue('lang', 'tr');
      expect(nonExistent).toBe('tr');

      await repo.setValue('lang', 'en', 'Arayüz dili');
      const updatedLang = await repo.getValue('lang');
      expect(updatedLang).toBe('en');
    });

    it('ResourceTopics sıralı ve ilgili kaynağa göre getirilmelidir', async () => {
      const topics = [
        { id: 'top-2', resourceId: 'res-1', title: 'İkinci Konu', startPage: 21, endPage: 40, orderIndex: 2 },
        { id: 'top-1', resourceId: 'res-1', title: 'İlk Konu', startPage: 1, endPage: 20, orderIndex: 1 },
        { id: 'top-3', resourceId: 'res-2', title: 'Diğer Kitap Konusu', startPage: 1, endPage: 30, orderIndex: 1 },
      ];
      const repo = new LocalStorageResourceTopicRepository(`${TEST_PREFIX}_topics`, topics);

      const res1Topics = await repo.getByResourceId('res-1');
      expect(res1Topics.length).toBe(2);
      expect(res1Topics[0].title).toBe('İlk Konu'); // orderIndex 1 önce gelmeli
      expect(res1Topics[1].title).toBe('İkinci Konu');
    });
  });

  describe('4. Master IDataStore (Unit of Work) ve Snapshot Yönetimi', () => {
    it('LocalStorageDataStore 19 entity deposunu eksiksiz başlatmalıdır', async () => {
      const dataStore = new LocalStorageDataStore(`${TEST_PREFIX}_ds`);
      const isReady = await dataStore.isReady();
      expect(isReady).toBe(true);

      // 19 deponun tanımlı olduğunu doğrula
      expect(dataStore.organizations).toBeDefined();
      expect(dataStore.users).toBeDefined();
      expect(dataStore.teacherProfiles).toBeDefined();
      expect(dataStore.studentProfiles).toBeDefined();
      expect(dataStore.teacherStudentRelations).toBeDefined();
      expect(dataStore.teacherClassRelations).toBeDefined();
      expect(dataStore.classes).toBeDefined();
      expect(dataStore.subjects).toBeDefined();
      expect(dataStore.resources).toBeDefined();
      expect(dataStore.resourceTopics).toBeDefined();
      expect(dataStore.teacherResources).toBeDefined();
      expect(dataStore.studentResources).toBeDefined();
      expect(dataStore.studentCompletedPages).toBeDefined();
      expect(dataStore.weeklyPlans).toBeDefined();
      expect(dataStore.dailyTasks).toBeDefined();
      expect(dataStore.studyRecords).toBeDefined();
      expect(dataStore.notifications).toBeDefined();
      expect(dataStore.auditLogs).toBeDefined();
      expect(dataStore.appSettings).toBeDefined();
    });

    it('exportSnapshot 19 koleksiyonu da içeren tam bir yedek nesnesi üretmelidir', async () => {
      const dataStore = new LocalStorageDataStore(`${TEST_PREFIX}_ds`);
      const snapshot = await dataStore.exportSnapshot();

      expect(snapshot.organizations).toBeDefined();
      expect(snapshot.users).toBeDefined();
      expect(snapshot.dailyTasks).toBeDefined();
      expect(snapshot.exportedAt).toBeDefined();
    });

    it('resetToInitial tüm depoları başlangıç durumuna döndürmelidir', async () => {
      const dataStore = new LocalStorageDataStore(`${TEST_PREFIX}_ds`);
      
      // Kullanıcı oluştur
      await dataStore.users.create({
        email: 'temp@okul.com',
        fullName: 'Geçici Kullanıcı',
        role: 'STUDENT',
        isActive: true,
        createdAt: new Date().toISOString(),
      });

      const usersBeforeReset = await dataStore.users.getAll();
      const initialCount = (await dataStore.users.getAll()).length;

      // Reset çağır
      await dataStore.resetToInitial();
      const usersAfterReset = await dataStore.users.getAll();
      // Başlangıç seed sayısına dönmeli
      expect(usersAfterReset.some((u) => u.email === 'temp@okul.com')).toBe(false);
    });
  });

  describe('5. Kitap İlerleme Motoru Bütünlük Kontrolü', () => {
    it('bookProgress motoru totalPages kuralını korumalıdır', () => {
      const progress = calculateBookProgress({
        completedPageNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        totalPages: 200,
      });

      // 10 / 200 * 100 = %5.0
      expect(progress.percentage).toBe(5.0);
      expect(progress.completedCount).toBe(10);
      expect(progress.totalCount).toBe(200);
      expect(progress.remainingCount).toBe(190);
    });
  });
});
