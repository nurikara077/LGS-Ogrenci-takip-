import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const code = readFileSync(resolve(process.cwd(), 'Code.gs'), 'utf8');
const proxy = readFileSync(resolve(process.cwd(), 'api/sheets.ts'), 'utf8');
const view = readFileSync(resolve(process.cwd(), 'src/components/admin/DataManagementView.tsx'), 'utf8');

describe('Phase 1-2 data management contract', () => {
  it('exposes only the two explicit actions', () => {
    expect(code).toContain('data-management-preview');
    expect(code).toContain('data-management-execute');
    expect(proxy).toContain('data-management-preview');
    expect(proxy).toContain('data-management-execute');
  });

  it('allowlists exactly the three requested operations', () => {
    expect(code).toContain('STUDENT_RESOURCE_ASSIGNMENTS: true');
    expect(code).toContain('INSTITUTIONAL_RELATIONS_BY_TEACHER: true');
    expect(code).toContain('INSTITUTIONAL_RELATIONS_ALL: true');
    expect(code).not.toContain('TASK_DELETE_ALL');
    expect(code).not.toContain('TEST_DATA_CLEANUP');
  });

  it('requires an institute administrator', () => {
    expect(code).toContain('auth.actor.role !== "INSTITUTE_ADMIN"');
    expect(code).toContain('Veri yönetimi işlemleri yalnızca kurum yöneticisi');
  });

  it('checks all exact confirmation strings server-side', () => {
    expect(code).toContain('KAYNAK ATAMALARINI TEMİZLE');
    expect(code).toContain('ÖĞRENCİ ATAMALARINI TEMİZLE');
    expect(code).toContain('TÜM KURUMSAL ATAMALARI TEMİZLE');
    expect(code).toContain('Onay metni hatalı.');
  });

  it('takes a script lock and recomputes the target plan', () => {
    expect(code).toContain('LockService.getScriptLock()');
    expect(code).toContain('var latest = dataManagementPlan');
    expect(code).toContain('Önizleme güncel değil; yeniden önizleme alın.');
  });

  it('limits previews to the authenticated organization', () => {
    expect(code).toContain('belongs(targetEntity, row)');
    expect(code).toContain('auth.organizationId');
    expect(code).toContain('organizationId: organization');
  });

  it('requires a same-tenant teacher for teacher-scoped cleanup', () => {
    expect(code).toContain('Öğretmen aynı kurumda bulunamadı.');
    expect(code).toContain('teacherIds[selectedTeacher]');
  });

  it('targets only institutional relations', () => {
    expect(code).toContain('toUpperCase() !== "INSTITUTIONAL"');
    expect(code).toContain('INSTITUTIONAL_RELATIONS_ALL');
  });

  it('counts and protects private-tutor relations', () => {
    expect(code).toContain('PRIVATE_TUTOR');
    expect(code).toContain('protectedPrivateTutorCount');
    expect(code).toContain('parseLookupBoolean(row.isActive, true)');
  });

  it('does not add task or resource deletion operations', () => {
    expect(code).not.toContain('TASK_DELETE_SELECTED');
    expect(code).not.toContain('TASK_DELETE_BY_STUDENT');
    expect(code).not.toContain('RESOURCE_DELETE');
  });

  it('keeps protected collections as preview-only counts', () => {
    expect(code).toContain('protectedRecords');
    expect(code).toContain('users:');
    expect(code).toContain('resources:');
    expect(code).toContain('teacherClassRelations:');
  });

  it('verifies no residual targets and invalidates scoped caches', () => {
    expect(code).toContain('Residual doğrulaması başarısız.');
    expect(code).toContain('invalidateScopedSnapshotCaches();');
  });

  it('uses the existing audit-log sheet without exposing a new cleanup surface', () => {
    expect(code).toContain('dataManagementAudit');
    expect(code).toContain('createRecord("IslemKayitlari"');
    expect(proxy).toContain('operation');
  });

  it('keeps data-management feedback local to its own operation state', () => {
    expect(view).toContain('operationError');
    expect(view).toContain('operationSuccess');
    expect(view).toContain('setOperationSuccess(`Önizleme hazır:');
    expect(view).toContain('setOperationError(caught instanceof Error');
    expect(view).not.toContain('dataStoreError');
  });
});
