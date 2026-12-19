import type {EducationLevel} from '../../src/utils/educationLevel.js';

// Scope direct Preview table queries. Assessment writes use their own RLS RPC.
const academicTables = new Set([
  'classes', 'students', 'teachers', 'subjects', 'resources', 'resource_topics',
  'teacher_class_relations', 'teacher_student_relations', 'student_class_memberships',
  'teacher_resource_assignments', 'class_resource_assignments', 'student_resource_assignments',
  'weekly_plans', 'tasks', 'study_records', 'completed_pages', 'class_task_assignment_batches',
  'class_task_assignment_requests', 'resource_units', 'resource_tests', 'task_tests',
  'student_test_progress', 'legacy_task_test_conversions', 'homework_write_requests',
  'exam_results', 'exam_result_imports', 'exam_result_import_rows', 'student_exam_results',
  'exam_result_preview_token_uses',
]);

export function academicRestRequest(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  supabaseUrl: string,
  level: EducationLevel = 'MIDDLE_SCHOOL',
): [RequestInfo | URL, RequestInit | undefined] {
  const url = new URL(input instanceof Request ? input.url : input);
  const table = /^\/rest\/v1\/([^/]+)$/.exec(url.pathname)?.[1];
  if (url.origin !== new URL(supabaseUrl).origin || !table || !academicTables.has(table)) return [input, init];
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
  if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    if (typeof init?.body !== 'string') throw new Error('Academic table writes require JSON.');
    const withLevel = (row: Record<string, unknown>) => ({...row, education_level: level});
    const body = JSON.parse(init.body);
    const scoped = Array.isArray(body) ? body.map(withLevel) : withLevel(body);
    init = {...init, body: JSON.stringify(scoped)};
  }
  if (method !== 'POST') url.searchParams.append('education_level', 'eq.' + level);
  return [input instanceof Request ? new Request(url, input) : url, init];
}
