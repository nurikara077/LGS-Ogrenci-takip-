// Task authorization and institution checks must run before using this scope.
export function taskAllowsStudyPages(task: Record<string, unknown> | undefined, resourceId: string, studentId: string, startPage?: number | null, endPage?: number | null): boolean {
  return !!task && task.resource_id === resourceId && task.student_id === studentId
    && task.is_deleted === false && task.verification_status !== 'VERIFIED'
    && typeof task.start_page === 'number' && typeof task.end_page === 'number'
    && Number.isInteger(startPage) && Number.isInteger(endPage)
    && typeof startPage === 'number' && typeof endPage === 'number'
    && task.start_page >= 1 && startPage >= task.start_page
    && endPage >= startPage && endPage <= task.end_page;
}
