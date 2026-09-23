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
