import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SupabaseDataStore } from '../repositories/supabase/SupabaseDataStore';
import type { LocalStorageDataStore } from '../repositories/local/LocalStorageDataStore';
const proxy = readFileSync(resolve(process.cwd(), 'api/data.ts'), 'utf8');
const view = readFileSync(resolve(process.cwd(), 'src/components/admin/DataManagementView.tsx'), 'utf8');
const datastore = readFileSync(resolve(process.cwd(), 'src/repositories/supabase/SupabaseDataStore.ts'), 'utf8');
afterEach(() => vi.unstubAllGlobals());

describe('Phase 1-2 data management contract', () => {

  it('routes every data-management payload to its operation entity', () => {
    const expectedMapping = /operation === 'STUDENT_RESOURCE_ASSIGNMENTS'[\s\S]*?'OgrenciKaynakAtamalari'[\s\S]*?operation === 'TEACHER_ARCHIVE'[\s\S]*?'Ogretmenler'[\s\S]*?'OgretmenOgrenciIliskileri'/g;
    expect(datastore.match(expectedMapping)).toHaveLength(2);
    expect(datastore).toContain("data: { operation, ...options }");
    expect(datastore).toContain("data: { operation, ...options, confirmation, planToken }");
  });

  it('keeps data-management feedback local to its own operation state', () => {
    expect(view).toContain('operationError');
    expect(view).toContain('operationSuccess');
    expect(view).toContain('setOperationSuccess(`Önizleme hazır:');
    expect(view).toContain('setOperationError(caught instanceof Error');
    expect(view).not.toContain('dataStoreError');
  });

  it('renders the V2 teacher sections and keeps non-teacher mutations deferred', () => {
    expect(view).toContain('Öğretmenler');
    expect(view).toContain('Öğrenciler');
    expect(view).not.toContain('Kaynak Atamaları');
    expect(view).toContain('Kaynaklar');
    expect(view).toContain('Ödevler');
    expect(view).toContain('TEACHER_ARCHIVE');
    expect(view).toContain('INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS');
    expect(view).toContain('privateTutorRelations');
  });

  it('adds tenant-scoped student deactivation and forced password reset controls', () => {
    expect(view).toContain("runPreview('STUDENT_PASSWORD_RESET'");
    expect(view).toContain("runPreview('STUDENT_DEACTIVATE'");
    expect(view).toContain('Şifreyi 12345 yap');
    expect(view).toContain('Öğrenciyi pasife al');
    expect(view).toContain('yeni bir şifre belirlemeden sisteme devam edemez');
    expect(proxy).toContain("operation === 'STUDENT_DEACTIVATE' || operation === 'STUDENT_PASSWORD_RESET'");
    expect(proxy).toContain('previewStudentAccountManagement');
    expect(proxy).toContain('executeStudentAccountManagement');
    expect(datastore).toContain("? 'Ogrenciler'");
    expect(view).toContain('studentId: preview.studentId');
  });

  it('offers teacher password reset and routes its execute request to the teacher entity', () => {
    expect(view).toContain("runPreview('TEACHER_PASSWORD_RESET')");
    expect(view).toContain('ÖĞRETMEN ŞİFRESİNİ 12345 YAP');
    expect(proxy).toContain('previewTeacherPasswordReset');
    expect(proxy).toContain('executeTeacherPasswordReset');
    expect(datastore).toContain("operation === 'TEACHER_ARCHIVE' || operation === 'TEACHER_PASSWORD_RESET'");
  });

  it('sends the selected profile IDs in both password reset execute requests', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return {ok: true, text: async () => JSON.stringify({success: true, data: {cleanedCount: 1}})};
    }));
    const store = new SupabaseDataStore({} as LocalStorageDataStore);
    await store.dataManagementExecute(
      'STUDENT_PASSWORD_RESET', 'ŞİFREYİ 12345 YAP', 'student-plan', {studentId: 'student-1'},
    );
    await store.dataManagementExecute(
      'TEACHER_PASSWORD_RESET', 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP', 'teacher-plan', {teacherId: 'teacher-1'},
    );
    expect(bodies).toEqual([
      {action: 'data-management-execute', entity: 'Ogrenciler', data: {
        operation: 'STUDENT_PASSWORD_RESET', studentId: 'student-1',
        confirmation: 'ŞİFREYİ 12345 YAP', planToken: 'student-plan',
      }},
      {action: 'data-management-execute', entity: 'Ogretmenler', data: {
        operation: 'TEACHER_PASSWORD_RESET', teacherId: 'teacher-1',
        confirmation: 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP', planToken: 'teacher-plan',
      }},
    ]);
  });
});
