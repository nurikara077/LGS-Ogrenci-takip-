import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const code = readFileSync(resolve(process.cwd(), 'Code.gs'), 'utf8');
const view = readFileSync(resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'), 'utf8');
const context = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
const repository = readFileSync(resolve(process.cwd(), 'src/repositories/google/GoogleSheetsDataStore.ts'), 'utf8');

describe('single-resource deletion contract', () => {
  it('requires an active institute admin and same organization server-side', () => {
    expect(code).toContain('function assertResourceDeleteAdmin(resource, actorUserId)');
    expect(code).toContain('actor.role !== "INSTITUTE_ADMIN"');
    expect(code).toContain('actor.isActive === false');
    expect(code).toContain('resourceOrganizationId !== actorOrganizationId');
  });

  it('supports preview and single-resource delete actions without exposing cleanup', () => {
    expect(code).toContain('case "resource-delete-preview":');
    expect(code).toContain('case "resource-delete":');
    expect(code).toContain('body.id');
    expect(code).not.toMatch(/case\s+["']cleanupAllTestResourceData["']/);
  });

  it('archives used resources and only physically deletes unused resource topics and parent', () => {
    expect(code).toContain('preview.action === "ARCHIVE"');
    expect(code).toContain('updateRecord("Kaynaklar", resourceId');
    expect(code).toContain('deleteResourceCleanupRows("KaynakKonulari", topicIds)');
    expect(code).toContain('deleteResourceCleanupRows("Kaynaklar", [String(resourceId)])');
    expect(code).toContain('completedPageRows');
    expect(code).toContain('resourceTopicId || row.kaynakKonuId');
  });

  it('uses the preview result and prevents repeated UI submissions', () => {
    expect(view).toContain('const deletingResourceRef = useRef(false);');
    expect(view).toContain('if (!deletingResourceId || deletingResourceRef.current || !resourceDeletionPreview) return;');
    expect(view).toContain("setIsDeletingResource(true);");
    expect(view).toContain("'Siliniyor...'");
    expect(view).toContain('disabled={isLoadingDeletionPreview || isDeletingResource || !resourceDeletionPreview}');
    expect(view).not.toMatch(/catch \(err: any\) \{\s*setDeletingResourceId\(null\);\s*setErrorMessage\(err\.message \|\| 'Kaynak ilişkileri okunamadı\.'/);
    expect(view).toContain("setErrorMessage(err.message || 'Kaynak ilişkileri okunamadı.');");
    expect(view).toContain('setIsLoadingDeletionPreview(false);');
  });

  it('keeps preview resilient while cache or snapshot collections hydrate', () => {
    expect(context).not.toContain('dataStore.resources.getDeletionPreview(resourceId, currentUser.id)');
    expect(context).toContain('Array.isArray(resourceTopics) ? resourceTopics : []');
    expect(context).toContain('Array.isArray(studentResources) ? studentResources : []');
    expect(context).toContain('Array.isArray(teacherResources) ? teacherResources : []');
    expect(context).toContain('Array.isArray(dailyTasks) ? dailyTasks : []');
    expect(context).toContain('Array.isArray(studentCompletedPages) ? studentCompletedPages : []');
    expect(context).toContain('Array.isArray(studyRecords) ? studyRecords : []');
  });

  it('keeps cleanup manual and preserves import functionality', () => {
    expect(code).toContain('function executeCleanupAllTestResourceData()');
    expect(code).toContain('return cleanupAllTestResourceData({ dryRun: false });');
    expect(code).toContain('function importFen8Resources(options)');
    expect(code).toContain('var dryRun = !options || options.dryRun !== false;');
    expect(code).toContain('function executeImportFen8Resources()');
    expect(code).toContain('return importFen8Resources({ dryRun: false });');
    expect(code).toContain('validateFen8ImportSpecs_(specs);');
    expect(code).toContain('resources.length !== 2 || topics.length !== 65');
    expect(context).toContain("callSupabaseWrite('supabase-resource-delete'");
    expect(context).not.toContain('dataStore.resources.deleteSafely(resourceId, currentUser.id)');
    expect(repository).toContain('action: \'resource-delete-preview\'');
    expect(repository).toContain('action: \'resource-delete\'');
    expect(readFileSync(resolve(process.cwd(), 'src/migrations/import-fen-8-resources.ts'), 'utf8'))
      .toContain('options.dryRun !== false');
  });

  it('keeps resource management controls ADMIN-only while preserving teacher library access', () => {
    expect(view).toContain('{isInstituteAdmin ? (');
    expect(view).toContain('Yeni Kaynak Kitap Ekle');
    expect(view).toContain('title="Kaynağı Düzenle"');
    expect(view).toContain('title="Kaynağı Sil"');
    expect(view).toContain("currentUser.role === 'TEACHER'");
    expect(view).toContain('getTeacherLibraryResources');
  });
});
