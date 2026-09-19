import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const code = readFileSync(resolve(process.cwd(), 'Code.gs'), 'utf8');

describe('Apps Script resource cleanup contract', () => {
  it('is manual, dry-run by default, and not exposed through doPost', () => {
    expect(code).toContain('function cleanupAllTestResourceData(options)');
    expect(code).toContain('const dryRun = !options || options.dryRun !== false;');
    expect(code).toContain('cleanupAllTestResourceData({dryRun: false})');
    expect(code).not.toMatch(/case\s+["']cleanupAllTestResourceData["']/);
  });

  it('recomputes targets under a script lock and deletes in child-to-parent order', () => {
    expect(code).toContain('const confirmedPlan = buildResourceCleanupPlan();');
    expect(code).toContain('LockService.getScriptLock()');
    const deletionOrder = code.slice(code.indexOf('const deletionOrder = ['), code.indexOf('];', code.indexOf('const deletionOrder = [')));
    expect(deletionOrder.indexOf('"TamamlananSayfalar"')).toBeLessThan(deletionOrder.indexOf('"Kaynaklar"'));
    expect(code).toContain('sheet.deleteRow(rowNumber)');
  });

  it('does not include protected identity and classroom tables in cleanup targets', () => {
    const cleanupSection = code.slice(
      code.indexOf('function cleanupAllTestResourceData'),
      code.indexOf('function importFen8Resources')
    );
    expect(cleanupSection).not.toContain('"Kullanicilar"');
    expect(cleanupSection).not.toContain('"Ogretmenler"');
    expect(cleanupSection).not.toContain('"Ogrenciler"');
    expect(cleanupSection).not.toContain('"Siniflar"');
    expect(cleanupSection).not.toContain('"OgretmenSinifIliskileri"');
    expect(cleanupSection).not.toContain('"Dersler"');
    expect(cleanupSection).not.toContain('"Kurumlar"');
  });

  it('uses studentResourceId for completed-page targeting and resource/topic references for tasks', () => {
    expect(code).toContain('studentResourceId || row.ogrenciKaynakId');
    expect(code).toContain('resourceTopicId || row.kaynakKonuId');
    expect(code).toContain('resourceId || row.kaynakId');
  });

  it('performs residual verification before reporting success', () => {
    expect(code).toContain('const residualPlan = buildResourceCleanupPlan(');
    expect(code).toContain('residual doğrulaması başarısız');
    expect(code).toContain('residuals: {}');
  });
});
