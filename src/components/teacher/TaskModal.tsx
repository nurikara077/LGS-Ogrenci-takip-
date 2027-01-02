import {useModalKeyboard} from '../../hooks/useModalKeyboard';
import {educationLevelPortalEnabled} from '../../hooks/useEducationLevelPortal';
import {limitCatalogue} from '../../utils/limitCataloguePreview';
import {LimitCataloguePreview} from './LimitCataloguePreview';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import {getResourceDisplayName} from '../../utils/resourceDisplay';
import { X } from 'lucide-react';
import { ClassTaskAssignment, ClassTaskAssignmentPatch, DailyTask, ResourceTest, TaskPageAssignmentLock } from '../../types';
import {useTestHomeworkEnabled} from '../../hooks/useTestHomeworkEnabled';
import {TestHomeworkPicker, useResourceTestCatalog} from '../common/TestHomeworkPicker';
import {refreshTestHomework, testHomeworkRequest} from '../../repositories/supabase/TestHomeworkRepository';
import { TurkishDatePicker } from '../common/TurkishDatePicker';
import { getLocalToday } from '../../utils/dateUtils';
import {runLimited} from '../../utils/runLimited';
import { acquireSubmitLock } from '../../utils/submitLock';
import { organizationIdsMatch } from '../../utils/organizationUtils';
import { canTeacherAssignResourceToStudent, createTeacherLibraryAccess } from '../../utils/teacherLibraryVisibility';
import {
  findOverlappingHomeworkAssignment,
} from '../../utils/homeworkAssignmentHistory';
import {createClassTaskIdempotencyKey} from '../../utils/classTaskIdempotency';
import {resolveTaskAssignmentMode} from '../../utils/taskAssignmentMode';
import {getClassTaskRecipientAvailability} from '../../utils/classTaskRecipients';
import {
  getClassTaskAssignmentEditLockReason,
  getTaskEditLockReason,
} from '../../utils/taskAssignmentEditLock';

interface TaskModalProps {
  isOpen: boolean;
  fullScreen?: boolean;
  onClose: () => void;
  selectedStudentId: string;
  onStudentChange?: (studentId: string) => void;
  editTask?: DailyTask | null;
  editClassAssignment?: ClassTaskAssignment | null;
}

interface BackgroundTaskSave {
  id: number;
  completed: number;
  total: number;
  status: 'queued' | 'running' | 'completed' | 'failed';
  summary?: string;
  failures: {id: string; name: string; error: string}[];
}

interface TopicPageSegment {
  startPage: number;
  endPage: number;
  isLocked: boolean;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  fullScreen = false,
  onClose,
  selectedStudentId,
  onStudentChange,
  editTask = null,
  editClassAssignment = null,
}) => {
  const {
    subjects,
    resources,
    resourceTopics,
    studentProfiles,
    dailyTasks,
    users,
    teacherProfiles,
    teacherClassRelations,
    currentUser,
    addDailyTask,
    createClassDailyTasks,
    updateClassDailyTasks,
    getTaskPageLocks,
    updateDailyTask,
    studentResources,
    getTeacherStudents,
    classes,
    classResourceAssignments,
    classResourceAssignmentsStatus = 'READY',
    teacherStudentRelations,
  } = useApp();

  const currentTeacherProfile = teacherProfiles.find((tp) => tp.userId === currentUser.id);

  const teacherAllowedSubjects = currentUser.role === 'TEACHER' && currentTeacherProfile
    ? subjects.filter((subject) => subject.id === currentTeacherProfile.branchSubjectId)
    : subjects;

  const defaultSubjectId = teacherAllowedSubjects[0]?.id || 'sub-mat';

  const teacherLibraryAccess = useMemo(() =>
    currentUser.role === 'TEACHER'
      ? createTeacherLibraryAccess({
        teacher: currentUser,
        teacherProfile: currentTeacherProfile,
        resources,
        classes,
        teacherClassRelations,
        classResourceAssignments,
        studentProfiles,
        users,
        studentResources,
        teacherStudentRelations,
      })
      : undefined,
  [
    currentUser,
    currentTeacherProfile,
    resources,
    classes,
    teacherClassRelations,
    classResourceAssignments,
    studentProfiles,
    users,
    studentResources,
    teacherStudentRelations,
  ]);

  // Only show resources that have an active assignment access path for this teacher.
  const allowedTeacherResources = currentUser.role === 'TEACHER'
    ? teacherLibraryAccess?.resources ?? []
    : resources.filter((r) => !r.isArchived && r.status !== 'ARCHIVED');

  // Form states
  const [taskDate, setTaskDate] = useState(getLocalToday);
  const [dueDate, setDueDate] = useState(getLocalToday);
  const [subjectId, setSubjectId] = useState(defaultSubjectId);
  const [resourceId, setResourceId] = useState<string>(() => allowedTeacherResources[0]?.id || '');
  const [resourceTopicId, setResourceTopicId] = useState<string>('');
  const [secondResourceTopicId, setSecondResourceTopicId] = useState<string>('');
  const [startPage, setStartPage] = useState<number>(60);
  const [endPage, setEndPage] = useState<number>(64);
  const [description, setDescription] = useState('');
  const testHomeworkEnabled = useTestHomeworkEnabled(isOpen);
  const [usePageAssignment, setUsePageAssignment] = useState(false);
  const [testTeacherId, setTestTeacherId] = useState('');
  const [testSelection, setTestSelection] = useState<{resourceId: string; tests: ResourceTest[]}>({resourceId: '', tests: []});
  const chosenTests = testSelection.resourceId === resourceId ? testSelection.tests : [];
  const testRequest = useRef<{body: string; key: string} | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [testCatalogRevision, setTestCatalogRevision] = useState(0);
  const [isMakeupAssignment, setIsMakeupAssignment] = useState(false);
  const [catalogueOpen, setCatalogueOpen] = useState(false);
  const cataloguePreviewEnabled =
    (import.meta as ImportMeta & {env?: Record<string, string | undefined>}).env?.VITE_LIMIT_CATALOG_PREVIEW_ENABLED === 'true';
  const isLimitClass = selectedClassId === limitCatalogue.classId && resourceId === limitCatalogue.resourceId
    && currentUser.role === 'TEACHER' && !isMakeupAssignment;
  const canPreviewCatalogue = cataloguePreviewEnabled && isOpen && !editTask && isLimitClass && !testHomeworkEnabled;
  const showCatalogue = canPreviewCatalogue && catalogueOpen;
  useEffect(() => {
    if (!canPreviewCatalogue) setCatalogueOpen(false);
  }, [canPreviewCatalogue]);
  const catalogResourceId = testHomeworkEnabled && isOpen && (educationLevelPortalEnabled ? Boolean(selectedClassId || editTask) : isLimitClass) && (!editTask || editTask.taskType === 'TEST_TARGET') ? resourceId : '';
  const coverageClassId = !editTask && selectedClassId !== 'INDEPENDENT' ? selectedClassId : '';
  const catalog = useResourceTestCatalog(catalogResourceId, testCatalogRevision, coverageClassId);
  const hasCatalogTests = Boolean(catalog?.rows?.length);
  const isTestAssignment = Boolean(catalogResourceId) && (editTask
    ? editTask.taskType === 'TEST_TARGET'
    : !usePageAssignment && (!catalog?.rows || hasCatalogTests));
  const [selectedClassStudentIds, setSelectedClassStudentIds] = useState<string[] | null>(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    selectedStudentId ? [selectedStudentId] : []
  );
  const [selectedTopicPageRange, setSelectedTopicPageRange] = useState<{startPage: number; endPage: number}>();
  const [secondTopicPageRange, setSecondTopicPageRange] = useState<{startPage: number; endPage: number}>();
  const [backgroundTaskSaves, setBackgroundTaskSaves] = useState<BackgroundTaskSave[]>([]);
  const [taskPageLocks, setTaskPageLocks] = useState<TaskPageAssignmentLock[]>([]);
  const [taskPageLocksStatus, setTaskPageLocksStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [taskPageLocksResultScopeKey, setTaskPageLocksResultScopeKey] = useState('');
  const [taskPageLocksErrorMessage, setTaskPageLocksErrorMessage] = useState('');
  const [pageLocksRetryCount, setPageLocksRetryCount] = useState(0);
  const [successMessage, setSuccessMessage] = useState('');
  const isSubmittingRef = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const backgroundSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const nextBackgroundSaveIdRef = useRef(0);
  const taskPageLocksRequestRef = useRef(0);
  const taskPageLocksCacheRef = useRef(new Map<string, TaskPageAssignmentLock[]>());
  const taskPageLocksInFlightRef = useRef(new Map<string, Promise<TaskPageAssignmentLock[]>>());
  const getTaskPageLocksRef = useRef(getTaskPageLocks);
  getTaskPageLocksRef.current = getTaskPageLocks;
  const editLockReason = editClassAssignment
    ? getClassTaskAssignmentEditLockReason(
      editClassAssignment.taskIds
        .map((taskId) => dailyTasks.find((task) => task.id === taskId))
        .filter((task): task is DailyTask => Boolean(task)),
    )
    : editTask ? getTaskEditLockReason(editTask) : undefined;

  const getStudentResource = (studentId: string, targetResourceId: string) =>
    studentResources.find((assignment) =>
      assignment.studentId === studentId
      && assignment.resourceId === targetResourceId
      && (currentUser.role !== 'TEACHER' || (
        assignment.status === 'ACTIVE'
        && assignment.isActive !== false
        && (assignment.organizationId === undefined
          || organizationIdsMatch(assignment.organizationId, currentUser.organizationId))
      ))
    );

  // Auto-scroll the result banner into view so the user always sees the
  // outcome of a submit (error/partial-failure/success), even though the
  // submit button lives at the bottom of a potentially long form.
  useEffect(() => {
    if (errorMessage || successMessage) {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [errorMessage, successMessage]);

  // Auto-fill when editing or opening
  useEffect(() => {
    if (editTask) {
      const secondTask = editClassAssignment?.parts[1]?.task;
      const editStudent = studentProfiles.find((student) => student.id === selectedStudentId);
      setSelectedClassId(editClassAssignment?.classId || editStudent?.classId || 'INDEPENDENT');
      setTaskDate(editTask.startDate || editTask.taskDate);
      setDueDate(editTask.dueDate || editTask.taskDate);
      setSubjectId(editTask.subjectId);
      setResourceId(editTask.resourceId || '');
      setResourceTopicId(editTask.resourceTopicId || '');
      setSecondResourceTopicId(secondTask?.resourceTopicId || '');
      setStartPage(editTask.startPage || 1);
      setEndPage(editTask.endPage || 1);
      setSelectedTopicPageRange(editTask.startPage && editTask.endPage
        ? {startPage: editTask.startPage, endPage: editTask.endPage}
        : undefined);
      setSecondTopicPageRange(secondTask?.startPage && secondTask.endPage
        ? {startPage: secondTask.startPage, endPage: secondTask.endPage}
        : undefined);
      setDescription(editTask.description || '');
    } else {
      setIsMakeupAssignment(false);
      setUsePageAssignment(false);
      setTestSelection({resourceId: '', tests: []});
      setSelectedClassStudentIds(null);
      setResourceTopicId('');
      setSecondResourceTopicId('');
      setDescription('');
      setErrorMessage('');
      setSuccessMessage('');
      const initialDate = getLocalToday();
      setTaskDate(initialDate);
      setDueDate(initialDate);
      setSelectedStudentIds(selectedStudentId ? [selectedStudentId] : []);
      const initialStudent = studentProfiles.find((student) => student.id === selectedStudentId);
      setSelectedClassId(initialStudent?.classId || (selectedStudentId && !initialStudent?.classId ? 'INDEPENDENT' : ''));
      const studentAccessibleResources = selectedStudentId && teacherLibraryAccess
        ? allowedTeacherResources.filter((resource) =>
          canTeacherAssignResourceToStudent(teacherLibraryAccess, resource.id, selectedStudentId)
        )
        : allowedTeacherResources;
      // Prefer an individually assigned resource, otherwise use another valid path for this student.
      const studentAssigned = studentResources.filter(
        (sr) => sr.studentId === (selectedStudentId || '')
          && sr.status === 'ACTIVE'
          && sr.isActive !== false
          && (sr.organizationId === undefined
            || organizationIdsMatch(sr.organizationId, currentUser.organizationId))
          && (currentUser.role !== 'TEACHER'
            || studentAccessibleResources.some((resource) => resource.id === sr.resourceId))
      );
      if (studentAssigned.length > 0) {
        const firstSr = studentAssigned[0];
        const matchRes = studentAccessibleResources.find((r) => r.id === firstSr.resourceId);
        if (matchRes) {
          setSubjectId(matchRes.subjectId);
          setResourceId(matchRes.id);
          setStartPage(firstSr.assignedStartPage);
          setEndPage(Math.min(firstSr.assignedStartPage + 4, firstSr.assignedEndPage));
        }
      } else if (studentAccessibleResources.length > 0) {
        const firstMatch = studentAccessibleResources.find((r) => r.subjectId === defaultSubjectId) || studentAccessibleResources[0];
        setSubjectId(firstMatch.subjectId);
        setResourceId(firstMatch.id);
        setStartPage(firstMatch.startPage || 1);
        setEndPage(Math.min((firstMatch.startPage || 1) + 4, firstMatch.endPage || 100));
      } else {
        setResourceId('');
      }
    }
  }, [editTask, editClassAssignment, isOpen, selectedStudentId, studentProfiles]);

  const filteredTopics = resourceTopics.filter((t) => t.resourceId === resourceId);
  const selectedTopic = filteredTopics.find((topic) => topic.id === resourceTopicId);
  const secondSelectedTopic = filteredTopics.find((topic) => topic.id === secondResourceTopicId);
  const taskStartPage = selectedTopic?.startPage ?? startPage;
  const taskEndPage = selectedTopic?.endPage ?? endPage;
  const selectedTopicAssignments = [selectedTopic, secondSelectedTopic]
    .filter((topic): topic is NonNullable<typeof topic> => Boolean(topic))
    .map((topic, index) => {
      const pageRange = index === 0 ? selectedTopicPageRange : secondTopicPageRange;
      return {
        topic,
        startPage: pageRange?.startPage ?? topic.startPage,
        endPage: pageRange?.endPage ?? topic.endPage,
      };
    });
  const canEditSecondTopic = !editTask
    || Boolean(editClassAssignment && editClassAssignment.parts.length > 1);
  const legacyTopiclessEdit = Boolean(editTask && !editTask.resourceTopicId && resourceId === editTask.resourceId);
  const accessibleStudents = currentUser.role === 'TEACHER'
    ? getTeacherStudents(currentUser.id)
    : studentProfiles;
  const teacherClassIds = teacherLibraryAccess?.classIds ?? new Set<string>();
  const accessibleClasses = classes.filter((classItem) =>
    (currentUser.role !== 'TEACHER' || teacherClassIds.has(classItem.id))
    && organizationIdsMatch(classItem.organizationId, currentUser.organizationId)
  );
  const visibleStudents = accessibleStudents.filter((studentOption) => {
    const user = users.find((candidate) => candidate.id === studentOption.userId);
    if (user?.role !== 'STUDENT' || user.isActive === false) return false;
    if (selectedClassId === 'INDEPENDENT') return !studentOption.classId;
    if (!selectedClassId) return false;
    return studentOption.classId === selectedClassId;
  });
  const classRosterStudentIds = selectedClassId && selectedClassId !== 'INDEPENDENT'
    ? visibleStudents.map((studentOption) => studentOption.id)
    : [];
  const requestedClassStudentIds = selectedClassStudentIds === null
    ? classRosterStudentIds
    : classRosterStudentIds.filter((studentId) => selectedClassStudentIds.includes(studentId));
  const taskStudentIds = editClassAssignment
    ? Array.from(new Set(editClassAssignment.taskIds
      .map((id) => dailyTasks.find((task) => task.id === id)?.studentId)
      .filter((studentId): studentId is string => Boolean(studentId))))
    : editTask
      ? [selectedStudentId]
    : selectedClassId === 'INDEPENDENT'
      ? selectedStudentIds.slice(0, 1)
      : selectedClassId && isMakeupAssignment
        ? selectedStudentIds.slice(0, 1)
      : selectedClassId
        ? requestedClassStudentIds
        : [];
  const editingTaskIds = new Set(editClassAssignment?.taskIds ?? (editTask ? [editTask.id] : []));
  const taskStudentIdsKey = JSON.stringify(taskStudentIds);
  const taskAssignmentMode = resolveTaskAssignmentMode(selectedClassId, isMakeupAssignment, taskStudentIds.length);
  const pageLockClassId = !editTask && selectedClassId && selectedClassId !== 'INDEPENDENT' && !isMakeupAssignment
    ? selectedClassId
    : undefined;
  const hasPageLockTarget = !isTestAssignment && (pageLockClassId
    ? classRosterStudentIds.length > 0
    : taskStudentIds.length > 0);
  const pageLockScopeKey = `${pageLockClassId ?? ''}:${resourceId}:${pageLockClassId ? 'CLASS' : taskStudentIdsKey}`;
  const invalidateTaskPageLocks = (scopeKey: string) => {
    taskPageLocksCacheRef.current.delete(scopeKey);
    taskPageLocksInFlightRef.current.delete(scopeKey);
    if (scopeKey === pageLockScopeKey) setPageLocksRetryCount((count) => count + 1);
  };
  useEffect(() => {
    const requestId = ++taskPageLocksRequestRef.current;
    if (!isOpen || !resourceId || !hasPageLockTarget) {
      setTaskPageLocks([]);
      setTaskPageLocksStatus('idle');
      setTaskPageLocksResultScopeKey('');
      setTaskPageLocksErrorMessage('');
      return;
    }

    if (taskPageLocksCacheRef.current.has(pageLockScopeKey)) {
      setTaskPageLocks(taskPageLocksCacheRef.current.get(pageLockScopeKey) ?? []);
      setTaskPageLocksStatus('loaded');
      setTaskPageLocksResultScopeKey(pageLockScopeKey);
      setTaskPageLocksErrorMessage('');
      return;
    }

    setTaskPageLocks([]);
    setTaskPageLocksStatus('loading');
    setTaskPageLocksResultScopeKey('');
    setTaskPageLocksErrorMessage('');
    if (classResourceAssignmentsStatus === 'IDLE' || classResourceAssignmentsStatus === 'LOADING') return;
    let request = taskPageLocksInFlightRef.current.get(pageLockScopeKey);
    if (!request) {
      request = getTaskPageLocksRef.current(pageLockClassId ? [] : taskStudentIds, resourceId, pageLockClassId);
      taskPageLocksInFlightRef.current.set(pageLockScopeKey, request);
      request.then((locks) => {
        taskPageLocksCacheRef.current.set(pageLockScopeKey, locks);
        if (taskPageLocksInFlightRef.current.get(pageLockScopeKey) === request) {
          taskPageLocksInFlightRef.current.delete(pageLockScopeKey);
        }
      }, () => {
        if (taskPageLocksInFlightRef.current.get(pageLockScopeKey) === request) {
          taskPageLocksInFlightRef.current.delete(pageLockScopeKey);
        }
      });
    }
    request.then((locks) => {
      if (taskPageLocksRequestRef.current !== requestId) return;
      setTaskPageLocks(locks);
      setTaskPageLocksStatus('loaded');
      setTaskPageLocksResultScopeKey(pageLockScopeKey);
      setTaskPageLocksErrorMessage('');
    }).catch((error: unknown) => {
      if (taskPageLocksRequestRef.current !== requestId) return;
      console.error('TASK_PAGE_LOCKS_LOAD_FAILED', error);
      setTaskPageLocks([]);
      setTaskPageLocksStatus('error');
      setTaskPageLocksResultScopeKey(pageLockScopeKey);
      setTaskPageLocksErrorMessage(error instanceof Error && error.message !== 'Supabase task operation failed.'
        ? error.message
        : '');
    });
    return () => {
      if (taskPageLocksRequestRef.current === requestId) {
        taskPageLocksRequestRef.current += 1;
      }
    };
  }, [isOpen, resourceId, taskStudentIdsKey, pageLockScopeKey, hasPageLockTarget, pageLockClassId, classResourceAssignmentsStatus, pageLocksRetryCount]);

  const primaryStudentId = editTask ? selectedStudentId : (taskStudentIds[0] || '');
  const resourceIdsAvailableForTargets = teacherLibraryAccess && taskStudentIds.length > 0
    ? new Set(
      [...(teacherLibraryAccess.resourceIdsByStudent.get(taskStudentIds[0]) ?? [])]
        .filter((resourceId) =>
          taskStudentIds.slice(1).every((studentId) =>
            teacherLibraryAccess.resourceIdsByStudent.get(studentId)?.has(resourceId) === true
          )
        )
    )
    : undefined;
  const isPrivateAssignment = selectedClassId === 'INDEPENDENT'
    || (taskStudentIds.length > 0 && taskStudentIds.every((id) => !studentProfiles.find((student) => student.id === id)?.classId));
  const resourcesAvailableForTargets = allowedTeacherResources.filter((resource) =>
    currentUser.role !== 'TEACHER'
    || !teacherLibraryAccess
    || (taskStudentIds.length === 0
      ? resource.subjectId === currentTeacherProfile?.branchSubjectId
      : resourceIdsAvailableForTargets?.has(resource.id))
  );
  const allowedSubjects = isPrivateAssignment
    ? subjects.filter((subject) => resourcesAvailableForTargets.some((resource) => resource.subjectId === subject.id))
    : teacherAllowedSubjects;
  const filteredResources = resourcesAvailableForTargets.filter((resource) =>
    (!isPrivateAssignment || resource.subjectId === subjectId)
  );
  const selectableResourceIdsKey = JSON.stringify(filteredResources.map((resource) => resource.id));
  useEffect(() => {
    if (!isOpen || editTask || classResourceAssignmentsStatus !== 'READY') return;
    if (resourceId && !filteredResources.some((resource) => resource.id === resourceId)) {
      setResourceId('');
      setResourceTopicId('');
      setSecondResourceTopicId('');
    }
  }, [isOpen, editTask, resourceId, selectableResourceIdsKey, classResourceAssignmentsStatus]);
  const selectedStudent = studentProfiles.find((studentOption) => studentOption.id === primaryStudentId);
  const getTopicPageSegments = (topic: {startPage: number; endPage: number}): TopicPageSegment[] => {
    const lockedRanges = taskPageLocks
      .filter((lock) =>
        !editingTaskIds.has(lock.taskId)
        && (pageLockClassId
          ? classRosterStudentIds.includes(lock.studentId)
          : taskStudentIds.includes(lock.studentId))
        && lock.resourceId === resourceId
        && lock.startPage <= topic.endPage
        && lock.endPage >= topic.startPage
      )
      .map((lock) => ({
        startPage: Math.max(topic.startPage, Math.min(lock.startPage, lock.endPage)),
        endPage: Math.min(topic.endPage, Math.max(lock.startPage, lock.endPage)),
      }))
      .sort((left, right) => left.startPage - right.startPage);
    const mergedLockedRanges: {startPage: number; endPage: number}[] = [];
    for (const range of lockedRanges) {
      const previous = mergedLockedRanges[mergedLockedRanges.length - 1];
      if (previous && range.startPage <= previous.endPage + 1) {
        previous.endPage = Math.max(previous.endPage, range.endPage);
      } else {
        mergedLockedRanges.push({...range});
      }
    }

    const segments: TopicPageSegment[] = [];
    const addSegment = (startPage: number, endPage: number, lockedForIndividual: boolean) => {
      const range = {startPage, endPage};
      segments.push({
        ...range,
        isLocked: pageLockClassId
          ? !getClassAvailability([range], classRosterStudentIds).hasAvailableStudents
          : lockedForIndividual,
      });
    };
    let nextPage = topic.startPage;
    for (const range of mergedLockedRanges) {
      if (nextPage < range.startPage) {
        addSegment(nextPage, range.startPage - 1, false);
      }
      addSegment(range.startPage, range.endPage, true);
      nextPage = range.endPage + 1;
    }
    if (nextPage <= topic.endPage) {
      addSegment(nextPage, topic.endPage, false);
    }
    return segments;
  };
  const getClassAvailability = (
    ranges: {startPage: number; endPage: number}[],
    selectedStudentIds = taskStudentIds,
  ) => getClassTaskRecipientAvailability({
    studentIds: classRosterStudentIds,
    selectedStudentIds,
    locks: taskPageLocks,
    resourceId,
    ranges,
    excludeTaskId: editTask?.id,
  });
  const getOverlappingPageLocks = (startPageValue: number, endPageValue: number) => taskPageLocks.filter((lock) =>
    !editingTaskIds.has(lock.taskId)
    && (pageLockClassId
      ? classRosterStudentIds.includes(lock.studentId)
      : taskStudentIds.includes(lock.studentId))
    && lock.resourceId === resourceId
    && startPageValue <= lock.endPage
    && endPageValue >= lock.startPage
  );
  const pageLocksReady = !resourceId
    || !hasPageLockTarget
    || (taskPageLocksStatus === 'loaded' && taskPageLocksResultScopeKey === pageLockScopeKey);
  const currentPageLocksFailed = Boolean(resourceId
    && hasPageLockTarget
    && taskPageLocksStatus === 'error'
    && taskPageLocksResultScopeKey === pageLockScopeKey);
  const hasPreviousTopicAssignment = (topic: {startPage: number; endPage: number}) =>
    getTopicPageSegments(topic).every((segment) => segment.isLocked);
  const overlapsOtherSelectedTopic = (
    topic: {id: string; startPage: number; endPage: number},
    otherTopic: {id: string; startPage: number; endPage: number} | undefined,
  ) => Boolean(otherTopic
    && otherTopic.id !== topic.id
    && topic.startPage <= otherTopic.endPage
    && topic.endPage >= otherTopic.startPage);
  const selectedTopicHasHistory = Boolean(selectedTopic && hasPreviousTopicAssignment(selectedTopic));
  const secondTopicHasHistory = Boolean(secondSelectedTopic && hasPreviousTopicAssignment(secondSelectedTopic));
  const classAssignmentAvailability = getClassAvailability(isTestAssignment ? [] : selectedTopicAssignments);
  const classAssignmentStudentIds = classAssignmentAvailability.recipientStudentIds;
  const selectedTopicRange = selectedTopicAssignments.find((assignment) =>
    assignment.topic?.id === selectedTopic?.id
  );
  const selectedTopicLockedStudents = selectedTopic
    ? pageLockClassId
      ? getClassAvailability(
        selectedTopicRange
          ? [{
            startPage: selectedTopicRange.startPage ?? selectedTopic.startPage,
            endPage: selectedTopicRange.endPage ?? selectedTopic.endPage,
          }]
          : [{startPage: selectedTopic.startPage, endPage: selectedTopic.endPage}],
        classRosterStudentIds,
      ).lockedStudentIds
      : new Set(getOverlappingPageLocks(
        selectedTopicRange?.startPage ?? selectedTopic.startPage,
        selectedTopicRange?.endPage ?? selectedTopic.endPage,
      ).map((lock) => lock.studentId))
    : new Set<string>();
  const secondTopicLockedStudents = secondSelectedTopic
    ? pageLockClassId
      ? getClassAvailability(
        [{startPage: secondTopicPageRange?.startPage ?? secondSelectedTopic.startPage,
          endPage: secondTopicPageRange?.endPage ?? secondSelectedTopic.endPage}],
        classRosterStudentIds,
      ).lockedStudentIds
      : new Set(getOverlappingPageLocks(
        secondTopicPageRange?.startPage ?? secondSelectedTopic.startPage,
        secondTopicPageRange?.endPage ?? secondSelectedTopic.endPage,
      ).map((lock) => lock.studentId))
    : new Set<string>();
  const classPageLockStudentCount = new Set(taskPageLocks.map((lock) => lock.studentId)).size;

  const handleResourceChange = (newResId: string) => {
    setResourceId(newResId);
    setUsePageAssignment(false);
    setTestSelection({resourceId: newResId, tests: []});
    setTestTeacherId('');
    const book = resources.find((resource) => resource.id === newResId);
    if (book) setSubjectId(book.subjectId);
    setResourceTopicId('');
    setSecondResourceTopicId('');
    setSelectedTopicPageRange(undefined);
    setSecondTopicPageRange(undefined);
    if (!newResId) return;

    const assigned = getStudentResource(primaryStudentId, newResId);
    if (assigned) {
      setStartPage(assigned.assignedStartPage);
      setEndPage(Math.min(assigned.assignedStartPage + 4, assigned.assignedEndPage));
    } else {
      const res = resources.find((r) => r.id === newResId);
      if (res) {
        setStartPage(res.startPage || 1);
        setEndPage(Math.min((res.startPage || 1) + 4, res.endPage || res.totalPages || 100));
      }
    }
  };

  useEffect(() => {
    if (!isOpen || !isPrivateAssignment) return;
    if (!resourceId) return;

    const selectedResource = resourcesAvailableForTargets.find((resource) => resource.id === resourceId);
    if (
      allowedSubjects.some((subject) => subject.id === subjectId)
      && selectedResource
      && selectedResource.subjectId === subjectId
    ) return;

    const nextResource = resourcesAvailableForTargets.find((resource) => resource.subjectId === subjectId)
      || resourcesAvailableForTargets[0];
    if (!nextResource) {
      setResourceId('');
      setSubjectId('');
      return;
    }

    setSubjectId(nextResource.subjectId);
    setResourceId(nextResource.id);
    const assigned = getStudentResource(primaryStudentId, nextResource.id);
    setStartPage(assigned?.assignedStartPage ?? nextResource.startPage ?? 1);
    setEndPage(assigned
      ? Math.min(assigned.assignedStartPage + 4, assigned.assignedEndPage)
      : Math.min((nextResource.startPage || 1) + 4, nextResource.endPage || nextResource.totalPages || 100));
  }, [
    isOpen,
    isPrivateAssignment,
    allowedSubjects,
    resourcesAvailableForTargets,
    primaryStudentId,
    resourceId,
    subjectId,
  ]);

  const dialog=useModalKeyboard<HTMLDivElement>(isOpen,onClose,isSubmitting);
  if (!isOpen) return null;

  const handleTopicChange = (tId: string) => {
    setResourceTopicId(tId);
    setSelectedTopicPageRange(undefined);
    if (tId && tId === secondResourceTopicId) setSecondResourceTopicId('');
    const selectedTopic = filteredTopics.find((t) => t.id === tId);
    if (selectedTopic) {
      const firstAvailableRange = getTopicPageSegments(selectedTopic).find((segment) => !segment.isLocked);
      if (firstAvailableRange) {
        setSelectedTopicPageRange({
          startPage: firstAvailableRange.startPage,
          endPage: firstAvailableRange.endPage,
        });
        setStartPage(firstAvailableRange.startPage);
        setEndPage(firstAvailableRange.endPage);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (showCatalogue) return;
    if (editLockReason) {
      setErrorMessage(editLockReason);
      return;
    }
    setErrorMessage('');
    setSuccessMessage('');
    const pageLockScopeKeyAtSubmit = pageLockScopeKey;

    if (isTestAssignment) {
      const studentIds = editClassAssignment ? [] : taskAssignmentMode === 'CLASS_ATOMIC' ? classAssignmentStudentIds : taskStudentIds;
      if ((!editTask && (!resourceId || !chosenTests.length || !studentIds.length || taskAssignmentMode === 'INVALID'))
        || (dueDate && dueDate < taskDate)) {
        setErrorMessage('Kitap, test ve geçerli ödev hedefi seçin. Bitiş tarihi başlangıçtan önce olamaz.');
        return;
      }
      if (!acquireSubmitLock(isSubmittingRef)) return;
      setIsSubmitting(true);
      const testTeacher = currentTeacherProfile?.id || editTask?.teacherId || testTeacherId;
      if (!testTeacher) {
        setErrorMessage('Ödevi kontrol edecek öğretmeni seçin.');
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        return;
      }
      const input = {
        resourceId, teacherId: testTeacher,
        taskDate, dueDate: dueDate || taskDate, description,
        studentIds, classId: taskAssignmentMode === 'CLASS_ATOMIC' ? selectedClassId : undefined,
        assignmentKind: taskAssignmentMode === 'MAKEUP' ? 'MAKEUP' : 'INDIVIDUAL',
        testSelections: chosenTests.map((test) => ({resourceTestId: test.id, expectedRevision: test.revision})),
        taskId: editTask?.id, assignmentId: editClassAssignment?.assignmentId,
      };
      const body = JSON.stringify(input);
      if (testRequest.current?.body !== body) testRequest.current = {body, key: crypto.randomUUID()};
      try {
        const result = await testHomeworkRequest<{studentCount?: number}>(editTask ? 'edit' : 'create', {
          ...input, requestKey: testRequest.current.key,
        });
        refreshTestHomework();
        if (editTask) onClose();
        else {
          setTestSelection({resourceId, tests: []});
          setTestCatalogRevision(value => value + 1);
          setSuccessMessage(`${result.studentCount ?? studentIds.length} öğrenciye test ödevi verildi.`);
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Test ödevi kaydedilemedi.');
      } finally {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
      return;
    }
    if (editTask?.taskType === 'TEST_TARGET') {
      setErrorMessage('Test ödevi düzenleme bu ortamda kapalı.');
      return;
    }

    if (resourceId && !selectedTopic && !legacyTopiclessEdit) {
      setErrorMessage('Lütfen ödev verilecek konuyu seçin. Sayfalar konuya göre otomatik belirlenir.');
      return;
    }
    if (resourceId && secondResourceTopicId && !secondSelectedTopic) {
      setErrorMessage('İkinci ödev için geçerli bir konu seçin.');
      return;
    }
    if (resourceId && selectedTopicAssignments.some(({startPage: assignmentStart, endPage: assignmentEnd}) =>
      !Number.isInteger(assignmentStart)
      || !Number.isInteger(assignmentEnd)
      || assignmentStart < 1
      || assignmentStart > assignmentEnd
    )) {
      setErrorMessage('Bitiş sayfası başlangıç sayfasından küçük olamaz.');
      return;
    }

    if (dueDate && dueDate < taskDate) {
      setErrorMessage('Bitiş tarihi (son teslim), başlangıç tarihinden önce olamaz.');
      return;
    }

    const selectedRes = resources.find((r) => r.id === resourceId);
    if (selectedRes?.isArchived) {
      setErrorMessage(`İşlem Reddedildi: Arşivlenmiş bir kaynak ("${selectedRes.title}") ile yeni ödev görevi oluşturulamaz.`);
      return;
    }

    if (!resourceId && !description.trim()) {
      setErrorMessage('Serbest görev için bir yönerge yazın.');
      return;
    }

    const isClassTarget = Boolean(selectedClassId && selectedClassId !== 'INDEPENDENT');
    if (!editTask && !selectedClassId) {
      setErrorMessage('Lütfen bir sınıf veya özel öğrenci hedefi seçin.');
      return;
    }
    if (
      (isClassTarget
        ? !accessibleClasses.some((classItem) => classItem.id === selectedClassId)
        : taskStudentIds.length === 0)
      || taskStudentIds.some((studentId) => !accessibleStudents.some((student) => student.id === studentId))
    ) {
      setErrorMessage('Lütfen sınıfı veya ödev verilecek özel öğrenciyi seçin.');
      return;
    }
    if (!editTask && taskAssignmentMode === 'INVALID' && isMakeupAssignment) {
      setErrorMessage('Telafi ödevi yalnızca seçilen tek bir öğrenciye verilebilir.');
      return;
    }
    if (!editTask && selectedClassId === 'INDEPENDENT' && taskStudentIds.length !== 1) {
      setErrorMessage('Özel ödev yalnızca tek bir öğrenciye verilebilir.');
      return;
    }
    if (!editTask && selectedClassId === 'INDEPENDENT' && taskStudentIds.some((studentId) =>
      Boolean(studentProfiles.find((student) => student.id === studentId)?.classId)
    )) {
      setErrorMessage('Tekil ödev yalnızca sınıfa bağlı olmayan özel öğrenciye verilebilir. Sınıf öğrencisine tek başına ödev verilemez.');
      return;
    }
    if (!editTask && taskAssignmentMode === 'CLASS_ATOMIC' && classAssignmentStudentIds.length === 0) {
      setErrorMessage('Seçilen konu ve sayfalar için en az bir uygun öğrenci seçin.');
      return;
    }
    if (!editTask && selectedClassId && selectedClassId !== 'INDEPENDENT' && taskStudentIds.some((studentId) =>
      studentProfiles.find((student) => student.id === studentId)?.classId !== selectedClassId
    )) {
      setErrorMessage('Sınıf ödevi yalnızca seçilen sınıfın öğrencilerine verilebilir.');
      return;
    }

    if (resourceId && hasPageLockTarget) {
      if (!pageLocksReady) {
        setErrorMessage(currentPageLocksFailed
          ? 'Ödev geçmişi yüklenemedi. Tekrar ödev verilmesini önlemek için kayıt engellendi; kaynağı veya hedefi yeniden seçerek tekrar deneyin.'
          : 'Ödev geçmişi doğrulanıyor. Güvenliğiniz için geçmiş yüklenmeden kayıt yapılamaz.');
        return;
      }
      const rangesToAssign = legacyTopiclessEdit
        ? [{startPage: taskStartPage, endPage: taskEndPage}]
        : selectedTopicAssignments;
      const lockedStudentIds = new Set(rangesToAssign.flatMap((range) =>
        getOverlappingPageLocks(range.startPage, range.endPage).map((lock) => lock.studentId)
      ));
      if (lockedStudentIds.size > 0 && taskAssignmentMode !== 'CLASS_ATOMIC') {
        setErrorMessage('Bu öğrenciye seçilen sayfalar daha önce atanmış. Farklı bir konu seçin.');
        return;
      }
      if (selectedTopicAssignments.some((assignment, index) =>
        selectedTopicAssignments.slice(index + 1).some((other) =>
          assignment.startPage <= other.endPage && assignment.endPage >= other.startPage
        )
      )) {
        setErrorMessage('Seçilen ödev konularının sayfaları birbiriyle çakışıyor. Çakışmayan konular seçin.');
        return;
      }
    }

    if (
      resourceId
      && currentUser.role === 'TEACHER'
      && teacherLibraryAccess
      && (taskAssignmentMode === 'CLASS_ATOMIC' ? classAssignmentStudentIds : taskStudentIds).some((studentId) =>
        !canTeacherAssignResourceToStudent(teacherLibraryAccess, resourceId, studentId)
      )
    ) {
      setErrorMessage('Bu kaynak, seçilen öğrencilerden en az biri için size atanmış erişim kapsamında değildir.');
      return;
    }

    if (!acquireSubmitLock(isSubmittingRef)) return;
    setIsSubmitting(true);

    try {
      if (editClassAssignment && editTask) {
        if (resourceId && selectedTopicAssignments.length !== editClassAssignment.parts.length
          && !legacyTopiclessEdit) {
          setErrorMessage('Toplu atamadaki konu sayısı korunmalıdır.');
          return;
        }
        const patches: ClassTaskAssignmentPatch[] = editClassAssignment.parts.map((part, index) => {
          const assignment = selectedTopicAssignments[index];
          return {
            taskIds: part.taskIds,
            updates: {
              subjectId: selectedRes?.subjectId || subjectId,
              resourceId: resourceId || undefined,
              resourceTopicId: assignment?.topic?.id,
              taskDate,
              dueDate: dueDate || taskDate,
              taskType: resourceId
                ? (assignment?.topic ? 'TOPIC_TARGET' : editTask.taskType)
                : 'FREE_TASK',
              targetQuestionCount: 0,
              targetDurationMinutes: 0,
              startPage: resourceId ? assignment?.startPage ?? part.task.startPage : undefined,
              endPage: resourceId ? assignment?.endPage ?? part.task.endPage : undefined,
              description: description.trim() || undefined,
            },
          };
        });
        await updateClassDailyTasks(editClassAssignment.assignmentId, patches);
        onClose();
      } else if (editTask) {
        await updateDailyTask(editTask.id, {
          subjectId: selectedRes?.subjectId || subjectId,
          resourceId: resourceId || undefined,
          resourceTopicId: resourceTopicId || undefined,
          taskDate,
          startDate: taskDate,
          dueDate: dueDate || taskDate,
          taskType: resourceId ? (selectedTopic ? 'TOPIC_TARGET' : editTask.taskType) : 'FREE_TASK',
          targetQuestionCount: 0,
          targetDurationMinutes: 0,
          startPage: resourceId ? taskStartPage : undefined,
          endPage: resourceId ? taskEndPage : undefined,
          description: description.trim() || undefined,
        });
        onClose();
      } else {
        const assignmentsToCreate = resourceId
          ? selectedTopicAssignments
          : [{topic: undefined, startPage: undefined, endPage: undefined}];
        if (taskAssignmentMode === 'CLASS_ATOMIC') {
          const assignments = assignmentsToCreate.map((assignment) => ({
            teacherId: currentTeacherProfile?.id || 'tp-ahmet',
            subjectId: selectedRes?.subjectId || subjectId,
            resourceId: resourceId || undefined,
            resourceTopicId: assignment.topic?.id,
            taskDate,
            dueDate: dueDate || taskDate,
            taskType: resourceId ? 'TOPIC_TARGET' as const : 'FREE_TASK' as const,
            targetQuestionCount: 0,
            targetDurationMinutes: 0,
            startPage: assignment.startPage,
            endPage: assignment.endPage,
            description: description.trim() || undefined,
          }));
          const idempotencyKey = await createClassTaskIdempotencyKey(
            currentUser.id,
            selectedClassId,
            assignments,
            classAssignmentStudentIds,
          );
          const result = await createClassDailyTasks({
            classId: selectedClassId,
            idempotencyKey,
            studentIds: classAssignmentStudentIds,
            assignments,
          });
          invalidateTaskPageLocks(pageLockScopeKeyAtSubmit);
          const summary = result.replayed
            ? `Ödev ataması doğrulandı: ${result.studentCount}/${result.studentCount} öğrenci, ${result.createdCount} kayıt. Yeni kayıt oluşturulmadı.`
            : `${result.studentCount}/${result.studentCount} öğrenciye ${result.createdCount} ödev kaydı başarıyla atandı.`;
          const backgroundSaveId = ++nextBackgroundSaveIdRef.current;
          setBackgroundTaskSaves((previous) => [...previous, {
            id: backgroundSaveId,
            completed: result.createdCount,
            total: result.createdCount,
            status: 'completed',
            summary,
            failures: [],
          }]);
          setSuccessMessage(summary);
          setSelectedStudentIds([]);
          setResourceTopicId('');
          setSecondResourceTopicId('');
          setSelectedTopicPageRange(undefined);
          setSecondTopicPageRange(undefined);
          setDescription('');
          isSubmittingRef.current = false;
          setIsSubmitting(false);
        } else {
          const alreadyAssigned: {studentId: string; topicTitle?: string}[] = [];
          const eligibleAssignments: {
            studentId: string;
            topic: typeof selectedTopic;
            startPage?: number;
            endPage?: number;
          }[] = [];
          for (const studentId of taskStudentIds) {
            for (const assignment of assignmentsToCreate) {
              const existingTask = resourceId
                ? findOverlappingHomeworkAssignment(
                  dailyTasks,
                  studentId,
                  resourceId,
                  assignment.startPage!,
                  assignment.endPage!,
                  editTask?.id,
                )
                : undefined;
              if (existingTask) {
                alreadyAssigned.push({studentId, topicTitle: assignment.topic?.title});
              } else {
                eligibleAssignments.push({studentId, ...assignment});
              }
            }
          }

          const backgroundSaveId = ++nextBackgroundSaveIdRef.current;
          const backgroundSave: BackgroundTaskSave = {
            id: backgroundSaveId,
            completed: alreadyAssigned.length,
            total: alreadyAssigned.length + eligibleAssignments.length,
            status: 'queued',
            failures: [],
          };
          setBackgroundTaskSaves((previous) => [...previous, backgroundSave]);
          backgroundSaveQueueRef.current = backgroundSaveQueueRef.current.then(async () => {
            const successes: string[] = [];
            const failures: BackgroundTaskSave['failures'] = [];
            setBackgroundTaskSaves((previous) => previous.map((save) =>
              save.id === backgroundSaveId ? {...save, status: 'running'} : save
            ));
            try {
              await runLimited(eligibleAssignments, 4, async (assignment) => {
                try {
                  await addDailyTask({
                    studentId: assignment.studentId,
                    teacherId: currentTeacherProfile?.id || 'tp-ahmet',
                    subjectId: selectedRes?.subjectId || subjectId,
                    resourceId: resourceId || undefined,
                    resourceTopicId: assignment.topic?.id,
                    taskDate,
                    startDate: taskDate,
                    dueDate: dueDate || taskDate,
                    taskType: resourceId ? 'TOPIC_TARGET' : 'FREE_TASK',
                    targetQuestionCount: 0,
                    targetDurationMinutes: 0,
                    startPage: assignment.startPage,
                    endPage: assignment.endPage,
                    description: description.trim() || undefined,
                    assignmentKind: taskAssignmentMode === 'MAKEUP' ? 'MAKEUP' : 'INDIVIDUAL',
                  });
                  successes.push(assignment.studentId);
                } catch (error) {
                  const studentOption = studentProfiles.find((student) => student.id === assignment.studentId);
                  const user = users.find((item) => item.id === studentOption?.userId);
                  failures.push({
                    id: `${assignment.studentId}-${assignment.topic?.id || 'free-task'}`,
                    name: [user?.fullName || assignment.studentId, assignment.topic?.title].filter(Boolean).join(' · '),
                    error: error instanceof Error ? error.message : 'Bilinmeyen hata',
                  });
                } finally {
                  setBackgroundTaskSaves((previous) => previous.map((save) =>
                    save.id === backgroundSaveId ? {...save, completed: save.completed + 1} : save
                  ));
                }
              });
              const summary = failures.length > 0
                ? `${successes.length} ödev kaydı başarılı, ${alreadyAssigned.length} zaten atanmış, ${failures.length} başarısız.`
                : alreadyAssigned.length > 0
                  ? `${successes.length} ödev kaydı başarılı, ${alreadyAssigned.length} seçilen ödev zaten atanmıştı.`
                  : `${successes.length} ödev kaydı başarıyla kaydedildi.`;
              setBackgroundTaskSaves((previous) => previous.map((save) =>
                save.id === backgroundSaveId
                  ? {...save, status: failures.length > 0 ? 'failed' : 'completed', summary, failures}
                  : save
              ));
            } catch (error) {
              console.error('BACKGROUND_TASK_SAVE_FAILED', error);
              setBackgroundTaskSaves((previous) => previous.map((save) =>
                save.id === backgroundSaveId
                  ? {
                    ...save,
                    status: 'failed',
                    summary: error instanceof Error ? error.message : 'Ödev kayıt işlemi tamamlanamadı.',
                  }
                  : save
              ));
            } finally {
              invalidateTaskPageLocks(pageLockScopeKeyAtSubmit);
            }
          });

          setSuccessMessage('Ödev kaydediliyor; yeni ödev formu kısa süre içinde hazır olacak.');
          await new Promise<void>((resolve) => window.setTimeout(resolve, 650));
          isSubmittingRef.current = false;
          setIsSubmitting(false);
          setSelectedStudentIds([]);
          setResourceTopicId('');
          setDescription('');
          setSuccessMessage('Yeni ödev için form hazır. Önceki kayıtların durumu aşağıda gösteriliyor.');
        }
      }
    } catch (err: any) {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      setErrorMessage(err.message || 'Görev kaydedilirken bir hata oluştu.');
    }
  };

  const student = studentProfiles.find((s) => s.id === primaryStudentId);
  const studentUser = users.find((u) => u.id === student?.userId);
  const studentClass = classes.find((classItem) => classItem.id === student?.classId);
  const isCreateView = !editTask;
  const isFullScreenView = fullScreen || isCreateView;
  return (
    <div className={isFullScreenView ? "fixed inset-0 z-50 bg-white flex" : "fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={editTask ? "Ödevi Düzenle" : "Yeni Ödev Ver"} tabIndex={-1} className={isFullScreenView ? "modal-readable tarhan-app-shell bg-white w-full h-[100dvh] flex flex-col overflow-hidden" : "modal-readable bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 max-h-[95vh] flex flex-col"}>
        {/* Modal Header */}
        <div className={isCreateView
          ? "p-5 bg-slate-900 border-b border-slate-800 flex items-center justify-between"
          : "p-5 border-b border-slate-100 flex items-center justify-between"}>
          <div>
            <h3 className={`font-bold text-base ${isCreateView ? 'text-white' : 'text-slate-900'}`}>
              {editTask ? 'Ödevi Düzenle' : 'Yeni Ödev Ver'}
            </h3>
            <p className={`text-xs mt-0.5 ${isCreateView ? 'text-slate-300' : 'text-slate-500'}`}>
              Hedef: <span className={`font-semibold ${isCreateView ? 'text-white' : 'text-slate-700'}`}>
                {!editTask && isMakeupAssignment
                  ? `${studentUser?.fullName || 'Öğrenci seçilmedi'} · Telafi`
                  : !editTask && selectedClassId && selectedClassId !== 'INDEPENDENT'
                    ? `${classes.find((classItem) => classItem.id === selectedClassId)?.name || 'Sınıf'} (${classAssignmentStudentIds.length} öğrenci)`
                  : !editTask && selectedClassId === 'INDEPENDENT'
                    ? studentUser?.fullName || 'Özel öğrenci seçilmedi'
                    : studentUser?.fullName || 'Seçilmedi'}
              </span>
              {student && (
                <span className={`font-semibold ${isCreateView ? 'text-white' : 'text-slate-700'}`}>
                  {' '}• Sınıf: {studentClass?.name || 'Sınıfsız / Özel Öğrenci'}
                </span>
              )}
            </p>
          </div>
          <button
            aria-label={isFullScreenView ? undefined : "Ödev penceresini kapat"}
            onClick={onClose}
            className={`p-1.5 rounded-lg ${isCreateView ? 'text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-600'}`}
          >
            {isFullScreenView ? <span className={`font-semibold ${isCreateView ? 'text-white' : 'text-slate-800'}`}>← Geri</span> : <X className="w-5 h-5" />}
          </button>
        </div>

        {/* Modal Form Body */}
        <form
          onSubmit={handleSubmit}
          className={isCreateView
            ? "w-full max-w-[960px] mx-auto p-4 sm:p-6 space-y-4 overflow-y-auto flex-1"
            : "p-5 space-y-4 overflow-y-auto flex-1"}
        >
          {editLockReason && (
            <div role="alert" className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl">
              {editLockReason}
            </div>
          )}
          {(errorMessage || successMessage) && (
            <div ref={resultRef}>
              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl whitespace-pre-line">
                  {errorMessage}
                </div>
              )}
              {successMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl">
                  ✓ {successMessage}
                </div>
              )}
            </div>
          )}

          {editTask ? <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Öğrenci</label>
            <select
              value={selectedStudentId}
              onChange={(event) => onStudentChange?.(event.target.value)}
              disabled={Boolean(editTask) || isSubmitting}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="">Öğrenci seçin...</option>
              {accessibleStudents.map((studentOption) => {
                const user = users.find((item) => item.id === studentOption.userId);
                const classItem = classes.find((item) => item.id === studentOption.classId);
                return (
                  <option key={studentOption.id} value={studentOption.id}>
                    {user?.fullName || studentOption.id} — {classItem?.name || 'Sınıfsız / Özel Öğrenci'}
                  </option>
                );
              })}
            </select>
          </div> : <section className="p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl space-y-3">
            <h4 className="text-sm font-bold text-slate-900">Ödev Hedefi</h4>
            <div>
              <p className="text-[11px] text-slate-500 mb-2">
                Sınıf öğrencilerini seçerek ödevi tüm seçili ve uygun öğrencilere tek atomik işlemle verin. Gerekirse “telafi” seçeneğiyle tek öğrenciye ayrı bir ödev verilebilir.
                “Özel Öğrenciler” seçeneği sınıfa bağlı olmayan tekil öğrenciler içindir.
              </p>
              <select
                aria-label="Sınıf"
                value={selectedClassId}
                onChange={(event) => {
                  setSelectedClassId(event.target.value);
                  if (testHomeworkEnabled) handleResourceChange('');
                  setIsMakeupAssignment(false);
                  setSelectedClassStudentIds(null);
                  setSelectedStudentIds([]);
                  setResourceTopicId('');
                  setSecondResourceTopicId('');
                  setSelectedTopicPageRange(undefined);
                  setSecondTopicPageRange(undefined);
                }}
                disabled={isSubmitting}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">Sınıf seçin...</option>
                {accessibleClasses.map((classItem) => (
                  <option key={classItem.id} value={classItem.id}>{classItem.name}</option>
                ))}
                <option value="INDEPENDENT">Özel Öğrenciler</option>
              </select>
            </div>
            {selectedClassId && selectedClassId !== 'INDEPENDENT' && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <label className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={isMakeupAssignment}
                    onChange={(event) => {
                      setIsMakeupAssignment(event.target.checked);
                      setSelectedClassStudentIds(null);
                      setSelectedStudentIds([]);
                    }}
                    disabled={isSubmitting}
                  />
                  Sınıf dağıtımı yerine tek öğrenciye telafi ödevi ver
                </label>
                {isMakeupAssignment && (
                  <div className="mb-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Telafi ödevi alacak öğrenci</label>
                    <select
                      value={selectedStudentIds[0] || ''}
                      onChange={(event) => setSelectedStudentIds(event.target.value ? [event.target.value] : [])}
                      disabled={isSubmitting}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    >
                      <option value="">Öğrenci seçin...</option>
                      {visibleStudents.map((studentOption) => {
                        const user = users.find((item) => item.id === studentOption.userId);
                        return <option key={studentOption.id} value={studentOption.id}>{user?.fullName || studentOption.id}</option>;
                      })}
                    </select>
                  </div>
                )}
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-800">
                    {isMakeupAssignment
                      ? 'Telafi ödevi yalnızca seçilen öğrenciye verilir.'
                      : `Ödev seçili ve uygun öğrencilere verilecek (${classAssignmentStudentIds.length}/${visibleStudents.length})`}
                  </span>
                </div>
                {!isMakeupAssignment && <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {visibleStudents.map((studentOption) => {
                    const user = users.find((item) => item.id === studentOption.userId);
                    const isLocked = classAssignmentAvailability.lockedStudentIds.has(studentOption.id);
                    return <label
                      key={studentOption.id}
                      className={`flex items-start gap-2 p-2 rounded-lg border text-xs ${
                        isLocked ? 'bg-slate-100 border-slate-200 text-slate-400' : 'bg-white border-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={requestedClassStudentIds.includes(studentOption.id) && !isLocked}
                        onChange={(event) => {
                          const nextStudentIds = new Set(requestedClassStudentIds);
                          if (event.target.checked) nextStudentIds.add(studentOption.id);
                          else nextStudentIds.delete(studentOption.id);
                          setSelectedClassStudentIds([...nextStudentIds]);
                        }}
                        disabled={isSubmitting || isLocked}
                      />
                      <span>
                        {user?.fullName || studentOption.id}
                        {isLocked && <span className="block text-[10px]">Seçilen sayfalar bu öğrenciye daha önce atanmış</span>}
                      </span>
                    </label>;
                  })}
                  {visibleStudents.length === 0 && (
                    <p className="text-xs text-slate-500">Bu kapsamda yetkili öğrenci bulunmuyor.</p>
                  )}
                </div>}
              </div>
            )}
            {selectedClassId === 'INDEPENDENT' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Özel Öğrenci</label>
                <select
                  value={selectedStudentIds[0] || ''}
                  onChange={(event) => {
                    setSelectedStudentIds(event.target.value ? [event.target.value] : []);
                    setResourceTopicId('');
                    setSecondResourceTopicId('');
                    setSelectedTopicPageRange(undefined);
                    setSecondTopicPageRange(undefined);
                  }}
                  disabled={isSubmitting}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="">Özel öğrenci seçin...</option>
                  {visibleStudents.map((studentOption) => {
                    const user = users.find((item) => item.id === studentOption.userId);
                    return <option key={studentOption.id} value={studentOption.id}>{user?.fullName || studentOption.id}</option>;
                  })}
                </select>
              </div>
            )}
          </section>}

          {backgroundTaskSaves.length > 0 && (
            <div className="space-y-2" aria-live="polite">
              {backgroundTaskSaves.map((save) => (
                <div
                  key={save.id}
                  className={`p-3 border text-xs rounded-xl ${
                    save.status === 'failed'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : save.status === 'completed'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-blue-50 border-blue-200 text-blue-800'
                  }`}
                >
                  <p className="font-semibold">
                    {save.status === 'queued'
                      ? 'Ödev kaydı sırada'
                      : save.status === 'running'
                        ? `Ödev arka planda kaydediliyor (${save.completed}/${save.total})`
                        : save.status === 'failed'
                          ? 'Ödev kaydında hata var'
                          : 'Ödev kaydı tamamlandı'}
                    {save.summary ? ` — ${save.summary}` : ''}
                  </p>
                  {save.failures.length > 0 && (
                    <ul className="list-disc pl-4 mt-1 space-y-0.5">
                      {save.failures.map((failure) => (
                        <li key={failure.id}>{failure.name}: {failure.error}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Day & Date Selection: Start Date & Due Date */}
          <section className={isCreateView ? "p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl space-y-3" : "space-y-3"}>
            {isCreateView && <h4 className="text-sm font-bold text-slate-900">Tarih Aralığı</h4>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TurkishDatePicker
                label="Başlangıç Tarihi"
                value={taskDate}
                onChange={(value) => {
                  setTaskDate(value);
                  if (value && (!dueDate || dueDate < value)) setDueDate(value);
                }}
              />
              <TurkishDatePicker
                label="Bitiş Tarihi (Son Gün)"
                value={dueDate}
                min={taskDate}
                onChange={(value) => setDueDate(value)}
              />
            </div>
          </section>

          <section className={isCreateView ? "p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl space-y-4" : "space-y-4"}>
            {isCreateView && <h4 className="text-sm font-bold text-slate-900">Ödev İçeriği</h4>}
            {/* Subject & Resource */}
            <div className={isPrivateAssignment ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : "grid grid-cols-1 gap-3"}>
              {isPrivateAssignment && <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ders</label>
                <select
                  value={subjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    const newRes = resourcesAvailableForTargets.find((r) => r.subjectId === e.target.value);
                    handleResourceChange(newRes?.id || '');
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  {allowedSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>}

              <div>
                <label htmlFor="homework-resource" className="block text-xs font-semibold text-slate-700 mb-1">Kaynak Kitap</label>
                <select
                  id="homework-resource"
                  value={testHomeworkEnabled && !editTask && !selectedClassId ? '' : resourceId}
                  onChange={(e) => handleResourceChange(e.target.value)}
                  disabled={isSubmitting || (testHomeworkEnabled && !editTask && !selectedClassId)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-60"
                >
                  <option value="">(Serbest Görev / Kaynaksız)</option>
                  {filteredResources.map((r) => {
                    const isAssigned = studentResources.some(
                      (sr) => sr.studentId === primaryStudentId && sr.resourceId === r.id && sr.status === 'ACTIVE'
                    );
                    return (
                      <option key={r.id} value={r.id}>
                        {isAssigned ? '✓ ' : ''}{getResourceDisplayName(r)} {r.isArchived ? '⚠️ (Arşivlenmiş Kaynak)' : ''}
                      </option>
                    );
                  })}
                </select>
                {currentUser.role === 'TEACHER' && filteredResources.length === 0 && (
                  <p className="text-[11px] text-amber-700 font-medium mt-1">
                    Bu branşta size yetkilendirilmiş kaynak bulunmuyor.
                  </p>
                )}
                {resources.find((r) => r.id === resourceId)?.isArchived && (
                  <p className="text-[11px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                    ⚠️ Bu kaynak arşivlenmiştir. Arşivli kaynaklarla görev oluşturulamaz!
                  </p>
                )}
              </div>
            </div>

            {!editTask && catalogResourceId && catalog?.rows?.length === 0 && (
              <p className="text-sm text-slate-600">Bu kitapta yayımlanmış test bulunmuyor. Aşağıdan sayfa aralığıyla ödev verebilirsiniz.</p>
            )}
            {isTestAssignment && <>
              {React.createElement(TestHomeworkPicker, {
                key: catalogResourceId,
                catalog,
                selected: chosenTests,
                disabled: isSubmitting,
                onSelectionChange: (tests: ResourceTest[]) => setTestSelection({resourceId, tests}),
              })}
              {currentUser.role === 'INSTITUTE_ADMIN' && !editTask && <label className="block text-sm">Kontrol edecek öğretmen
                <select value={testTeacherId} onChange={(event) => setTestTeacherId(event.target.value)} required className="ml-2 rounded border p-1">
                  <option value="">Öğretmen seçin</option>
                  {teacherProfiles.filter((teacher) => teacher.branchSubjectId === (resources.find((item) => item.id === resourceId)?.subjectId ?? subjectId))
                    .map((teacher) => <option key={teacher.id} value={teacher.id}>
                      {users.find((user) => user.id === teacher.userId)?.fullName || teacher.id}
                    </option>)}
                </select>
              </label>}
              {editTask && chosenTests.length === 0 && <p className="text-sm">Test seçimini boş bırakırsanız mevcut testler korunur.</p>}
            </>}
            {!editTask && catalogResourceId && (hasCatalogTests || catalog?.error) && (
              <button type="button" disabled={isSubmitting}
                className="text-sm font-medium text-blue-700 underline underline-offset-2"
                onClick={() => setUsePageAssignment(!usePageAssignment)}>
                {usePageAssignment ? 'Konu testlerine dön' : 'Sayfa aralığıyla ödev ver'}
              </button>
            )}
            {canPreviewCatalogue && (showCatalogue ? (
              <LimitCataloguePreview onClose={() => setCatalogueOpen(false)} />
            ) : (
              <button type="button" onClick={() => setCatalogueOpen(true)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">
                Limit test kataloğunu incele
              </button>
            ))}
            {resourceId && !isTestAssignment && !showCatalogue && (
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900">Ödev Konusu</h4>
                <label htmlFor="homework-topic" className="block text-xs font-semibold text-slate-700">Konu</label>
                <select
                  id="homework-topic"
                  value={resourceTopicId}
                  onChange={(event) => handleTopicChange(event.target.value)}
                  disabled={isSubmitting || filteredTopics.length === 0 || !pageLocksReady}
                  required={!legacyTopiclessEdit}
                  className={`w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-60 ${selectedTopicHasHistory ? 'text-slate-400' : ''}`}
                >
                  <option value="">Konu seçin...</option>
                  {filteredTopics.map((topic) => {
                    const segments = getTopicPageSegments(topic);
                    const classAvailability = pageLockClassId
                      ? getClassAvailability([{startPage: topic.startPage, endPage: topic.endPage}], classRosterStudentIds)
                      : undefined;
                    const hasPreviousAssignment = segments.every((segment) => segment.isLocked);
                    const hasPartialAssignment = classAvailability
                      ? classAvailability.hasPreviousAssignments
                      : segments.some((segment) => segment.isLocked);
                    const overlapsSecondTopic = overlapsOtherSelectedTopic(topic, secondSelectedTopic);
                    const isTopicLocked = hasPreviousAssignment || overlapsSecondTopic;
                    return (
                      <option
                        key={topic.id}
                        value={topic.id}
                        disabled={isTopicLocked}
                        style={isTopicLocked
                          ? {color: '#94a3b8', backgroundColor: '#f1f5f9'}
                          : undefined}
                      >
                        {topic.title}{hasPartialAssignment ? ' · Kısmi ödev verilmiştir' : hasPreviousAssignment ? ' · daha önce atanmış' : ''}
                      </option>
                    );
                  })}
                </select>
                {!editTask && selectedTopic && (
                  <div>
                    <label htmlFor="homework-page-range" className="block text-xs font-semibold text-slate-700 mt-2 mb-1">
                      Sayfa aralığı
                    </label>
                    <select
                      id="homework-page-range"
                      value={selectedTopicPageRange
                        ? `${selectedTopicPageRange.startPage}-${selectedTopicPageRange.endPage}`
                        : ''}
                      onChange={(event) => {
                        const [start, end] = event.target.value.split('-').map(Number);
                        if (Number.isInteger(start) && Number.isInteger(end)) {
                          setSelectedTopicPageRange({startPage: start, endPage: end});
                          setStartPage(start);
                          setEndPage(end);
                        }
                      }}
                      disabled={isSubmitting || !pageLocksReady}
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-60"
                    >
                      {getTopicPageSegments(selectedTopic).map((segment) => {
                        const value = `${segment.startPage}-${segment.endPage}`;
                        return (
                          <option
                            key={value}
                            value={value}
                            disabled={segment.isLocked}
                            style={segment.isLocked
                              ? {color: '#94a3b8', backgroundColor: '#f1f5f9'}
                              : undefined}
                          >
                            Sayfa {segment.startPage}–{segment.endPage}{segment.isLocked
                              ? ' · daha önce atanmış'
                              : pageLockClassId && getClassAvailability(
                                [{startPage: segment.startPage, endPage: segment.endPage}],
                                classRosterStudentIds,
                              ).hasPreviousAssignments
                                ? ' · Kısmi ödev verilmiştir'
                                : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
                {resourceId && hasPageLockTarget && taskPageLocksStatus === 'loading' && (
                  <p role="status" className="text-xs text-slate-500">
                    Seçilen hedeflerin ödev geçmişi kontrol ediliyor; konu seçimi bu sırada kapalı.
                  </p>
                )}
                {pageLockClassId
                  && taskPageLocksStatus === 'loaded'
                  && taskPageLocksResultScopeKey === pageLockScopeKey
                  && classPageLockStudentCount > 0 && (
                    <p role="status" className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                      Bu kaynakta {classPageLockStudentCount}/{classRosterStudentIds.length} öğrencinin önceki sayfa atamaları var.
                      Aynı sayfaları daha önce alan öğrenciler yeni dağıtımdan çıkarılır; kalan seçili öğrenciler atomik olarak alır.
                    </p>
                  )}
                {currentPageLocksFailed && (
                  <div role="alert" className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                    <p>Ödev geçmişi doğrulanamadı. Yanlışlıkla tekrar atama yapılmaması için konu seçimi ve kayıt kapatıldı.</p>
                    <button type="button" className="mt-2 font-semibold underline" onClick={() => setPageLocksRetryCount((count) => count + 1)}>
                      Geçmişi yeniden kontrol et
                    </button>
                  </div>
                )}
                {selectedTopic ? (
                  <div className={`p-3 border rounded-xl ${
                    selectedTopicHasHistory
                      ? 'bg-slate-100 border-slate-300 text-slate-600'
                      : 'bg-blue-50 border-blue-100 text-blue-900'
                  }`}>
                    <p className="text-sm font-semibold">Sayfa {taskStartPage}–{taskEndPage} · {taskEndPage - taskStartPage + 1} sayfa</p>
                    {selectedTopicHasHistory ? (
                      <p role="alert" className="text-xs mt-1">
                        {selectedClassId && selectedClassId !== 'INDEPENDENT'
                          ? 'Bu konu seçilen sayfalarla sınıftaki tüm öğrencilere daha önce atanmış; yeni ödev oluşturulamaz.'
                          : 'Bu öğrenciye bu sayfalar daha önce atanmış; yeniden seçilemez.'}
                      </p>
                    ) : (
                      <p className="text-xs mt-1">
                        {pageLockClassId && selectedTopicLockedStudents.size > 0
                          ? `Bu sayfalar ${selectedTopicLockedStudents.size}/${classRosterStudentIds.length} öğrenciye daha önce atanmış; bu öğrenciler yeni dağıtımdan çıkarılır.`
                          : 'Seçilen konunun tüm sayfaları ödeve otomatik eklenir.'}
                      </p>
                    )}
                  </div>
                ) : legacyTopiclessEdit ? (
                  <p className="text-xs text-slate-500">Mevcut ödev: Sayfa {taskStartPage}–{taskEndPage}. Konu seçerseniz kapsam otomatik güncellenir.</p>
                ) : (
                  <p className="text-xs text-slate-500">{filteredTopics.length === 0 ? 'Bu kitapta tanımlı konu bulunmuyor. Konu eklenmesi için kurum yöneticisine başvurun.' : 'Konuyu seçin; sayfalar otomatik belirlensin.'}</p>
                )}
                {canEditSecondTopic && (
                  <div className="pt-2 border-t border-slate-200">
                    <label htmlFor="homework-second-topic" className="block text-xs font-semibold text-slate-700 mb-1">
                      İkinci ödev konusu (isteğe bağlı)
                    </label>
                    <select
                      id="homework-second-topic"
                      value={secondResourceTopicId}
                      onChange={(event) => {
                        const topicId = event.target.value;
                        setSecondResourceTopicId(topicId);
                        setSecondTopicPageRange(undefined);
                        const topic = filteredTopics.find((item) => item.id === topicId);
                        const firstAvailableRange = topic
                          ? getTopicPageSegments(topic).find((segment) => !segment.isLocked)
                          : undefined;
                        if (firstAvailableRange) {
                          setSecondTopicPageRange({
                            startPage: firstAvailableRange.startPage,
                            endPage: firstAvailableRange.endPage,
                          });
                        }
                      }}
                      disabled={isSubmitting || !resourceTopicId || !pageLocksReady}
                      className={`w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-60 ${secondTopicHasHistory ? 'text-slate-400' : ''}`}
                    >
                      <option value="">İkinci konu seçin...</option>
                      {filteredTopics
                        .filter((topic) => topic.id !== resourceTopicId)
                        .map((topic) => {
                          const segments = getTopicPageSegments(topic);
                          const classAvailability = pageLockClassId
                            ? getClassAvailability([{startPage: topic.startPage, endPage: topic.endPage}], classRosterStudentIds)
                            : undefined;
                          const hasPreviousAssignment = segments.every((segment) => segment.isLocked);
                          const hasPartialAssignment = classAvailability
                            ? classAvailability.hasPreviousAssignments
                            : segments.some((segment) => segment.isLocked);
                          const overlapsFirstTopic = overlapsOtherSelectedTopic(topic, selectedTopic);
                          const isTopicLocked = hasPreviousAssignment || overlapsFirstTopic;
                          return (
                            <option
                              key={topic.id}
                              value={topic.id}
                              disabled={isTopicLocked}
                              style={isTopicLocked
                                ? {color: '#94a3b8', backgroundColor: '#f1f5f9'}
                                : undefined}
                            >
                              {topic.title}{hasPartialAssignment ? ' · Kısmi ödev verilmiştir' : hasPreviousAssignment ? ' · daha önce atanmış' : ''}
                            </option>
                          );
                        })}
                    </select>
                    {secondSelectedTopic && (
                      <label className="block text-xs text-slate-700 mt-2">
                        İkinci ödev sayfa aralığı
                        <select
                          aria-label="İkinci ödev sayfa aralığı"
                          value={secondTopicPageRange
                            ? `${secondTopicPageRange.startPage}-${secondTopicPageRange.endPage}`
                            : ''}
                          onChange={(event) => {
                            const [start, end] = event.target.value.split('-').map(Number);
                            if (Number.isInteger(start) && Number.isInteger(end)) {
                              setSecondTopicPageRange({startPage: start, endPage: end});
                            }
                          }}
                          disabled={isSubmitting || !pageLocksReady}
                          className="w-full mt-1 px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-60"
                        >
                          {getTopicPageSegments(secondSelectedTopic).map((segment) => {
                            const value = `${segment.startPage}-${segment.endPage}`;
                            return (
                              <option
                                key={value}
                                value={value}
                                disabled={segment.isLocked}
                                style={segment.isLocked
                                  ? {color: '#94a3b8', backgroundColor: '#f1f5f9'}
                                  : undefined}
                              >
                                Sayfa {segment.startPage}–{segment.endPage}{segment.isLocked ? ' · daha önce atanmış' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                    )}
                    <p className="text-[11px] text-slate-500 mt-1">
                      Seçerseniz iki konu, ayrı ödevler olarak kaydedilir.
                    </p>
                  </div>
                )}
                {(() => {
                  const assigned = getStudentResource(primaryStudentId, resourceId);
                  return assigned && selectedTopic && (taskStartPage < assigned.assignedStartPage || taskEndPage > assigned.assignedEndPage)
                    ? <p className="text-xs text-amber-800">Bu konu öğrencinin atanmış kitap kapsamının dışında. Kapsamı güncellemek için kurum yöneticisine başvurun.</p>
                    : null;
                })()}
              </div>
            )}

            {/* Description */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Öğretmen Açıklaması / Yönerge</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Örn: 3. ve 4. sorular yeni nesil sorulardır, video çözümünü izle."
                className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </section>

          {/* Submit */}
          <div className={isCreateView
            ? "pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5"
            : "pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5"}>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className={isCreateView
                ? "w-full sm:w-auto px-4 py-2.5 text-sm font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl"
                : "px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"}
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={showCatalogue || Boolean(editLockReason) || isSubmitting || (isTestAssignment && !editTask && !chosenTests.length)
                || (Boolean(resourceId && hasPageLockTarget) && !pageLocksReady)}
              className={isCreateView
                ? "tarhan-teacher-create-button w-full sm:w-auto text-sm font-bold"
                : "px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs"}
            >
              {isSubmitting ? 'Kaydediliyor…' : (editTask ? 'Değişiklikleri Kaydet' : 'Ödevi Ver')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
