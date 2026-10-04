import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { X } from 'lucide-react';
import { DailyTask } from '../../types';
import { TurkishDatePicker } from '../common/TurkishDatePicker';
import { getLocalToday } from '../../utils/dateUtils';
import { acquireSubmitLock } from '../../utils/submitLock';
import { organizationIdsMatch } from '../../utils/organizationUtils';
import { canTeacherAssignResourceToStudent, createTeacherLibraryAccess } from '../../utils/teacherLibraryVisibility';

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedStudentId: string;
  onStudentChange?: (studentId: string) => void;
  /** Retained for callers that open the modal from the weekly planner. */
  defaultDayOfWeek?: 'Pazartesi' | 'Salı' | 'Çarşamba' | 'Perşembe' | 'Cuma' | 'Cumartesi' | 'Pazar';
  defaultDate?: string;
  editTask?: DailyTask | null;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  onClose,
  selectedStudentId,
  onStudentChange,
  editTask = null,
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
    updateDailyTask,
    studentResources,
    getTeacherStudents,
    classes,
    classResourceAssignments,
    teacherStudentRelations,
  } = useApp();

  const currentTeacherProfile = teacherProfiles.find((tp) => tp.userId === currentUser.id);

  // Compute allowed subjects for this teacher
  const teacherSubjectIds = teacherClassRelations
    .filter((tcr) => tcr.teacherId === currentTeacherProfile?.id)
    .map((tcr) => tcr.subjectId);

  const allowedSubjects = currentUser.role === 'TEACHER' && currentTeacherProfile
    ? subjects.filter((s) =>
      teacherSubjectIds.includes(s.id) ||
      (currentTeacherProfile.branch && s.name.toLowerCase().includes(currentTeacherProfile.branch.toLowerCase()))
    )
    : subjects;

  const defaultSubjectId = allowedSubjects[0]?.id || 'sub-mat';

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
  const [targetDurationMinutes, setTargetDurationMinutes] = useState<number>(45);
  const [startPage, setStartPage] = useState<number>(60);
  const [endPage, setEndPage] = useState<number>(64);
  const [description, setDescription] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    selectedStudentId ? [selectedStudentId] : []
  );
  const [submitProgress, setSubmitProgress] = useState({ completed: 0, total: 0 });
  const [failedStudents, setFailedStudents] = useState<{ id: string; name: string; error: string }[]>([]);
  const [successMessage, setSuccessMessage] = useState('');
  const isSubmittingRef = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);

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

  // Auto-close the modal shortly after a full success so the user has time
  // to read the confirmation message.
  useEffect(() => {
    if (!successMessage) return;
    const timeoutId = window.setTimeout(() => {
      onClose();
    }, 1400);
    return () => window.clearTimeout(timeoutId);
  }, [successMessage, onClose]);

  // Auto-fill when editing or opening
  useEffect(() => {
    if (editTask) {
      setTaskDate(editTask.startDate || editTask.taskDate);
      setDueDate(editTask.dueDate || editTask.taskDate);
      setSubjectId(editTask.subjectId);
      setResourceId(editTask.resourceId || '');
      setResourceTopicId(editTask.resourceTopicId || '');
      setTargetDurationMinutes(editTask.targetDurationMinutes || 0);
      setStartPage(editTask.startPage || 1);
      setEndPage(editTask.endPage || 1);
      setDescription(editTask.description || '');
    } else {
      setResourceTopicId('');
      setDescription('');
      setErrorMessage('');
      setSuccessMessage('');
      setTargetDurationMinutes(45);
      const today = getLocalToday();
      setTaskDate(today);
      setDueDate(today);
      setSelectedStudentIds(selectedStudentId ? [selectedStudentId] : []);
      const initialStudent = studentProfiles.find((student) => student.id === selectedStudentId);
      setSelectedClassId(initialStudent?.classId || (selectedStudentId && !initialStudent?.classId ? 'INDEPENDENT' : ''));
      setFailedStudents([]);
      setSubmitProgress({ completed: 0, total: 0 });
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
  }, [editTask, isOpen]);

  if (!isOpen) return null;

  const filteredTopics = resourceTopics.filter((t) => t.resourceId === resourceId);
  const selectedTopic = filteredTopics.find((topic) => topic.id === resourceTopicId);
  const taskStartPage = selectedTopic?.startPage ?? startPage;
  const taskEndPage = selectedTopic?.endPage ?? endPage;
  const legacyTopiclessEdit = Boolean(editTask && !editTask.resourceTopicId && resourceId === editTask.resourceId);
  const accessibleStudents = currentUser.role === 'TEACHER'
    ? getTeacherStudents(currentUser.id)
    : studentProfiles;
  const teacherClassIds = new Set(
    teacherClassRelations
      .filter((relation) =>
        relation.teacherId === currentTeacherProfile?.id
        && relation.isActive !== false
        && organizationIdsMatch(relation.organizationId, currentUser.organizationId)
      )
      .map((relation) => relation.classId)
  );
  const accessibleClasses = classes.filter((classItem) =>
    (currentUser.role !== 'TEACHER' || teacherClassIds.has(classItem.id))
    && organizationIdsMatch(classItem.organizationId, currentUser.organizationId)
  );
  const visibleStudents = accessibleStudents.filter((studentOption) => {
    if (selectedClassId === 'INDEPENDENT') return !studentOption.classId;
    if (!selectedClassId) return false;
    return studentOption.classId === selectedClassId;
  });
  const primaryStudentId = editTask ? selectedStudentId : (selectedStudentIds[0] || '');
  const taskStudentIds = editTask ? [selectedStudentId] : selectedStudentIds;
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
  const filteredResources = allowedTeacherResources.filter((resource) =>
    resource.subjectId === subjectId
    && (
      currentUser.role !== 'TEACHER'
      || !teacherLibraryAccess
      || taskStudentIds.length === 0
      || resourceIdsAvailableForTargets?.has(resource.id)
    )
  );
  const selectedStudent = studentProfiles.find((studentOption) => studentOption.id === primaryStudentId);

  const handleResourceChange = (newResId: string) => {
    setResourceId(newResId);
    setResourceTopicId('');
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

  const handleTopicChange = (tId: string) => {
    setResourceTopicId(tId);
    const selectedTopic = filteredTopics.find((t) => t.id === tId);
    if (selectedTopic) {
      setStartPage(selectedTopic.startPage);
      setEndPage(selectedTopic.endPage);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (resourceId && !selectedTopic && !legacyTopiclessEdit) {
      setErrorMessage('Lütfen ödev verilecek konuyu seçin. Sayfalar konuya göre otomatik belirlenir.');
      return;
    }
    if (resourceId && (!Number.isInteger(taskStartPage) || !Number.isInteger(taskEndPage) || taskStartPage < 1 || taskStartPage > taskEndPage)) {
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

    if (!Number.isFinite(targetDurationMinutes) || targetDurationMinutes <= 0) {
      setErrorMessage('Lütfen çalışma süresini dakika olarak belirleyin.');
      return;
    }

    if (taskStudentIds.length === 0 || taskStudentIds.some((studentId) => !accessibleStudents.some((student) => student.id === studentId))) {
      setErrorMessage('Lütfen görev vermek istediğiniz öğrenciyi seçin.');
      return;
    }

    if (
      resourceId
      && currentUser.role === 'TEACHER'
      && teacherLibraryAccess
      && taskStudentIds.some((studentId) =>
        !canTeacherAssignResourceToStudent(teacherLibraryAccess, resourceId, studentId)
      )
    ) {
      setErrorMessage('Bu kaynak, seçilen öğrencilerden en az biri için size atanmış erişim kapsamında değildir.');
      return;
    }

    if (!acquireSubmitLock(isSubmittingRef)) return;
    setIsSubmitting(true);
    setFailedStudents([]);
    setSubmitProgress({ completed: 0, total: taskStudentIds.length });

    try {
      if (editTask) {
        updateDailyTask(editTask.id, {
          subjectId,
          resourceId: resourceId || undefined,
          resourceTopicId: resourceTopicId || undefined,
          taskDate,
          startDate: taskDate,
          dueDate: dueDate || taskDate,
          taskType: resourceId ? (selectedTopic ? 'TOPIC_TARGET' : editTask.taskType) : 'FREE_TASK',
          targetQuestionCount: 0,
          targetDurationMinutes: Number(targetDurationMinutes),
          startPage: resourceId ? taskStartPage : undefined,
          endPage: resourceId ? taskEndPage : undefined,
          description: description.trim() || undefined,
        });
        onClose();
      } else {
        const successes: string[] = [];
        const failures: { id: string; name: string; error: string }[] = [];
        const eligibleStudentIds: string[] = [];
        for (const studentId of taskStudentIds) {
          const existingTask = resourceId
            ? dailyTasks.find((existing) => {
              if (
                existing.isDeleted === true ||
                existing.studentId !== studentId ||
                existing.resourceId !== resourceId ||
                existing.startPage === undefined ||
                existing.endPage === undefined
              ) {
                return false;
              }
              const existingStart = Math.min(existing.startPage, existing.endPage);
              const existingEnd = Math.max(existing.startPage, existing.endPage);
              const newStart = Math.min(taskStartPage, taskEndPage);
              const newEnd = Math.max(taskStartPage, taskEndPage);
              return newStart <= existingEnd && newEnd >= existingStart;
            })
            : undefined;
          if (existingTask) {
            const studentOption = studentProfiles.find((student) => student.id === studentId);
            const user = users.find((item) => item.id === studentOption?.userId);
            const existingStart = Math.min(existingTask.startPage!, existingTask.endPage!);
            const existingEnd = Math.max(existingTask.startPage!, existingTask.endPage!);
            failures.push({
              id: studentId,
              name: user?.fullName || studentId,
              error: `Daha önce Sayfa ${existingStart}-${existingEnd} verildi.`,
            });
            setSubmitProgress((previous) => ({ ...previous, completed: previous.completed + 1 }));
          } else {
            eligibleStudentIds.push(studentId);
          }
        }
        for (const studentId of eligibleStudentIds) {
          try {
            await addDailyTask({
              studentId,
              teacherId: currentTeacherProfile?.id || 'tp-ahmet',
              subjectId,
              resourceId: resourceId || undefined,
              resourceTopicId: resourceTopicId || undefined,
              taskDate,
              startDate: taskDate,
              dueDate: dueDate || taskDate,
              taskType: resourceId ? 'TOPIC_TARGET' : 'FREE_TASK',
              targetQuestionCount: 0,
              targetDurationMinutes: Number(targetDurationMinutes),
              startPage: resourceId ? taskStartPage : undefined,
              endPage: resourceId ? taskEndPage : undefined,
              description: description.trim() || undefined,
            });
            successes.push(studentId);
          } catch (error) {
            const studentOption = studentProfiles.find((student) => student.id === studentId);
            const user = users.find((item) => item.id === studentOption?.userId);
            failures.push({
              id: studentId,
              name: user?.fullName || studentId,
              error: error instanceof Error ? error.message : 'Bilinmeyen hata',
            });
          } finally {
            setSubmitProgress((previous) => ({ ...previous, completed: previous.completed + 1 }));
          }
        }

        if (failures.length > 0) {
          setSelectedStudentIds(failures.map((failure) => failure.id));
          setFailedStudents(failures);
          setErrorMessage(
            `${successes.length} öğrenci için görev oluşturuldu. ${failures.length} öğrenci için görev oluşturulamadı:\n\n` +
            failures.map((failure) => `${failure.name} — ${failure.error}`).join('\n')
          );
          isSubmittingRef.current = false;
          setIsSubmitting(false);
          return;
        }

        setSuccessMessage(
          successes.length === 1
            ? '1 öğrenci için görev başarıyla oluşturuldu.'
            : `${successes.length} öğrenci için görev başarıyla oluşturuldu.`
        );
        isSubmittingRef.current = false;
        setIsSubmitting(false);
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
  const toggleAllVisibleStudents = () => {
    const visibleIds = visibleStudents.map((studentOption) => studentOption.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedStudentIds.includes(id));
    setSelectedStudentIds((previous) =>
      allSelected
        ? previous.filter((id) => !visibleIds.includes(id))
        : Array.from(new Set([...previous, ...visibleIds]))
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 max-h-[95vh] flex flex-col">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              {editTask ? 'Ödevi Düzenle' : 'Yeni Ödev Ver'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Öğrenci: <span className="font-semibold text-slate-700">{!editTask && selectedStudentIds.length > 1 ? `${selectedStudentIds.length} öğrenci seçildi` : studentUser?.fullName || 'Seçilmedi'}</span>
              {student && (
                <span className="font-semibold text-slate-700">
                  {' '}• Sınıf: {studentClass?.name || 'Sınıfsız / Özel Öğrenci'}
                </span>
              )}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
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
          </div> : <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sınıf</label>
              <select
                value={selectedClassId}
                onChange={(event) => {
                  setSelectedClassId(event.target.value);
                  setSelectedStudentIds([]);
                  setFailedStudents([]);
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
            {selectedClassId && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-800">
                    {selectedStudentIds.length} öğrenci seçildi
                  </span>
                  <button
                    type="button"
                    onClick={toggleAllVisibleStudents}
                    disabled={isSubmitting || visibleStudents.length === 0}
                    className="text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50"
                  >
                    {visibleStudents.length > 0 && visibleStudents.every((studentOption) => selectedStudentIds.includes(studentOption.id))
                      ? 'Tümünü Kaldır'
                      : 'Tüm sınıfı seç'}
                  </button>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {visibleStudents.map((studentOption) => {
                    const user = users.find((item) => item.id === studentOption.userId);
                    const checked = selectedStudentIds.includes(studentOption.id);
                    return (
                      <label key={studentOption.id} className="flex items-center gap-2 p-2 bg-white rounded-lg border border-slate-200 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isSubmitting}
                          onChange={() => setSelectedStudentIds((previous) =>
                            checked
                              ? previous.filter((id) => id !== studentOption.id)
                              : [...previous, studentOption.id]
                          )}
                          className="w-4 h-4 text-blue-600 rounded border-slate-300"
                        />
                        <span>{user?.fullName || studentOption.id}</span>
                      </label>
                    );
                  })}
                  {visibleStudents.length === 0 && (
                    <p className="text-xs text-slate-500">Bu kapsamda yetkili öğrenci bulunmuyor.</p>
                  )}
                </div>
              </div>
            )}
          </div>}

          {isSubmitting && submitProgress.total > 0 && (
            <div className="text-xs font-semibold text-blue-700">
              Görevler kaydediliyor... ({submitProgress.completed}/{submitProgress.total})
            </div>
          )}
          {failedStudents.length > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl">
              <p className="font-semibold mb-1">Başarısız öğrenciler:</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {failedStudents.map((failure) => <li key={failure.id}>{failure.name}: {failure.error}</li>)}
              </ul>
            </div>
          )}

          {/* Day & Date Selection: Start Date & Due Date */}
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

          {/* Subject & Resource */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ders</label>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  const newRes = allowedTeacherResources.find((r) => r.subjectId === e.target.value);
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
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kaynak Kitap</label>
              <select
                value={resourceId}
                onChange={(e) => handleResourceChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value="">(Serbest Görev / Kaynaksız)</option>
                {filteredResources.map((r) => {
                  const isAssigned = studentResources.some(
                    (sr) => sr.studentId === primaryStudentId && sr.resourceId === r.id && sr.status === 'ACTIVE'
                  );
                  return (
                    <option key={r.id} value={r.id}>
                      {isAssigned ? '✓ ' : ''}{r.title} {r.isArchived ? '⚠️ (Arşivlenmiş Kaynak)' : ''}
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

          {/* The selected topic determines the saved page range. */}
          {resourceId && (
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">Ödev Konusu</h4>
              <label htmlFor="homework-topic" className="block text-xs font-semibold text-slate-700">Konu</label>
              <select
                id="homework-topic"
                value={resourceTopicId}
                onChange={(event) => handleTopicChange(event.target.value)}
                disabled={isSubmitting || filteredTopics.length === 0}
                required={!legacyTopiclessEdit}
                className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-60"
              >
                <option value="">Konu seçin...</option>
                {filteredTopics.map((topic) => (
                  <option key={topic.id} value={topic.id}>{topic.title}</option>
                ))}
              </select>
              {selectedTopic ? (
                <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl text-blue-900">
                  <p className="text-sm font-semibold">Sayfa {taskStartPage}–{taskEndPage} · {taskEndPage - taskStartPage + 1} sayfa</p>
                  <p className="text-xs mt-1">Seçilen konunun tüm sayfaları ödeve otomatik eklenir.</p>
                </div>
              ) : legacyTopiclessEdit ? (
                <p className="text-xs text-slate-500">Mevcut ödev: Sayfa {taskStartPage}–{taskEndPage}. Konu seçerseniz kapsam otomatik güncellenir.</p>
              ) : (
                <p className="text-xs text-slate-500">{filteredTopics.length === 0 ? 'Bu kitapta tanımlı konu bulunmuyor. Konu eklenmesi için kurum yöneticisine başvurun.' : 'Konuyu seçin; sayfalar otomatik belirlensin.'}</p>
              )}
              {(() => {
                const assigned = getStudentResource(primaryStudentId, resourceId);
                return assigned && selectedTopic && (taskStartPage < assigned.assignedStartPage || taskEndPage > assigned.assignedEndPage)
                  ? <p className="text-xs text-amber-800">Bu konu öğrencinin atanmış kitap kapsamının dışında. Kapsamı güncellemek için kurum yöneticisine başvurun.</p>
                  : null;
              })()}
            </div>
          )}

          <div>
            <label htmlFor="homework-duration" className="block text-xs font-semibold text-slate-700 mb-1">Çalışma Süresi</label>
            <div className="relative">
              <input
                id="homework-duration"
                type="number"
                min={1}
                step={1}
                required
                disabled={isSubmitting}
                value={targetDurationMinutes}
                onChange={(event) => setTargetDurationMinutes(Number(event.target.value))}
                className="w-full px-3.5 py-2.5 pr-20 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
              <span className="text-xs text-slate-400 absolute right-3 top-1/2 -translate-y-1/2">Dakika</span>
            </div>
          </div>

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

          {/* Submit */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs"
            >
              {isSubmitting ? 'Kaydediliyor...' : (editTask ? 'Değişiklikleri Kaydet' : 'Ödevi Ver')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
