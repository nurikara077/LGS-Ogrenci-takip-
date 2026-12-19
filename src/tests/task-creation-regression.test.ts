import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { formatDateInputTR, getLocalToday } from '../utils/dateUtils';

const hookHarness = vi.hoisted(() => ({
  cursor: 0,
  cells: [] as Array<{value: unknown}>,
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: ((initialValue: unknown) => {
      const index = hookHarness.cursor++;
      const cell = hookHarness.cells[index] ?? (hookHarness.cells[index] = {value: initialValue});
      return [cell.value, (nextValue: unknown) => {
        cell.value = typeof nextValue === 'function'
          ? (nextValue as (previous: unknown) => unknown)(cell.value)
          : nextValue;
      }];
    }) as typeof actual.useState,
    useEffect: (() => undefined) as typeof actual.useEffect,
    useMemo: ((factory: () => unknown) => factory()) as typeof actual.useMemo,
    useCallback: ((callback: unknown) => callback) as typeof actual.useCallback,
  };
});

vi.mock('../hooks/useTestHomeworkEnabled', () => ({useTestHomeworkEnabled: () => false}));
const appState = vi.hoisted(() => ({value: {} as Record<string, unknown>}));
vi.mock('../context/AppContext', () => ({useApp: () => appState.value}));

import { TaskModal } from '../components/teacher/TaskModal';
import { TeacherTasksView } from '../components/teacher/TeacherTasksView';

const taskModal = readFileSync(resolve(process.cwd(), 'src/components/teacher/TaskModal.tsx'), 'utf8');
const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
const teacherTasksView = readFileSync(resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'), 'utf8');
const weeklyPlanner = readFileSync(resolve(process.cwd(), 'src/components/teacher/WeeklyPlanner.tsx'), 'utf8');
const studyRecordRepository = readFileSync(resolve(process.cwd(), 'api/_lib/supabaseStudyRecordsRepository.ts'), 'utf8');

function resetHookState(seed: unknown[] = []) {
  hookHarness.cursor = 0;
  hookHarness.cells = seed.map((value) => ({value}));
}

function renderGivenOnly() {
  hookHarness.cursor = 0;
  return TeacherTasksView({mode: 'GIVEN_ONLY'});
}

function getElementText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(getElementText).join('');
  if (isValidElement(node)) {
    return getElementText((node as ReactElement<{children?: ReactNode}>).props.children);
  }
  return '';
}

function findElement(
  node: ReactNode,
  predicate: (element: ReactElement<Record<string, unknown>>) => boolean,
): ReactElement<Record<string, unknown>> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = findElement(child, predicate);
      if (match) return match;
    }
    return undefined;
  }
  if (!isValidElement(node)) return undefined;
  const element = node as ReactElement<Record<string, unknown>>;
  if (predicate(element)) return element;
  const children = element.props.children as ReactNode;
  return findElement(children, predicate);
}

function findButton(node: ReactNode, label: string) {
  return findElement(node, (element) =>
    element.type === 'button' && getElementText(element.props.children as ReactNode).includes(label)
  );
}

function click(element: ReactElement<Record<string, unknown>> | undefined) {
  expect(element).toBeDefined();
  const onClick = element?.props.onClick;
  expect(onClick).toBeTypeOf('function');
  (onClick as () => void)();
}

function createTask(id: string, studentId: string, description: string) {
  return {
    id,
    studentId,
    teacherId: 'teacher-user',
    subjectId: 'math',
    taskDate: '2026-11-19',
    dueDate: '2026-11-20',
    description,
    isCompleted: false,
    status: 'PLANNED',
    startPage: 1,
    endPage: 2,
  };
}

function setTeacherTaskState(
  tasks: ReturnType<typeof createTask>[],
  assignments: Array<Record<string, unknown>>,
  deleteDailyTask = vi.fn().mockResolvedValue(undefined),
) {
  appState.value = {
    currentUser: {id: 'teacher-user', role: 'TEACHER'},
    dailyTasks: tasks,
    studentProfiles: [
      {id: 'class-student-1', userId: 'user-1', classId: 'class-8b'},
      {id: 'class-student-2', userId: 'user-2', classId: 'class-8b'},
      {id: 'private-student-1', userId: 'user-3'},
      {id: 'private-student-2', userId: 'user-4'},
    ],
    users: [
      {id: 'user-1', fullName: 'Class Student One'},
      {id: 'user-2', fullName: 'Class Student Two'},
      {id: 'user-3', fullName: 'Private Student One'},
      {id: 'user-4', fullName: 'Private Student Two'},
    ],
    resources: [],
    subjects: [],
    classes: [{id: 'class-8b', name: '8B'}],
    studyRecords: [],
    getTeacherStudents: () => [
      {id: 'class-student-1', userId: 'user-1', classId: 'class-8b'},
      {id: 'class-student-2', userId: 'user-2', classId: 'class-8b'},
      {id: 'private-student-1', userId: 'user-3'},
      {id: 'private-student-2', userId: 'user-4'},
    ],
    getTeacherVisibleTasks: () => tasks,
    getTaskRealization: () => ({verificationStatus: 'PENDING', actualQuestions: 0, actualMinutes: 0}),
    setDailyTaskApproval: vi.fn(),
    deleteDailyTask,
    listClassTaskAssignments: vi.fn().mockResolvedValue(assignments),
    deleteClassDailyTasks: vi.fn().mockResolvedValue(undefined),
  };
  resetHookState([assignments, 'loaded']);
  return deleteDailyTask;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('task creation regression contract', () => {
  it('renders the new-task view in a responsive, three-section creation layout', () => {
    expect(taskModal).toContain('const isCreateView = !editTask;');
    expect(taskModal).toContain('max-w-[960px]');
    expect(taskModal).toContain('bg-slate-900');
    expect(taskModal).toContain('Ödev Hedefi');
    expect(taskModal).toContain('Tarih Aralığı');
    expect(taskModal).toContain('Ödev İçeriği');
    expect(taskModal).toContain('grid grid-cols-1 sm:grid-cols-2 gap-3');
    expect(taskModal).toContain('flex flex-col-reverse sm:flex-row');
    expect(taskModal).toContain('tarhan-teacher-create-button');
  });

  it('uses local calendar date without UTC conversion', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 20, 23, 55));

    expect(getLocalToday()).toBe('2026-09-20');
    expect(formatDateInputTR('2026-09-20')).toBe('20.09.2026');
    expect(taskModal).not.toContain('2026-08-31');
    expect(taskModal).not.toContain('toISOString().split');

    vi.useRealTimers();
  });

  it('uses the Turkish calendar and removes weekday from new-task payload', () => {
    expect(taskModal).toContain('TurkishDatePicker');
    expect(taskModal).toContain('Başlangıç Tarihi');
    expect(taskModal).not.toContain('Haftanın Günü');
    expect(taskModal).not.toContain('value={dayOfWeek}');
    expect(taskModal).not.toContain('dayOfWeek,');
    expect(weeklyPlanner).toContain('const tasksForDay = studentTasks.filter((t) => t.taskDate === dayDate);');
    expect(weeklyPlanner).not.toContain('studentTasks.filter((t) => t.dayOfWeek === day)');
    expect(weeklyPlanner).toContain("task.description || 'Ödev Görevi'");
  });

  it('shows the publisher in the task resource selector when available', () => {
    expect(taskModal).toContain('{getResourceDisplayName(r)}');
  });

  it('awaits remote task creation and replaces the optimistic task with persisted data', () => {
    expect(taskModal).toContain('await addDailyTask({');
    expect(taskModal).toContain('acquireSubmitLock(isSubmittingRef)');
    expect(appContext).toContain('const addDailyTask = async');
    expect(appContext).toContain('persistScopedCreateAndReturn');
    expect(appContext).toContain('const persistedTask = await persistScopedCreateAndReturn');
    expect(appContext).toContain('setDailyTasks((prev) => prev.map((task) => task.id === newTask.id ? persistedTask : task))');
    expect(appContext).not.toContain('taskData.dayOfWeek} günü');
    expect(appContext).toContain('throw error;');
  });

  it('keeps task create/update independent from resource assignment mutations for every role', () => {
    const addStart = appContext.indexOf('const addDailyTask = async');
    const updateStart = appContext.indexOf('const updateDailyTask =', addStart);
    const deleteStart = appContext.indexOf('const deleteDailyTask =', updateStart);
    const addTask = appContext.slice(addStart, updateStart);
    const updateTask = appContext.slice(updateStart, deleteStart);
    const classAssignmentStart = appContext.indexOf('const assignResourceToClass =');
    const studentAssignmentStart = appContext.indexOf('const assignResourceToStudentInternal =');
    const updateResourceStart = appContext.indexOf('const updateStudentResource =');
    const classAssignment = appContext.slice(classAssignmentStart, studentAssignmentStart);
    const studentAssignment = appContext.slice(studentAssignmentStart, updateResourceStart);

    expect(addTask).toContain("persistScopedCreateAndReturn('dailyTasks'");
    expect(updateTask).toContain("persistScopedUpdate('dailyTasks'");
    for (const taskFunction of [addTask, updateTask]) {
      expect(taskFunction).not.toContain('updateStudentResource(');
      expect(taskFunction).not.toContain('dataStore.studentResources');
      expect(taskFunction).not.toContain('dataStore.classResourceAssignments');
      expect(taskFunction).not.toContain('assignResourceToStudent(');
      expect(taskFunction).not.toContain('assignResourceToMultipleStudents(');
      expect(taskFunction).not.toContain('assignResourceToClass(');
    }
    expect(classAssignment).toContain('dataStore.classResourceAssignments.create(assignment)');
    expect(studentAssignment).toContain('dataStore.studentResources.createBatch(');
  });

  it('keeps TaskModal task create/update free of resource assignment mutations', () => {
    const submitStart = taskModal.indexOf('const handleSubmit = async');
    const submitEnd = taskModal.indexOf('const student = studentProfiles.find', submitStart);
    const submitHandler = taskModal.slice(submitStart, submitEnd);

    expect(submitHandler).toContain('updateDailyTask(editTask.id');
    expect(submitHandler).toContain('await addDailyTask({');
    for (const mutation of [
      'assignResourceToStudent(',
      'assignResourceToMultipleStudents(',
      'updateStudentResource(',
      'removeStudentResource(',
      'assignResourceToClass(',
      'removeClassResourceAssignment(',
    ]) {
      expect(submitHandler).not.toContain(mutation);
    }
    expect(taskModal).not.toContain('autoExpandScope: true');
    expect(taskModal).not.toContain('otomatik atanacaktır');
  });

  it('authorizes teacher tasks through the shared resource access path for each target student', () => {
    const validationStart = appContext.indexOf('const validateTaskCreation =');
    const validationEnd = appContext.indexOf('const getTaskRealization =', validationStart);
    const validation = appContext.slice(validationStart, validationEnd);

    expect(validation).toContain('createTeacherLibraryAccess({');
    expect(validation).toContain('canTeacherAssignResourceToStudent(access, taskData.resourceId, taskData.studentId)');
    expect(validation).not.toContain('canTeacherAccessResource(teacherUserId, taskData.resourceId)');
    expect(validation).toContain('if (!studentRes && !isTeacher)');
    expect(validation).toContain('const hasAssignedPageScope = Boolean(studentRes');
    expect(validation).toContain('const scopeStartPage = hasAssignedPageScope ? studentRes!.assignedStartPage : resourcePageRange?.startPage;');
    expect(validation).toContain('taskData.startPage < scopeStartPage || taskData.endPage > scopeEndPage');

    expect(taskModal).toContain('createTeacherLibraryAccess({');
    expect(taskModal).toContain('taskStudentIds.slice(1).every((studentId)');
    expect(taskModal).toContain('resourceIdsAvailableForTargets?.has(resource.id)');
    expect(taskModal).toContain('canTeacherAssignResourceToStudent(teacherLibraryAccess, resourceId, studentId)');
    expect(taskModal).not.toContain('canTeacherAccessResource(');
  });

  it('keeps task creation in the standard flow and weekly planning read-only', () => {
    const weeklyPlanner = readFileSync(resolve(process.cwd(), 'src/components/teacher/WeeklyPlanner.tsx'), 'utf8');
    expect(taskModal).not.toContain('wp-${selectedStudentId}-week1');
    expect(taskModal).toContain('await addDailyTask({');
    expect(weeklyPlanner).not.toContain('addDailyTask(');
    expect(weeklyPlanner).not.toContain('copyDailyTask(');
    expect(weeklyPlanner).not.toContain('weeklyPlanId');
  });

  it('persists completed task review state before its study record and uses the local study date', () => {
    const saveStart = appContext.indexOf('const saveStudyRecord = async');
    const updateStart = appContext.indexOf('const updateStudyRecord =', saveStart);
    const saveStudyRecord = appContext.slice(saveStart, updateStart);

    expect(saveStudyRecord).toContain('recordDate: getLocalToday()');
    expect(saveStudyRecord).toContain('persistBeforeCompletedPagesSync(');
    expect(saveStudyRecord).toContain('persistStudyRecordCreateAndReturn(newRecord)');
    expect(saveStudyRecord).toContain('persistDailyTaskUpdateAndReturn(recordData.dailyTaskId, taskProgressPatch)');
    expect(saveStudyRecord.indexOf('if (isTargetMet)'))
      .toBeLessThan(saveStudyRecord.indexOf('persistedRecord = await persistRecord()'));
    expect(saveStudyRecord).not.toContain('recordDate: task.taskDate');
  });

  it('requires explicit student selection and uses only teacher-scoped students', () => {
    const teacherTasksView = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'),
      'utf8'
    );
    expect(teacherTasksView).toContain("setTargetStudentId(selectedStudentFilter === 'ALL' ?");
    expect(teacherTasksView).toContain('onStudentChange={setTargetStudentId}');
    expect(taskModal).toContain('Lütfen sınıfı veya ödev verilecek özel öğrenciyi seçin.');
    expect(taskModal).toContain('getTeacherStudents(currentUser.id)');
    expect(taskModal).toContain('Öğrenci seçin...');
  });

  it('filters inactive class relations and persists class relation removal', () => {
    expect(appContext).toContain('tcr.isActive !== false');
    expect(appContext).toContain('await supabaseDataStore.teacherClassRelations.delete(relationId)');
    expect(appContext).toContain('setTeacherClassRelations((prev) => prev.filter');
    expect(appContext).toContain('markSupabaseSnapshotDirty()');
  });

  it('keeps new task selection scoped to active teacher classes and students', () => {
    expect(taskModal).toContain('getTeacherStudents(currentUser.id)');
    expect(taskModal).toContain('teacherLibraryAccess?.classIds');
    expect(appContext).toContain('tcr.subjectId === tp.branchSubjectId');
    expect(taskModal).toContain('organizationIdsMatch(classItem.organizationId, currentUser.organizationId)');
    expect(taskModal).toContain('<option value="INDEPENDENT">Özel Öğrenciler</option>');
    expect(taskModal).toContain('if (selectedClassId === \'INDEPENDENT\') return !studentOption.classId;');
    expect(taskModal).toContain('visibleStudents.map((studentOption) => studentOption.id)');
    expect(taskModal).toContain('Ödev seçili ve uygun öğrencilere verilecek');
    expect(taskModal).toContain('checked={requestedClassStudentIds.includes(studentOption.id) && !isLocked}');
    expect(taskModal).toContain('value={selectedStudentIds[0] || \'\'}');
    expect(taskModal).not.toContain('Tüm sınıfı seç');
    expect(taskModal).toContain('checked={isMakeupAssignment}');
    expect(taskModal).toContain('Sınıf dağıtımı yerine tek öğrenciye telafi ödevi ver');
    expect(taskModal).toContain("if (taskAssignmentMode === 'CLASS_ATOMIC')");
    expect(taskModal).toContain('Sınıf öğrencilerini seçerek ödevi tüm seçili ve uygun öğrencilere tek atomik işlemle verin.');
    expect(taskModal).toContain('“Özel Öğrenciler” seçeneği sınıfa bağlı olmayan tekil öğrenciler içindir.');
  });

  it('shows assigned topics dimmed and labels partially assigned topics', () => {
    expect(taskModal).toContain('findOverlappingHomeworkAssignment(');
    expect(taskModal).toContain('const hasPreviousTopicAssignment =');
    expect(taskModal).toContain("color: '#94a3b8', backgroundColor: '#f1f5f9'");
    expect(taskModal).toContain('· Kısmi ödev verilmiştir');
    expect(taskModal).toContain('{topic.title}');
    expect(taskModal).not.toContain('Daha önce verildi');
    expect(taskModal).not.toContain('İlk kez verilecek');
    expect(taskModal).not.toContain('Bu konu için daha önce ödev verildi');
    expect(appContext).toContain('findPreviousHomeworkAssignment(');
  });

  it('creates one task per selected student with bounded concurrency and reports partial failures', () => {
    expect(taskModal).toContain('for (const studentId of taskStudentIds)');
    expect(taskModal).toContain('await addDailyTask({');
    expect(taskModal).toContain('successes.push(assignment.studentId)');
    expect(taskModal).toContain('backgroundTaskSaves');
    expect(taskModal).toContain("status: failures.length > 0 ? 'failed' : 'completed'");
    expect(taskModal).toContain('await runLimited(eligibleAssignments, 4');
    expect(taskModal).toContain('secondResourceTopicId');
    expect(taskModal).not.toContain('addBatchDailyTasks(');
    expect(taskModal).not.toContain('studentIds: selectedStudentIds');
  });

  it('queues saves in the background and prepares the form for another task', () => {
    expect(taskModal).toContain('backgroundSaveQueueRef.current = backgroundSaveQueueRef.current.then');
    expect(taskModal).toContain('await new Promise<void>((resolve) => window.setTimeout(resolve, 650))');
    expect(taskModal).toContain('setSelectedStudentIds([]);');
    expect(taskModal).toContain('setResourceTopicId(\'\');');
    expect(taskModal).toContain('setDescription(\'\');');
    expect(taskModal).toContain('Yeni ödev için form hazır.');
    expect(taskModal).not.toContain('failedStudents');
    expect(taskModal).not.toContain('window.setTimeout(() => {\n      onClose();');
  });

  it('opens editing for the selected class assignment or individual student', () => {
    const classTaskOne = createTask('class-task-1', 'class-student-1', 'Class homework');
    const classTaskTwo = createTask('class-task-2', 'class-student-2', 'Class homework');
    const privateTaskOne = createTask('private-task-1', 'private-student-1', 'Private homework');
    const assignment = {
      assignmentId: 'assignment-8b',
      classId: 'class-8b',
      taskIds: [classTaskOne.id, classTaskTwo.id],
      studentCount: 2,
      parts: [
        {taskIds: [classTaskOne.id], task: classTaskOne},
        {taskIds: [classTaskTwo.id], task: classTaskTwo},
      ],
    };
    setTeacherTaskState([classTaskOne, classTaskTwo, privateTaskOne], [assignment]);

    const initialTree = renderGivenOnly();
    const classRow = findElement(initialTree, (element) =>
      element.type === 'tr'
        && getElementText(element.props.children as ReactNode).includes('Toplu sınıf ataması')
    );
    click(findButton(classRow, 'Düzenle'));

    const afterClassEdit = renderGivenOnly();
    const classModal = findElement(afterClassEdit, (element) => element.type === TaskModal);
    const classModalProps = classModal?.props as {
      selectedStudentId: string;
      editTask: {id: string} | null;
      editClassAssignment: {classId: string} | null;
    } | undefined;
    expect(classModalProps).toMatchObject({
      selectedStudentId: 'class-student-1',
      editTask: {id: 'class-task-1'},
      editClassAssignment: {classId: 'class-8b'},
    });

    setTeacherTaskState([classTaskOne, classTaskTwo, privateTaskOne], [assignment]);
    const privateTree = renderGivenOnly();
    const privateRow = findElement(privateTree, (element) =>
      element.type === 'tr'
        && getElementText(element.props.children as ReactNode).includes('Private Student One')
        && getElementText(element.props.children as ReactNode).includes('Private homework')
    );
    click(findButton(privateRow, 'Düzenle'));

    const afterPrivateEdit = renderGivenOnly();
    const privateModal = findElement(afterPrivateEdit, (element) => element.type === TaskModal);
    const privateModalProps = privateModal?.props as {
      selectedStudentId: string;
      editTask: {id: string} | null;
      editClassAssignment: unknown;
    } | undefined;
    expect(privateModalProps).toMatchObject({
      selectedStudentId: 'private-student-1',
      editTask: {id: 'private-task-1'},
      editClassAssignment: null,
    });
  });

  it('renders complete resource, page, and student class information', () => {
    expect(teacherTasksView).toContain('getResourceDisplayName(res)');
    expect(readFileSync(resolve(process.cwd(), 'src/utils/resourceDisplay.ts'), 'utf8'))
      .toContain('getResourcePublisherLabel(resource)');
    expect(teacherTasksView).toContain('Math.min(task.startPage, task.endPage)');
    expect(teacherTasksView).toContain('Math.max(task.startPage, task.endPage)');
    expect(teacherTasksView).toContain("studentClass?.name || 'Özel Öğrenci'");
    expect(teacherTasksView).not.toContain('8-A Şubesi');
    expect(teacherTasksView).not.toContain('line-clamp-1 max-w-[180px]');
  });

  it('permits direct approval only for a scoped teacher without requiring progress records', () => {
    expect(appContext).not.toContain('Öğrenci çalışma kaydı girmeden görev doğrulanamaz.');
    expect(appContext).toContain('const setDailyTaskApproval = async');
    expect(appContext).toContain("if (!task.isCompleted && (!approved || teacher.role !== 'TEACHER'))");
    expect(appContext).toContain("const nextStatus: VerificationStatus = approved ? 'VERIFIED' : 'PENDING';");
    expect(appContext).toContain('verifiedBy: approved ? teacherId : undefined');
    expect(appContext).toContain('verifiedAt: approved ? timestamp : undefined');
    expect(appContext).toContain('canTeacherAccessStudent(teacherId, task.studentId)');
    expect(appContext).toContain('canTeacherAccessTask(teacherId, taskId)');
  });

  it('does not delete an individual task when the confirmation is cancelled', () => {
    const firstTask = createTask('task-one', 'private-student-1', 'First private homework');
    const secondTask = createTask('task-two', 'private-student-2', 'Second private homework');
    const deleteDailyTask = setTeacherTaskState([firstTask, secondTask], []);
    const confirm = vi.fn().mockReturnValue(false);
    vi.stubGlobal('window', {confirm, alert: vi.fn()});

    const tree = renderGivenOnly();
    const selectedRow = findElement(tree, (element) =>
      element.type === 'tr'
        && getElementText(element.props.children as ReactNode).includes('Private Student Two')
        && getElementText(element.props.children as ReactNode).includes('Second private homework')
    );
    click(findButton(selectedRow, 'Sil'));

    expect(confirm).toHaveBeenCalledOnce();
    expect(confirm.mock.calls[0][0]).toContain('Private Student Two');
    expect(deleteDailyTask).not.toHaveBeenCalled();
  });

  it('makes task creation results visible without requiring the user to scroll manually', () => {
    expect(taskModal).toContain('const resultRef = useRef<HTMLDivElement>(null);');
    expect(taskModal).toContain('resultRef.current?.scrollIntoView({ behavior: \'smooth\', block: \'start\' });');
    expect(taskModal).toContain('<div ref={resultRef}>');
  });

  it('shows an explicit success message using the real created-assignment count', () => {
    expect(taskModal).toContain("const [successMessage, setSuccessMessage] = useState('');");
    expect(taskModal).toContain('ödev kaydı başarıyla kaydedildi.');
    expect(taskModal).toContain('başarısız.');
    expect(taskModal).toContain('alreadyAssigned.length > 0');
    expect(taskModal).not.toContain('onClose();\n        isSubmittingRef.current = false;');
  });

  it('deletes only the selected individual task after confirmation', () => {
    const firstTask = createTask('task-one', 'private-student-1', 'First private homework');
    const secondTask = createTask('task-two', 'private-student-2', 'Second private homework');
    const deleteDailyTask = setTeacherTaskState([firstTask, secondTask], []);
    vi.stubGlobal('window', {confirm: vi.fn().mockReturnValue(true), alert: vi.fn()});

    const tree = renderGivenOnly();
    const selectedRow = findElement(tree, (element) =>
      element.type === 'tr'
        && getElementText(element.props.children as ReactNode).includes('Private Student Two')
        && getElementText(element.props.children as ReactNode).includes('Second private homework')
    );
    click(findButton(selectedRow, 'Sil'));

    expect(deleteDailyTask).toHaveBeenCalledOnce();
    expect(deleteDailyTask).toHaveBeenCalledWith('task-two');
    expect(deleteDailyTask).not.toHaveBeenCalledWith('task-one');
  });

  it('reports server delete failures through the shared data-store error state', () => {
    expect(appContext).toContain('reportDataStoreFailure(error, \'Supabase kaydı silinemedi.\');');
    expect(appContext).toMatch(/catch \(error\) \{\s*revert\(\);\s*reportDataStoreFailure\(error, 'Supabase kaydı silinemedi\.'\);\s*throw error;/);
    expect(teacherTasksView).not.toContain('window.alert(');
  });
});
