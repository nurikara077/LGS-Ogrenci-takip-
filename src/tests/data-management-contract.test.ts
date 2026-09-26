import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const code = readFileSync(resolve(process.cwd(), 'Code.gs'), 'utf8');
const proxy = readFileSync(resolve(process.cwd(), 'api/sheets.ts'), 'utf8');
const view = readFileSync(resolve(process.cwd(), 'src/components/admin/DataManagementView.tsx'), 'utf8');
const datastore = readFileSync(resolve(process.cwd(), 'src/repositories/google/GoogleSheetsDataStore.ts'), 'utf8');
const executeDataManagementSource = code.slice(
  code.indexOf('function executeDataManagement('),
  code.indexOf('\n\n\n/*\n * API authorization boundary.')
);

describe('Phase 1-2 data management contract', () => {
  it('exposes only the two explicit actions', () => {
    expect(code).toContain('data-management-preview');
    expect(code).toContain('data-management-execute');
    expect(proxy).toContain('data-management-preview');
    expect(proxy).toContain('data-management-execute');
  });

  it('allowlists the existing cleanup and teacher-management operations', () => {
    expect(code).toContain('STUDENT_RESOURCE_ASSIGNMENTS: true');
    expect(code).toContain('INSTITUTIONAL_RELATIONS_BY_TEACHER: true');
    expect(code).toContain('INSTITUTIONAL_RELATIONS_ALL: true');
    expect(code).toContain('INSTITUTIONAL_RELATION_BY_ID: true');
    expect(code).toContain('INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS: true');
    expect(code).toContain('TEACHER_ARCHIVE: true');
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
    expect(executeDataManagementSource).toMatch(/dataManagementPlan\(/g);
    expect(executeDataManagementSource.match(/dataManagementPlan\(/g).length).toBeGreaterThanOrEqual(2);
    expect(executeDataManagementSource).toContain('initial dataManagementPlan');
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

  it('keeps teacher archive server-side and deactivates private-tutor dependencies', () => {
    expect(code).toContain('TEACHER_ARCHIVE');
    expect(code).toContain('archiveIds.relations');
    expect(code).toContain('prepareTeacherArchiveBatch("OgretmenOgrenciIliskileri"');
    expect(code).toContain('prepareTeacherArchiveBatch("OgretmenSinifIliskileri"');
    expect(code).toContain('prepareTeacherArchiveBatch("OgretmenKaynakAtamalari"');
    expect(code).toContain('prepareTeacherArchiveBatch("Gorevler"');
    expect(code).toContain('writeTeacherArchiveBatch');
  });

  it('skips update read-back only for teacher archive mutations', () => {
    expect(code).toContain('function updateRecord(');
    expect(code).toContain('options && options.skipReadBack === true');
    expect(executeDataManagementSource).toContain('prepareTeacherArchiveBatch total');
    expect(executeDataManagementSource).toContain('writeTeacherArchiveBatch total');
    expect(code).toContain('archiveIds.users[0]');
    expect(code).toContain('updated.isDeleted = true;');
    expect(code).toContain('if (action === "update") result = updateRecord(entity, body.id, row);');
    expect(code).not.toContain('deleteRecord("Ogretmenler"');
  });

  it('keeps residual verification, rollback and cache invalidation in the archive path', () => {
    expect(executeDataManagementSource).toContain('residual dataManagementPlan');
    expect(executeDataManagementSource).toContain('residual verification');
    expect(executeDataManagementSource).toContain('if (residual.targetCount !== 0)');
    expect(executeDataManagementSource).toContain('rollbackTeacherArchiveBatches');
    expect(executeDataManagementSource).toContain('cache invalidation');
    expect(executeDataManagementSource).toContain('dataManagementAudit');
  });

  it('supports selected institutional relation operations without trusting private-tutor rows', () => {
    expect(code).toContain('INSTITUTIONAL_RELATION_BY_ID');
    expect(code).toContain('INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS');
    expect(code).toContain('String(row.relationType || row.iliskiTuru || "INSTITUTIONAL").trim().toUpperCase() !== "INSTITUTIONAL"');
    expect(proxy).toContain('TEK KURUMSAL ATAMAYI KALDIR');
  });

  it('routes every data-management payload to its operation entity', () => {
    const expectedMapping = /operation === 'STUDENT_RESOURCE_ASSIGNMENTS'[\s\S]*?'OgrenciKaynakAtamalari'[\s\S]*?operation === 'TEACHER_ARCHIVE'[\s\S]*?'Ogretmenler'[\s\S]*?'OgretmenOgrenciIliskileri'/g;
    expect(datastore.match(expectedMapping)).toHaveLength(2);
    expect(datastore).toContain("data: { operation, ...options }");
    expect(datastore).toContain("data: { operation, ...options, confirmation, planToken }");
  });

  it('counts and protects private-tutor relations', () => {
    expect(code).toContain('PRIVATE_TUTOR');
    expect(code).toContain('protectedPrivateTutorCount');
    expect(code).toContain('parseLookupBoolean(row.isActive, true)');
    expect(code).toContain('blocked: false');
    expect(code).toContain('activeTasksToArchive');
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
    expect(code).toContain('studentResourceAssignments:');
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
});
