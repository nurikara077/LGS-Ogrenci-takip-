const STUDENT_TABS = new Set([
  'student-dashboard',
  'student-tasks',
  'student-all-tasks',
  'student-completed',
  'student-overdue',
  'student-weekly',
  'student-resources',
  'student-performance',
]);

// Restored state may belong to an older role or a removed administration screen.
const ADMIN_TABS = new Set([
  'admin-dashboard', 'admin-classes', 'admin-students', 'admin-teachers',
  'admin-exam-results', 'admin-resources', 'admin-tasks', 'admin-student-memberships',
  'admin-reports', 'admin-data-management', 'admin-class-detail', 'student-detail', 'teacher-resources',
]);

export function resolveStudentNavigationTab(role: string, tab: string | undefined, defaultTab: string): string {
  if (typeof tab !== 'string') return defaultTab;
  if (role === 'INSTITUTE_ADMIN') return ADMIN_TABS.has(tab) ? tab : defaultTab;
  if (tab.startsWith('admin-')) return defaultTab;
  if (role === 'STUDENT' && !STUDENT_TABS.has(tab || '')) return defaultTab;
  return tab || defaultTab;
}
