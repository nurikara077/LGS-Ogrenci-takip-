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

export function resolveStudentNavigationTab(role: string, tab: string | undefined, defaultTab: string): string {
  if (role === 'STUDENT' && !STUDENT_TABS.has(tab || '')) return defaultTab;
  return tab || defaultTab;
}
