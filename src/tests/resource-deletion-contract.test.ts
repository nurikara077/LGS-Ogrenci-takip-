import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const view = readFileSync(resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'), 'utf8');
const context = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
const repository = readFileSync(resolve(process.cwd(), 'src/repositories/supabase/SupabaseDataStore.ts'), 'utf8');

describe('single-resource deletion contract', () => {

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

  it('keeps resource management controls ADMIN-only while preserving teacher library access', () => {
    expect(view).toContain('{isInstituteAdmin ? (');
    expect(view).toContain('Yeni Kaynak Kitap Ekle');
    expect(view).toContain('title="Kaynağı Düzenle"');
    expect(view).toContain('title="Kaynağı Sil"');
    expect(view).toContain("currentUser.role === 'TEACHER'");
    expect(view).toContain('createTeacherLibraryAccess');
    expect(view).toContain('teacherLibraryAccess?.resources');
  });
});
