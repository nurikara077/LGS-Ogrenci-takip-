/**
 * Book Progress Calculation Engine
 * 
 * CORE ARCHITECTURAL RULE:
 * Book progress is strictly calculated against the book's total pages:
 *   progressPercentage = (completedUniquePages.length / Resource.totalPages) * 100
 * 
 * It MUST NOT be calculated against the assigned page slice.
 * Example:
 *   Book has 240 pages. Student is assigned pages 1 to 40 (40 pages slice).
 *   Student completes 20 pages.
 *   Progress is: (20 / 240) * 100 = 8.33% (~8.3%), NOT 50.0%.
 */

export interface BookProgressResult {
  completedCount: number;
  totalCount: number; // Resource.totalPages (Denominator)
  remainingCount: number; // totalCount - completedCount
  percentage: number; // (completedCount / totalCount) * 100, rounded to 1 decimal
  completedPages: number[]; // Unique sorted list of completed pages
  assignedStartPage?: number;
  assignedEndPage?: number;
  assignedTotalPages?: number; // assignedEndPage - assignedStartPage + 1
  assignedCompletedCount?: number; // Completed pages that fall inside the assigned slice
  assignedPercentage?: number; // (assignedCompletedCount / assignedTotalPages) * 100
}

export interface CalculateBookProgressOptions {
  completedPageNumbers: number[];
  totalPages: number;
  assignedStartPage?: number;
  assignedEndPage?: number;
}

/**
 * Calculates accurate book progress adhering strictly to the totalPages rule.
 */
export function calculateBookProgress(options: CalculateBookProgressOptions): BookProgressResult {
  const { completedPageNumbers, totalPages, assignedStartPage, assignedEndPage } = options;

  // Safe fallback for total pages (minimum 1 to prevent division by zero)
  const safeTotalPages = Math.max(1, totalPages || 1);

  // Filter valid positive page numbers and remove duplicates
  const uniqueCompleted = Array.from(
    new Set(completedPageNumbers.filter((p) => typeof p === 'number' && p > 0 && p <= safeTotalPages))
  ).sort((a, b) => a - b);

  const completedCount = uniqueCompleted.length;
  const remainingCount = Math.max(0, safeTotalPages - completedCount);
  
  // Progress against the entire book (Core Rule)
  const percentage = Number(((completedCount / safeTotalPages) * 100).toFixed(1));

  // Slice-specific metrics (if assigned slice is provided)
  let assignedTotalPages: number | undefined;
  let assignedCompletedCount: number | undefined;
  let assignedPercentage: number | undefined;

  if (assignedStartPage !== undefined && assignedEndPage !== undefined && assignedEndPage >= assignedStartPage) {
    assignedTotalPages = Math.max(1, assignedEndPage - assignedStartPage + 1);
    const inSlice = uniqueCompleted.filter((p) => p >= assignedStartPage && p <= assignedEndPage);
    assignedCompletedCount = inSlice.length;
    assignedPercentage = Number(((assignedCompletedCount / assignedTotalPages) * 100).toFixed(1));
  }

  return {
    completedCount,
    totalCount: safeTotalPages,
    remainingCount,
    percentage,
    completedPages: uniqueCompleted,
    assignedStartPage,
    assignedEndPage,
    assignedTotalPages,
    assignedCompletedCount,
    assignedPercentage,
  };
}
