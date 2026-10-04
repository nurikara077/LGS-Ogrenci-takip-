import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {selectDataStore, localDataStore, supabaseDataStore} from '../repositories';

afterEach(() => vi.unstubAllEnvs());

function runtimeSources(directory: string): string[] {
  return readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return runtimeSources(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.') ? [path] : [];
  });
}

describe('Supabase-only runtime', () => {
  it('contains no workbook transport, Google credentials or assertion configuration', () => {
    const paths = [...runtimeSources(resolve('api')), ...runtimeSources(resolve('src')), resolve('server.ts')];
    for (const path of paths) {
      const executable = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(executable, path).not.toMatch(/script\.google\.com|sheets\.googleapis\.com|SpreadsheetApp|\/api\/sheets|googleSnapshot|GoogleSheets|process\.env\.(GOOGLE_SHEETS_API_\w+|ACTOR_ASSERTION_\w+)/);
    }
    for (const path of ['Code.gs', 'api/sheets.ts', 'src/schema/sheetsSchema.ts', 'api/compare-classes.ts', 'api/compare-teachers.ts', 'api/_lib/googleSheetsAuthService.ts', 'api/_lib/authCredentialMigrationPreflight.ts', 'api/_lib/actorAssertion.ts']) {
      expect(existsSync(resolve(path)), path).toBe(false);
    }
  });

  it.each([undefined, 'SUPABASE', 'GOOGLE_SHEETS'])('uses Supabase with provider %s', (provider) => {
    expect(selectDataStore(provider)).toBe(supabaseDataStore);
  });

  it('uses local storage only when explicitly selected', () => {
    expect(selectDataStore('LOCAL_STORAGE')).toBe(localDataStore);
  });
});
