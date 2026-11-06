import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const proxy = readFileSync(resolve(process.cwd(), 'api/data.ts'), 'utf8');
const view = readFileSync(resolve(process.cwd(), 'src/components/admin/DataManagementView.tsx'), 'utf8');
const datastore = readFileSync(resolve(process.cwd(), 'src/repositories/supabase/SupabaseDataStore.ts'), 'utf8');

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
  });
});
