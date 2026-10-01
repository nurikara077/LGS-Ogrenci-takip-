import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const read = (relativePath: string) => readFileSync(resolve(process.cwd(), relativePath), 'utf8');

describe('Final Supabase cutover: authorization and scope contracts', () => {
  it('gates class creation behind requireSupabaseAdminActor and server-derives organization_id', () => {
    const src = read('api/_lib/supabaseClassesRepository.ts');
    const start = src.indexOf('export async function createSupabaseClass');
    const end = src.indexOf('export async function readShadowClasses', start);
    const fn = src.slice(start, end);

    expect(fn).toContain('await requireSupabaseAdminActor(sessionUserId)');
    expect(fn).toContain('organization_id: actor.organizationId');
    expect(fn).not.toMatch(/organization_id:\s*input\./);
  });

  it('gates student profile updates behind requireSupabaseAdminActor and scopes lookup by organization', () => {
    const src = read('api/_lib/supabaseStudentsRepository.ts');
    const start = src.indexOf('export async function updateSupabaseStudentProfile');
    expect(start).toBeGreaterThan(-1);
    const fn = src.slice(start, start + 2000);

    expect(fn).toContain('await requireSupabaseAdminActor(sessionUserId)');
    expect(fn).toMatch(/organization_id/);
  });

  it('scopes every notification repository function to the authenticated actor', () => {
    const src = read('api/_lib/supabaseNotificationsRepository.ts');

    expect(src).toContain("import {requireSupabaseActor} from './supabaseActor.js'");
    const functionNames = [
      'listSupabaseNotifications',
      'createSupabaseNotification',
      'markSupabaseNotificationRead',
      'markAllSupabaseNotificationsRead',
    ];
    for (const name of functionNames) {
      const start = src.indexOf(`export async function ${name}`);
      expect(start, `${name} should be defined`).toBeGreaterThan(-1);
      const nextExportIdx = src.indexOf('\nexport ', start + 1);
      const fn = src.slice(start, nextExportIdx === -1 ? undefined : nextExportIdx);
      expect(fn, `${name} must authenticate the caller`).toContain('requireSupabaseActor(');
    }

    // Recipient notifications must never leak across organizations.
    expect(src).toMatch(/eq\('organization_id',\s*actor\.organizationId\)/);
  });

  it('routes new mutations through the correct authorization tier in api/sheets.ts', () => {
    const src = read('api/sheets.ts');

    expect(src).toContain("'supabase-class-create'");
    expect(src).toContain("'supabase-student-profile-update'");
    const writeActionsStart = src.indexOf('SUPABASE_WRITE_ACTIONS');
    const writeActionsBlock = src.slice(writeActionsStart, writeActionsStart + 1500);
    expect(writeActionsBlock).toContain("'supabase-class-create'");
    expect(writeActionsBlock).toContain("'supabase-student-profile-update'");

    // Notifications are created/read by any authenticated role (teacher <-> student),
    // so they must NOT be folded into the ADMIN-only SUPABASE_WRITE_ACTIONS block.
    expect(writeActionsBlock).not.toContain("'notification-create'");
    const notificationBlockStart = src.indexOf("specialAction.startsWith('notification-')");
    expect(notificationBlockStart).toBeGreaterThan(-1);
  });

  it('retires Sheets-origin notifications, audit logs and app settings from the scoped snapshot', () => {
    const src = read('api/sheets.ts');
    const scopedStart = src.indexOf("body.action === 'scopedSnapshot' && payload");
    const scopedBlock = src.slice(scopedStart, scopedStart + 4000);

    expect(scopedBlock).toContain("(data as Record<string, unknown>).notifications = scopedNotifications ?? [];");
    expect(scopedBlock).toContain("(data as Record<string, unknown>).auditLogs = [];");
    expect(scopedBlock).toContain("(data as Record<string, unknown>).appSettings = [];");
  });

  it('never forwards a Sheets-origin weeklyPlanId when creating tasks from the weekly planner', () => {
    const src = read('src/components/teacher/WeeklyPlanner.tsx');
    expect(src).not.toMatch(/weeklyPlanId:\s*weeklyPlans\.find/);
  });

  it('keeps addAuditLog a pure no-op with no Sheets write and no component still rendering audit logs', () => {
    const appContext = read('src/context/AppContext.tsx');
    const start = appContext.indexOf('const addAuditLog');
    const end = appContext.indexOf('\n  };', start);
    const fn = appContext.slice(start, end);
    expect(fn).not.toContain("persistScopedCreate('auditLogs'");

    const studentDetail = read('src/components/teacher/StudentDetail.tsx');
    expect(studentDetail).not.toContain('AuditLogModal');
    expect(studentDetail).not.toContain("activeTab === 'audit'");
  });

  it('exposes markNotificationAsRead and markAllNotificationsAsRead so NotificationsModal no longer references an undefined destructure', () => {
    const appContext = read('src/context/AppContext.tsx');
    expect(appContext).toContain('markNotificationAsRead');
    expect(appContext).toContain('markAllNotificationsAsRead');

    const modal = read('src/components/common/NotificationsModal.tsx');
    expect(modal).toContain('markNotificationAsRead');
  });
});
