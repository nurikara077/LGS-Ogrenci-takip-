import {readFileSync} from 'node:fs';
import {createContext, runInContext} from 'node:vm';
import {describe, expect, it, vi} from 'vitest';

type SheetRow = Record<string, unknown>;

function createFixture() {
  const tables: Record<string, SheetRow[]> = {
    Gorevler: [{id: 'task-1', isDeleted: false}],
    Ogrenciler: [{id: 'student-1'}],
  };
  const headers = ['id', 'isDeleted'];
  const physicalReads = new Map<string, number>();
  const sheets = Object.fromEntries(Object.keys(tables).map((entity) => [entity, {
    getName: () => entity,
    getLastColumn: () => headers.length,
    getLastRow: () => tables[entity].length + 1,
    getDataRange: () => ({
      getValues: () => {
        physicalReads.set(entity, (physicalReads.get(entity) || 0) + 1);
        return [headers, ...tables[entity].map((row) => headers.map((header) => row[header] ?? ''))];
      },
    }),
    getRange: (row: number, _column: number, rowCount: number) => ({
      getValues: () => {
        if (row === 1) return [headers];
        physicalReads.set(entity, (physicalReads.get(entity) || 0) + 1);
        return tables[entity].slice(row - 2, row - 2 + rowCount)
          .map((record) => headers.map((header) => record[header] ?? ''));
      },
    }),
  }]));
  const vm = createContext({
    SpreadsheetApp: {getActiveSpreadsheet: () => ({getSheetByName: (entity: string) => sheets[entity]})},
    CacheService: {getScriptCache: () => ({get: vi.fn(), put: vi.fn(), remove: vi.fn()})},
    Utilities: {getUuid: () => 'uuid'},
  });
  runInContext(readFileSync('Code.gs', 'utf8'), vm);
  return {vm, physicalReads};
}

describe('Apps Script request-local sheet cache', () => {
  it('does not include teacher-student relations in the Apps Script scoped snapshot source', () => {
    const source = readFileSync('Code.gs', 'utf8');
    const scopedEntities = source.match(/var SCOPED_SNAPSHOT_ENTITIES = \{([\s\S]*?)\n\};/);

    expect(scopedEntities?.[1] ?? '').not.toContain('OgretmenOgrenciIliskileri');
    expect(scopedEntities?.[1] ?? '').not.toContain('OgretmenKaynakAtamalari');
    expect(source).not.toContain('SCOPED_SNAPSHOT_ENTITIES.teacherStudentRelations');
    expect(source).not.toContain('SCOPED_SNAPSHOT_ENTITIES.teacherResources');
    expect(source).toContain('taskAuthorization.teacherStudentRelations');
    expect(source).toContain('taskAuthorization.studentResourceAssignments');
    expect(source).not.toContain('rows("OgrenciKaynakAtamalari")');
    expect(source).toContain('body.taskAuthorization');
  });
  it('keeps teacher-class snapshot data empty in Apps Script and removes its sheet CRUD paths', () => {
    const source = readFileSync('Code.gs', 'utf8');
    const snapshotEntities = source.match(/var SNAPSHOT_ENTITIES = \{([\s\S]*?)\n\};/);

    expect(snapshotEntities?.[1] ?? '').not.toContain('OgretmenSinifIliskileri');
    expect(source).toContain('teacherClassRelations: []');
    expect(source).toContain('if (body.entity === "OgretmenSinifIliskileri")');
    expect(source).not.toContain('createTeacherClassRelationRecord');
    expect(source).not.toContain('listRecords("OgretmenSinifIliskileri")');
    expect(source).not.toContain('getSheet("OgretmenSinifIliskileri")');
  });

  it('removes Completed Pages from Sheets snapshots and blocks direct sheet entity access', () => {
    const source = readFileSync('Code.gs', 'utf8');
    const scopedEntities = source.match(/var SCOPED_SNAPSHOT_ENTITIES = \{([\s\S]*?)\n\};/);

    expect(scopedEntities?.[1] ?? '').not.toContain('TamamlananSayfalar');
    expect(source).not.toContain('SCOPED_SNAPSHOT_ENTITIES.studentCompletedPages');
    expect(source).toContain('if (entity === "TamamlananSayfalar")');
  });


  it('uses the authorized current teacher profile when scoping Supabase relations', () => {
    const vm = createContext({});
    runInContext(readFileSync('Code.gs', 'utf8'), vm);
    const requestedEntities: string[] = [];
    vm.getSpreadsheet = () => ({});
    vm.validateScopeUser = () => ({});
    vm.readSheetRecordsFast = (_spreadsheet: unknown, entity: string) => {
      requestedEntities.push(entity);
      if (entity === 'Ogretmenler') {
        return [{id: 'teacher-sheets-id', userId: 'teacher-user', organizationId: 'kurum-1'}];
      }
      if (entity === 'Ogrenciler') {
        return [{id: 'student-current-id', userId: 'student-user', organizationId: 'kurum-1'}];
      }
      return [];
    };

    const relation = {
      id: 'relation-1',
      organizationId: 'kurum-1',
      teacherId: 'teacher-current-id',
      studentId: 'student-current-id',
      relationType: 'PRIVATE_TUTOR',
      isActive: true,
    };
    const snapshot = vm.buildScopedSnapshot(
      {role: 'TEACHER', userId: 'teacher-user', organizationId: 'kurum-1'},
      {
        teacherProfile: {
          id: 'teacher-current-id',
          userId: 'teacher-user',
          organizationId: 'kurum-1',
          branchSubjectId: 'subject-1',
        },
        teacherStudentRelations: [relation],
      },
    ) as Record<string, unknown>;

    expect(snapshot.teacherStudentRelations).toEqual([relation]);
    expect(snapshot.studentCompletedPages).toBeUndefined();
    expect(snapshot.teacherResources).toEqual([]);
    expect(requestedEntities).not.toContain('TamamlananSayfalar');
  });

  it('does not read Supabase-owned scoped collections or unused settings from Sheets', () => {
    const vm = createContext({});
    runInContext(readFileSync('Code.gs', 'utf8'), vm);
    const requestedEntities: string[] = [];
    vm.getSpreadsheet = () => ({});
    vm.validateScopeUser = () => ({});
    vm.readSheetRecordsFast = (_spreadsheet: unknown, entity: string) => {
      requestedEntities.push(entity);
      if (entity === 'Ogrenciler') return [{id: 'student-1', userId: 'student-user'}];
      if (entity === 'Ogretmenler') return [{id: 'teacher-1', userId: 'teacher-user'}];
      return [];
    };

    const snapshot = vm.buildScopedSnapshot(
      {role: 'INSTITUTE_ADMIN', userId: 'admin-user', organizationId: 'kurum-1'},
      {teacherStudentRelations: []},
    ) as Record<string, unknown>;

    expect(snapshot).toMatchObject({
      studyRecords: [],
      notifications: [],
      appSettings: [],
    });
    expect(requestedEntities).toEqual([
      'Ogrenciler',
      'Ogretmenler',
      'IslemKayitlari',
      'HaftalikPlanlar',
    ]);
    expect(requestedEntities).not.toContain('CalismaKayitlari');
    expect(requestedEntities).not.toContain('Bildirimler');
    expect(requestedEntities).not.toContain('UygulamaAyarlari');
  });

  it('initial snapshot omits Sheets assignment reads while retaining its empty property and other collections', () => {
    const vm = createContext({});
    runInContext(readFileSync('Code.gs', 'utf8'), vm);
    const requestedEntities: string[] = [];
    vm.getSpreadsheet = () => ({});
    vm.readSheetRecordsFast = (_spreadsheet: unknown, entity: string) => {
      requestedEntities.push(entity);
      return [];
    };

    const snapshot = vm.buildInitialSnapshot() as Record<string, unknown>;

    expect(requestedEntities).toEqual([
      'Kullanicilar',
      'Kurumlar',
      'Ogrenciler',
      'Ogretmenler',
      'Siniflar',
      'KaynakKonulari',
    ]);
    expect(requestedEntities).not.toContain('Dersler');
    expect(requestedEntities).not.toContain('Kaynaklar');
    expect(requestedEntities).not.toContain('OgretmenSinifIliskileri');
    expect(requestedEntities).not.toContain('OgrenciKaynakAtamalari');
    expect(Object.keys(snapshot)).toEqual([
      'organizations',
      'users',
      'studentProfiles',
      'teacherProfiles',
      'teacherClassRelations',
      'classes',
      'resourceTopics',
      'studentResources',
    ]);
    expect(snapshot.subjects).toBeUndefined();
    expect(snapshot.resources).toBeUndefined();
    expect(snapshot.teacherClassRelations).toEqual([]);
    expect(snapshot.studentResources).toEqual([]);
  });

  it('blocks direct Apps Script student-resource assignment entity access', () => {
    const source = readFileSync('Code.gs', 'utf8');

    expect(source).toContain('if (body.entity === "OgrenciKaynakAtamalari")');
    expect(source).toContain('Öğrenci kaynak atamaları Supabase üzerinden yönetilmelidir.');
    expect(source).not.toContain('studentResources: "OgrenciKaynakAtamalari"');
  });

  it('reads one sheet once per request and keeps different sheets isolated', () => {
    const {vm, physicalReads} = createFixture();
    vm.beginRequestLocalCache();

    vm.listRecords('Gorevler');
    vm.listRecords('Gorevler');
    vm.listRecords('Ogrenciler');

    expect(physicalReads.get('Gorevler')).toBe(1);
    expect(physicalReads.get('Ogrenciler')).toBe(1);
  });

  it('does not share rows between requests and rereads after invalidation', () => {
    const {vm, physicalReads} = createFixture();

    vm.beginRequestLocalCache();
    const first = vm.listRecords('Gorevler');
    vm.invalidateRequestLocalCacheEntity('Gorevler');
    const second = vm.listRecords('Gorevler');
    vm.endRequestLocalCache();

    vm.beginRequestLocalCache();
    const third = vm.listRecords('Gorevler');
    vm.endRequestLocalCache();

    expect(first).not.toBe(second);
    expect(second).not.toBe(third);
    expect(physicalReads.get('Gorevler')).toBe(3);
  });
});
