import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  BookOpen,
  Plus,
  Search,
  Users,
  Layers,
  Check,
  X,
  ChevronRight,
  Sparkles,
  BookMarked,
  Edit2,
  Trash2,
  Calendar,
  Target,
  AlertCircle,
  Clock,
  CheckCircle2,
  FileText,
  UserCheck,
  ChevronDown,
  Info,
  GraduationCap
} from 'lucide-react';
import {Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import { ClassResourceAssignment, Resource, ResourceDeletionPreview, ResourceTopic, StudentResource } from '../../types';
import { isResourceVisibleForOrganization, organizationIdsMatch } from '../../utils/organizationUtils';
import { getTeacherLibraryResources } from '../../utils/teacherLibraryVisibility';
import {resolveResourcePageRange} from '../../utils/resourcePageRange';
import {formatPageRanges, getResourceHomeworkChartData, getResourceHomeworkCoverage} from '../../utils/resourceHomeworkCoverage';

interface ResourcesViewProps {
  initialSelectedStudentId?: string;
}

export function selectResourceSubjectId(subjects: {id: string; name: string}[], selectedSubjectId?: string): string {
  if (selectedSubjectId && subjects.some((subject) => subject.id === selectedSubjectId)) {
    return selectedSubjectId;
  }
  return subjects.find((subject) => subject.name === 'Matematik')?.id ?? subjects[0]?.id ?? '';
}

export const ResourcesView: React.FC<ResourcesViewProps> = ({ initialSelectedStudentId }) => {
  const {
    resources,
    resourceTopics,
    subjects,
    classes,
    studentResources,
    studentProfiles,
    users,
    teacherProfiles,
    teacherClassRelations,
    classResourceAssignments,
    classResourceAssignmentsStatus,
    dailyTasks,
    addResource,
    updateResource,
    getResourceDeletionPreview,
    deleteResource,
    canTeacherAccessResource,
    addResourceTopic,
    updateResourceTopic,
    deleteResourceTopic,
    assignResourceToMultipleStudents,
    assignResourceToClass,
    removeClassResourceAssignment,
    teacherStudentRelations,
    updateStudentResource,
    removeStudentResource,
    getResourceProgress,
    getTeacherVisibleTasks,
    currentUser
  } = useApp();

  const isInstituteAdmin = currentUser.role === 'INSTITUTE_ADMIN';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('ALL');
  const [selectedResource, setSelectedResource] = useState<string | null>(() => {
    try { return sessionStorage.getItem('lgs-resource:' + currentUser.id); } catch { return null; }
  });

  // Active Tab in Right Column (Topics vs Teachers vs Assigned Students)
  const [detailTab, setDetailTab] = useState<'topics' | 'assignments'>(() => {
    try { return sessionStorage.getItem('lgs-resource-tab:' + currentUser.id) === 'assignments' ? 'assignments' : 'topics'; } catch { return 'topics'; }
  });

  useEffect(() => {
    try {
      if (selectedResource) sessionStorage.setItem('lgs-resource:' + currentUser.id, selectedResource);
      sessionStorage.setItem('lgs-resource-tab:' + currentUser.id, detailTab);
    } catch {}
  }, [currentUser.id, selectedResource, detailTab]);

  // Add Resource Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle] = useState('');
  const [publisher, setPublisher] = useState('');
  const [subjectId, setSubjectId] = useState(
    () => selectResourceSubjectId(subjects)
  );
  useEffect(() => {
    const resolvedSubjectId = selectResourceSubjectId(subjects, subjectId);
    if (resolvedSubjectId === subjectId) return;
    setSubjectId(resolvedSubjectId);
  }, [subjectId, subjects]);
  const [gradeLevel, setGradeLevel] = useState(8);
  const [totalPages, setTotalPages] = useState(120);
  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState(120);
  const [description, setDescription] = useState('');
  const [topicsInput, setTopicsInput] = useState<{ title: string; startPage: number; endPage: number }[]>([
    { title: '1. Bölüm / Konu', startPage: 1, endPage: 30 },
  ]);

  // Edit Resource Modal
  const [editingResource, setEditingResource] = useState<Resource | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPublisher, setEditPublisher] = useState('');
  const [editSubjectId, setEditSubjectId] = useState('');
  const [editGradeLevel, setEditGradeLevel] = useState(8);
  const [editTotalPages, setEditTotalPages] = useState(100);
  const [editStartPage, setEditStartPage] = useState(1);
  const [editEndPage, setEditEndPage] = useState(100);
  const [editDescription, setEditDescription] = useState('');

  // Delete Resource Confirm Modal
  const [deletingResourceId, setDeletingResourceId] = useState<string | null>(null);
  const [resourceDeletionPreview, setResourceDeletionPreview] = useState<ResourceDeletionPreview | null>(null);
  const [isLoadingDeletionPreview, setIsLoadingDeletionPreview] = useState(false);
  const [isDeletingResource, setIsDeletingResource] = useState(false);
  const deletingResourceRef = useRef(false);

  // Add / Edit Topic Modal
  const [showTopicModal, setShowTopicModal] = useState(false);
  const [editingTopic, setEditingTopic] = useState<ResourceTopic | null>(null);
  const [topicTitle, setTopicTitle] = useState('');
  const [topicStartPage, setTopicStartPage] = useState(1);
  const [topicEndPage, setTopicEndPage] = useState(30);

  // Assign Resource Modal (Single or Multi-Student)
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignmentTarget, setAssignmentTarget] = useState<'class' | 'student' | 'private'>('student');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    initialSelectedStudentId ? [initialSelectedStudentId] : []
  );
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');
  const [assignTargetDate, setAssignTargetDate] = useState('');
  const [assignDailyTarget, setAssignDailyTarget] = useState<number | ''>('');
  const [assignDescription, setAssignDescription] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);


  // Edit Student Resource Scope Modal
  const [editingStudentResource, setEditingStudentResource] = useState<StudentResource | null>(null);
  const [editSrStartPage, setEditSrStartPage] = useState(1);
  const [editSrEndPage, setEditSrEndPage] = useState(100);
  const [editSrTargetDate, setEditSrTargetDate] = useState('');
  const [editSrDailyTarget, setEditSrDailyTarget] = useState<number | ''>('');
  const [editSrDescription, setEditSrDescription] = useState('');

  // Expanded student page matrix inside the assignment table
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);

  const [toastMessage, setToastMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Institutional visibility logic:
  // Institute Admin: sees all institution resources (legacy `org-1` / blank
  // organization rows of the same kurum included; foreign tenants excluded)
  // Teacher: sees ONLY assigned resources
  const visibleResources = isInstituteAdmin
    ? resources.filter(
      (r) =>
        isResourceVisibleForOrganization(r, currentUser.organizationId)
        && !r.isArchived
        && r.status !== 'ARCHIVED'
    )
    : currentUser.role === 'TEACHER'
      ? getTeacherLibraryResources({
        teacher: currentUser,
        teacherProfile: teacherProfiles.find((profile) => profile.userId === currentUser.id),
        resources,
        classes,
        teacherClassRelations,
        classResourceAssignments,
        studentProfiles,
        users,
        studentResources,
        teacherStudentRelations,
      })
      : resources.filter((resource) => canTeacherAccessResource(currentUser.id, resource.id));

  // Active Resource for detail
  const activeRes = visibleResources.find((r) => r.id === (selectedResource || visibleResources[0]?.id));
  const resourceHomeworkTasks = currentUser.role === 'TEACHER'
    ? getTeacherVisibleTasks(currentUser.id)
    : dailyTasks;
  const activeTopics = resourceTopics
    .filter((t) => t.resourceId === activeRes?.id)
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const activeResourcePageRange = activeRes
    ? resolveResourcePageRange(activeRes, activeTopics)
    : null;
  const assignedList = studentResources.filter((sr) => sr.resourceId === activeRes?.id);
  const visibleStudentResourceAssignments = assignedList.filter((assignment) => assignment.isActive !== false);
  const studentResourcePageRanges = new Map<string, {startPage: number; endPage: number}>(visibleStudentResourceAssignments
    .filter((assignment) => Number.isInteger(assignment.assignedStartPage)
      && assignment.assignedStartPage >= 1
      && Number.isInteger(assignment.assignedEndPage)
      && assignment.assignedEndPage >= assignment.assignedStartPage)
    .map((assignment) => [assignment.studentId, {
      startPage: assignment.assignedStartPage,
      endPage: assignment.assignedEndPage,
    }]));
  const activeClassAssignments = classResourceAssignments;
  const classAssignments = classResourceAssignments.filter((assignment) => assignment.isActive && assignment.resourceId === activeRes?.id);

  const activeResourceHomeworkCoverage = activeRes
    ? getResourceHomeworkCoverage(activeRes, resourceHomeworkTasks, resourceTopics, undefined, studentResourcePageRanges)
    : {assignedPageCount: 0, totalBookPages: 0, percentage: 0};
  const getHomeworkChartDataForResource = (resource: Resource) => {
    const resourceStudentAssignments = studentResources.filter((assignment) =>
      assignment.resourceId === resource.id && assignment.isActive !== false
    );
    const resourceClassAssignments = classResourceAssignments.filter((assignment) =>
      assignment.isActive && assignment.resourceId === resource.id
    );
    return getResourceHomeworkChartData(
      resource,
      resourceHomeworkTasks,
      resourceTopics,
      studentProfiles
        .filter((profile) => {
          const user = users.find((candidate) => candidate.id === profile.userId);
          return user?.role === 'STUDENT' && user.isActive !== false;
        })
        .map((profile) => {
          const assignment = resourceStudentAssignments.find((item) => item.studentId === profile.id);
          const className = profile.classId ? classes.find((item) => item.id === profile.classId)?.name : undefined;
          return {
            id: profile.id,
            name: [
              users.find((candidate) => candidate.id === profile.userId)?.fullName || 'Öğrenci',
              className,
            ].filter(Boolean).join(' · '),
            classId: profile.classId,
            className,
            assignedStartPage: assignment?.assignedStartPage,
            assignedEndPage: assignment?.assignedEndPage,
          };
        }),
      resourceClassAssignments.map((assignment) => ({
        id: assignment.classId,
        name: classes.find((item) => item.id === assignment.classId)?.name || assignment.classId,
      })),
      resourceStudentAssignments.map((assignment) => assignment.studentId),
    );
  };
  const homeworkChartData = activeRes
    ? getHomeworkChartDataForResource(activeRes)
    : {classData: [], studentData: []};

  const historySocialSubjects = subjects.filter((subject) => { const name = subject.name.toLocaleLowerCase('tr-TR'); return (name.includes('sosyal') && name.includes('bilgi')) || name.includes('inkılap') || name.includes('inklap'); });
  const subjectFilterOptions = [
    ...(historySocialSubjects.length ? [{ id: 'HISTORY_SOCIAL', name: 'İnkılap Tarihi / Sosyal Bilgiler', colorHex: historySocialSubjects[0].colorHex, subjectIds: historySocialSubjects.map((subject) => subject.id) }] : []),
    ...subjects.filter((subject) => !historySocialSubjects.some((historySubject) => historySubject.id === subject.id)).map((subject) => ({ ...subject, subjectIds: [subject.id] })),
  ];
  const selectedSubjectOption = subjectFilterOptions.find((option) => option.id === selectedSubjectFilter);

  const filteredResources = visibleResources.filter((r) => {
    const matchesSearch = r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.publisher.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (currentUser.role !== 'TEACHER'
      && selectedSubjectFilter !== 'ALL'
      && !selectedSubjectOption?.subjectIds.includes(r.subjectId)) return false;
    return true;
  });

  // Handle Add Topic Row in Resource Creation Modal
  const handleAddTopicRow = () => {
    const lastTopic = topicsInput[topicsInput.length - 1];
    const nextStart = lastTopic ? lastTopic.endPage + 1 : 1;
    setTopicsInput([
      ...topicsInput,
      { title: `${topicsInput.length + 1}. Konu`, startPage: nextStart, endPage: nextStart + 20 },
    ]);
  };

  const handleRemoveTopicRow = (index: number) => {
    setTopicsInput(topicsInput.filter((_, i) => i !== index));
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!title.trim()) {
      setErrorMessage('Lütfen kaynak adını girin.');
      return;
    }

    if (startPage < 1 || endPage < startPage) {
      setErrorMessage('Başlangıç sayfası 1 veya üzeri olmalı ve bitiş sayfasından küçük veya eşit olmalıdır.');
      return;
    }

    try {
      const newRes = await addResource({
        subjectId,
        title: title.trim(),
        publisher: publisher.trim() || 'Genel Yayın',
        gradeLevel: Number(gradeLevel),
        totalPages: Number(totalPages),
        startPage: Number(startPage),
        endPage: Number(endPage),
        description: description.trim() || undefined,
        topics: topicsInput.filter((t) => t.title.trim()),
      });

      setShowAddModal(false);
      setTitle('');
      setPublisher('');
      setDescription('');
      setSelectedResource(newRes.id);
      setToastMessage(`"${newRes.title}" kaynağı kütüphaneye başarıyla eklendi!`);
      setTimeout(() => setToastMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Kaynak eklenirken bir hata oluştu.');
    }
  };

  // Open Edit Resource Modal
  const handleOpenEditResource = (res: Resource) => {
    setEditingResource(res);
    setEditTitle(res.title);
    setEditPublisher(res.publisher);
    setEditSubjectId(res.subjectId);
    setEditGradeLevel(res.gradeLevel);
    setEditTotalPages(res.totalPages);
    setEditStartPage(res.startPage);
    setEditEndPage(res.endPage);
    setEditDescription(res.description || '');
  };

  const handleSaveEditResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingResource) return;
    setErrorMessage('');

    if (!editTitle.trim()) {
      setErrorMessage('Kaynak adı boş olamaz.');
      return;
    }

    if (editStartPage < 1 || editEndPage < editStartPage) {
      setErrorMessage('Lütfen geçerli bir sayfa aralığı girin.');
      return;
    }

    try {
      updateResource(editingResource.id, {
        title: editTitle.trim(),
        publisher: editPublisher.trim() || 'Genel Yayın',
        subjectId: editSubjectId,
        gradeLevel: Number(editGradeLevel),
        totalPages: Number(editTotalPages),
        startPage: Number(editStartPage),
        endPage: Number(editEndPage),
        description: editDescription.trim() || undefined,
      });

      setEditingResource(null);
      setToastMessage('Kaynak bilgileri başarıyla güncellendi.');
      setTimeout(() => setToastMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Güncelleme yapılırken hata oluştu.');
    }
  };

  const handleOpenDeleteResource = async (resourceId: string) => {
    if (deletingResourceRef.current) return;
    setErrorMessage('');
    setDeletingResourceId(resourceId);
    setResourceDeletionPreview(null);
    setIsLoadingDeletionPreview(true);
    try {
      setResourceDeletionPreview(await getResourceDeletionPreview(resourceId));
    } catch (err: any) {
      setErrorMessage(err.message || 'Kaynak ilişkileri okunamadı.');
    } finally {
      setIsLoadingDeletionPreview(false);
    }
  };

  const handleConfirmDeleteResource = async () => {
    if (!deletingResourceId || deletingResourceRef.current || !resourceDeletionPreview) return;
    deletingResourceRef.current = true;
    setIsDeletingResource(true);
    setErrorMessage('');
    try {
      const result = await deleteResource(deletingResourceId);
      const nextResource = visibleResources.find((resource) => resource.id !== deletingResourceId);
      if (selectedResource === deletingResourceId) setSelectedResource(nextResource?.id || null);
      setDeletingResourceId(null);
      setResourceDeletionPreview(null);
      setToastMessage(result.archived
        ? `"${result.resourceTitle}" geçmiş korunarak arşivlendi.`
        : `"${result.resourceTitle}" kaynağı başarıyla silindi.`);
      setTimeout(() => setToastMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Kaynak silinemedi.');
    } finally {
      deletingResourceRef.current = false;
      setIsDeletingResource(false);
    }
  };

  const handleOpenAddTopic = () => {
    if (!activeRes) return;
    const lastTopic = activeTopics[activeTopics.length - 1];
    const nextStart = lastTopic ? Math.min(activeRes.endPage, lastTopic.endPage + 1) : activeRes.startPage;
    const nextEnd = Math.min(activeRes.endPage, nextStart + 15);

    setEditingTopic(null);
    setTopicTitle('');
    setTopicStartPage(nextStart);
    setTopicEndPage(nextEnd);
    setShowTopicModal(true);
  };

  const handleOpenEditTopic = (t: ResourceTopic) => {
    setEditingTopic(t);
    setTopicTitle(t.title);
    setTopicStartPage(t.startPage);
    setTopicEndPage(t.endPage);
    setShowTopicModal(true);
  };

  const handleSaveTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isInstituteAdmin || !activeRes) return;
    setErrorMessage('');

    if (!topicTitle.trim()) {
      setErrorMessage('Konu başlığı boş bırakılamaz.');
      return;
    }

    if (topicStartPage < activeRes.startPage || topicEndPage > activeRes.endPage) {
      setErrorMessage(`Konu sayfa aralığı kitabın genel sınırları (${activeRes.startPage} - ${activeRes.endPage}) içinde olmalıdır.`);
      return;
    }

    if (topicStartPage > topicEndPage) {
      setErrorMessage('Başlangıç sayfası bitiş sayfasından büyük olamaz.');
      return;
    }

    try {
      if (editingTopic) {
        updateResourceTopic(editingTopic.id, {
          title: topicTitle.trim(),
          startPage: Number(topicStartPage),
          endPage: Number(topicEndPage),
        });
        setToastMessage('Konu başarıyla güncellendi.');
      } else {
        addResourceTopic(activeRes.id, {
          title: topicTitle.trim(),
          startPage: Number(topicStartPage),
          endPage: Number(topicEndPage),
        });
        setToastMessage('Yeni konu eklendi.');
      }

      setShowTopicModal(false);
      setTimeout(() => setToastMessage(''), 3000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Konu kaydedilirken bir hata oluştu.');
    }
  };

  const handleDeleteTopic = (topicId: string, tTitle: string) => {
    if (window.confirm(`"${tTitle}" konusunu silmek istediğinizden emin misiniz?`)) {
      deleteResourceTopic(topicId);
      setToastMessage('Konu silindi.');
      setTimeout(() => setToastMessage(''), 3000);
    }
  };

  // Open Assign Modal with optional preset topic
  const handleOpenAssignModal = () => {
    if (!activeRes) return;
    setErrorMessage('');
    setAssignTargetDate('');
    setAssignDailyTarget('');
    setAssignDescription('');
    setSelectedStudentIds(initialSelectedStudentId ? [initialSelectedStudentId] : []);
    setSelectedClassFilter(studentProfiles.find((sp) => sp.id === initialSelectedStudentId)?.classId || 'ALL');
    setAssignmentTarget(initialSelectedStudentId && !studentProfiles.find((sp) => sp.id === initialSelectedStudentId)?.classId ? 'private' : 'student');
    setShowAssignModal(true);
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isInstituteAdmin || isAssigning) return;
    if (!activeRes) return;
    setErrorMessage('');

    if (assignmentTarget === 'class') {
      if (!eligibleClasses.some((item) => item.id === selectedClassFilter)) {
        setErrorMessage('Lütfen bir sınıf seçin.');
        return;
      }
      if (selectedClassAlreadyAssigned) {
        setErrorMessage('Bu kaynak seçilen sınıfa zaten atanmış.');
        return;
      }
      setIsAssigning(true);
      try {
        await assignResourceToClass(activeRes.id, selectedClassFilter);
        setShowAssignModal(false);
        setDetailTab('assignments');
        setToastMessage('Kaynak sınıfa atandı.');
      } catch (error: any) {
        setErrorMessage(error.message || 'Sınıf ataması kaydedilemedi.');
      } finally { setIsAssigning(false); }
      return;
    }
    if (selectedStudentIds.length !== 1 || !eligibleStudents.some((item) => item.id === selectedStudentIds[0])) {
      setErrorMessage('Lütfen en az bir öğrenci seçin.');
      return;
    }

    setIsAssigning(true);
    try {
      const student = studentProfiles.find((item) => item.id === selectedStudentIds[0]);
      const alreadyAssigned = studentResources.some((assignment) =>
        assignment.studentId === selectedStudentIds[0] && assignment.resourceId === activeRes.id && assignment.status !== 'PAUSED')
        || classResourceAssignments.some((assignment) => assignment.isActive && assignment.resourceId === activeRes.id && assignment.classId === student?.classId);
      if (alreadyAssigned) {
        setErrorMessage('Bu öğrenciye kitap zaten atanmış. Yeniden atama yapılamaz. Kapsamı değiştirmek için mevcut atamayı düzenleyin.');
        return;
      }
      const result = await assignResourceToMultipleStudents(activeRes.id, selectedStudentIds, {
        ...(activeResourcePageRange ? {
          startPage: activeResourcePageRange.startPage,
          endPage: activeResourcePageRange.endPage,
        } : {}),
        targetDate: assignTargetDate || undefined,
        dailyQuestionTarget: assignDailyTarget ? Number(assignDailyTarget) : undefined,
        description: assignDescription.trim() || undefined,
      });

      if (result.assigned.length === 0) {
        setErrorMessage('Bu kaynak seçilen öğrencilerin tamamına zaten atanmış.');
        return;
      }

      setShowAssignModal(false);
      setDetailTab('assignments');
      const skippedMessage = result.skipped > 0 ? ` ${result.skipped} öğrencide kaynak zaten atanmıştı.` : '';
      setToastMessage(`"${activeRes.title}" kaynağı ${result.assigned.length} öğrenciye atandı.${skippedMessage}`);
      setTimeout(() => setToastMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Atama yapılırken bir hata oluştu.');
    } finally {
      setIsAssigning(false);
    }
  };

  // Open Edit Student Resource Scope
  const handleOpenEditSr = (sr: StudentResource) => {
    if (!isInstituteAdmin) return;
    setEditingStudentResource(sr);
    setEditSrStartPage(sr.assignedStartPage);
    setEditSrEndPage(sr.assignedEndPage);
    setEditSrTargetDate(sr.targetDate || '');
    setEditSrDailyTarget(sr.dailyQuestionTarget || '');
    setEditSrDescription(sr.description || '');
  };

  const handleSaveEditSr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isInstituteAdmin || !editingStudentResource || !activeRes) return;
    setErrorMessage('');

    if (editSrStartPage < activeRes.startPage || editSrEndPage > activeRes.endPage) {
      setErrorMessage(`Sayfa aralığı kitap sınırları (${activeRes.startPage} - ${activeRes.endPage}) içinde olmalıdır.`);
      return;
    }

    if (editSrStartPage > editSrEndPage) {
      setErrorMessage('Başlangıç sayfası bitiş sayfasından büyük olamaz.');
      return;
    }

    try {
      await updateStudentResource(editingStudentResource.id, {
        assignedStartPage: Number(editSrStartPage),
        assignedEndPage: Number(editSrEndPage),
        targetDate: editSrTargetDate || undefined,
        dailyQuestionTarget: editSrDailyTarget ? Number(editSrDailyTarget) : undefined,
        description: editSrDescription.trim() || undefined,
      });

      setEditingStudentResource(null);
      setToastMessage('Öğrenci kaynak kapsamı başarıyla güncellendi.');
      setTimeout(() => setToastMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Güncelleme yapılırken hata oluştu.');
    }
  };

  const handleRemoveStudentResource = async (srId: string, studentName: string) => {
    if (!isInstituteAdmin) return;
    if (window.confirm(`${studentName} adlı öğrenciden bu kaynak atamasını kaldırmak istiyor musunuz?`)) {
      await removeStudentResource(srId);
      setToastMessage('Kaynak ataması kaldırıldı.');
      setTimeout(() => setToastMessage(''), 3000);
    }
  };

  const handleRemoveClassAssignment = async (assignment: ClassResourceAssignment) => {
    if (!isInstituteAdmin) return;
    const className = classes.find((item) => item.id === assignment.classId)?.name || 'sınıf';
    if (!window.confirm(`${className} sınıfındaki kaynak atamasını kaldırmak istiyor musunuz?`)) return;
    try {
      await removeClassResourceAssignment(assignment.id);

      setToastMessage('Sınıf kaynak ataması kaldırıldı.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Sınıf kaynak ataması kaldırılamadı.');
    }
  };

  const eligibleClasses = classes.filter((item) => organizationIdsMatch(item.organizationId, currentUser.organizationId));
  const selectedClass = eligibleClasses.find((item) => item.id === selectedClassFilter);
  const selectedClassAlreadyAssigned = Boolean(
    activeRes
    && selectedClass
    && activeClassAssignments.some((assignment) =>
      assignment.isActive
      && assignment.classId === selectedClass.id
      && assignment.resourceId === activeRes.id
    )
  );
  const eligibleStudents = studentProfiles.filter((sp) => {
    const user = users.find((item) => item.id === sp.userId);
    if (!user || user.isActive === false || !organizationIdsMatch(sp.organizationId ?? user.organizationId, currentUser.organizationId)) return false;
    if (assignmentTarget === 'private') return !sp.classId;
    return sp.classId === selectedClassFilter;
  });

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center justify-between text-sm shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span className="font-medium">{toastMessage}</span>
          </div>
          <button onClick={() => setToastMessage('')} className="text-emerald-600 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-blue-600" />
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Kaynak Kitap Kütüphanesi</h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Fasikül, soru bankası, konu ve sayfa aralıkları yönetimi ve öğrenci bazlı bağımsız kapsam atamaları
          </p>
        </div>

        {isInstituteAdmin && (
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            Yeni Kaynak Kitap Ekle
          </button>
        )}
      </div>

      {currentUser.role !== 'TEACHER' && (
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center gap-2" aria-label="Derse göre kaynakları filtrele">
          <button
            onClick={() => setSelectedSubjectFilter('ALL')}
            aria-pressed={selectedSubjectFilter === 'ALL'}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${selectedSubjectFilter === 'ALL'
              ? 'bg-blue-600 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
          >
            Tümü ({visibleResources.length})
          </button>
          {subjectFilterOptions.map((sub) => {
            const count = visibleResources.filter((resource) => sub.subjectIds.includes(resource.subjectId)).length;
            return (
              <button
                key={sub.id}
                onClick={() => setSelectedSubjectFilter(sub.id)}
                aria-pressed={selectedSubjectFilter === sub.id}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${selectedSubjectFilter === sub.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sub.colorHex || '#2563EB' }} />
                {sub.name} ({count})
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Resource List & Filters */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Kitap veya yayıncı ara..."
                aria-label="Kaynak kitaplarda ara"
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

          </div>

          <div className="flex items-center justify-between px-1 text-xs">
            <h2 className="font-bold text-slate-800">Kaynaklar</h2>
            <span className="text-slate-500">{filteredResources.length} / {visibleResources.length} kitap</span>
          </div>
          {/* Resource Cards */}
          <div className="space-y-2.5 max-h-[calc(100vh-260px)] min-h-48 overflow-y-auto pr-1">
            {filteredResources.length === 0 ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
                <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs text-slate-500">Aramanıza uygun kaynak bulunamadı.</p>
              </div>
            ) : (
              filteredResources.map((res) => {
                const sub = subjects.find((s) => s.id === res.subjectId);
                const isSelected = activeRes?.id === res.id;
                const resourceStudentAssignments = studentResources.filter((sr) => sr.resourceId === res.id);
                const resourceClassAssignments = classResourceAssignments.filter((assignment) => assignment.isActive && assignment.resourceId === res.id);
                const recipientStudentIds = new Set(resourceStudentAssignments.map((assignment) => assignment.studentId));
                resourceClassAssignments.forEach((assignment) => {
                  studentProfiles.forEach((profile) => {
                    if (profile.classId !== assignment.classId) return;
                    const studentUser = users.find((user) => user.id === profile.userId);
                    if (studentUser?.role === 'STUDENT' && studentUser.isActive !== false) recipientStudentIds.add(profile.id);
                  });
                });
                const atananCount = recipientStudentIds.size;
                const assignedClassNames = Array.from(new Set(resourceClassAssignments.map((assignment) =>
                  classes.find((item) => item.id === assignment.classId)?.name || assignment.classId
                )));
                const individualStudentTargets = resourceStudentAssignments.map((assignment) => {
                  const profile = studentProfiles.find((student) => student.id === assignment.studentId);
                  const assignedUser = users.find((user) => user.id === profile?.userId);
                  const assignedClass = classes.find((item) => item.id === profile?.classId);
                  return { name: assignedUser?.fullName || 'Öğrenci', className: assignedClass?.name || 'Özel öğrenci' };
                });
                const topicsCount = resourceTopics.filter((t) => t.resourceId === res.id).length;
                const resourcePageRanges = new Map<string, {startPage: number; endPage: number}>(resourceStudentAssignments
                  .filter((assignment) => assignment.isActive !== false
                    && Number.isInteger(assignment.assignedStartPage)
                    && assignment.assignedStartPage >= 1
                    && Number.isInteger(assignment.assignedEndPage)
                    && assignment.assignedEndPage >= assignment.assignedStartPage)
                  .map((assignment) => [assignment.studentId, {
                    startPage: assignment.assignedStartPage,
                    endPage: assignment.assignedEndPage,
                  }]));
                const resourceHomeworkCoverage = getResourceHomeworkCoverage(
                  res, resourceHomeworkTasks, resourceTopics, undefined, resourcePageRanges,
                );
                const resourceHomeworkChartData = getHomeworkChartDataForResource(res);

                return (
                  <div
                    role="button"
                    tabIndex={0}
                    key={res.id}
                    onClick={() => setSelectedResource(res.id)}
                    aria-pressed={isSelected}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedResource(res.id);
                      }
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${isSelected
                      ? 'bg-blue-50/70 border-blue-500 shadow-xs ring-1 ring-blue-500/20'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: sub?.colorHex || '#2563EB' }}
                          />
                          <h4 className="font-bold text-slate-900 text-sm truncate">{res.title}</h4>
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          {res.publisher} • {res.gradeLevel}. Sınıf {sub?.name}
                        </div>
                        <div className="mt-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="font-semibold text-slate-700">Kaynakta verilen farklı sayfalar</span>
                            <span className={`font-bold ${resourceHomeworkCoverage.assignedPageCount ? 'text-emerald-700' : 'text-slate-500'}`}>
                              {resourceHomeworkCoverage.assignedPageCount ? `${resourceHomeworkCoverage.assignedPageCount} / ${resourceHomeworkCoverage.totalBookPages} sayfa · %${resourceHomeworkCoverage.percentage}` : 'Henüz ödev yok'}
                            </span>
                          </div>
                          {resourceHomeworkChartData.classData.length > 0 && (
                            <p className="text-[10px] text-slate-600">
                              {resourceHomeworkChartData.classData.map((target) =>
                                `${target.name}: %${target.percentage} (öğrenci başına ort. ${target.studentCount
                                  ? (target.assignedPageCount / target.studentCount).toFixed(1)
                                  : '0'}/${target.totalBookPages} sayfa)`
                              ).join(' · ')}
                            </p>
                          )}
                          {resourceHomeworkChartData.studentData.some((target) =>
                            !target.classId || resourceStudentAssignments.some((assignment) => assignment.studentId === target.id)
                          ) && (
                            <p className="text-[10px] text-slate-600">
                              {resourceHomeworkChartData.studentData
                                .filter((target) =>
                                  !target.classId || resourceStudentAssignments.some((assignment) => assignment.studentId === target.id)
                                )
                                .map((target) => `${target.name}: %${target.percentage} (${target.assignedPageCount}/${target.totalBookPages} sayfa)`)
                                .join(' · ')}
                            </p>
                          )}
                          {resourceHomeworkCoverage.assignedPageCount > 0 ? <div className="h-1.5 rounded-full bg-emerald-50 overflow-hidden" role="progressbar" aria-label={res.title + ' sayfa ödevi kapsamı'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={resourceHomeworkCoverage.percentage}>
                            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{width: resourceHomeworkCoverage.percentage + '%'}} />
                          </div> : <p className="text-[10px] text-slate-500">Bu kaynak için henüz sayfa aralıklı ödev verilmemiş.</p>}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 shrink-0">
                        {res.totalPages} Sayfa
                      </span>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
                      {(assignedClassNames.length > 0 || resourceHomeworkChartData.classData.length > 0) && (
                        <div>
                          <span className="font-semibold text-slate-700">Sınıf bazında kaynak ödevi:</span>{' '}
                          {resourceHomeworkChartData.classData.length
                            ? resourceHomeworkChartData.classData.map((target) =>
                              `${target.name} %${target.percentage} (öğrenci başına ortalama ${target.studentCount
                                ? (target.assignedPageCount / target.studentCount).toFixed(1)
                                : '0'} / ${target.totalBookPages} sayfa)`
                            ).join(' · ')
                            : assignedClassNames.join(', ')}
                        </div>
                      )}
                      {(individualStudentTargets.length > 0 || resourceHomeworkChartData.studentData.some((target) =>
                        !target.classId || resourceStudentAssignments.some((assignment) => assignment.studentId === target.id)
                      )) && (
                        <div>
                          <span className="font-semibold text-slate-700">Bireysel:</span>{' '}
                          {resourceHomeworkChartData.studentData
                            .filter((target) => !target.classId || resourceStudentAssignments.some((assignment) => assignment.studentId === target.id))
                            .map((target) => `${target.name} %${target.percentage} (${target.assignedPageCount}/${target.totalBookPages} sayfa)`)
                            .join(' · ') || individualStudentTargets.map((target) => `${target.name} (${target.className})`).join(', ')}
                        </div>
                      )}
                      {assignedClassNames.length === 0 && individualStudentTargets.length === 0 && (
                        <div className="text-slate-400">Henüz sınıfa veya öğrenciye atanmamış</div>
                      )}
                    </div>

                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5 text-slate-400" />
                          {topicsCount} Konu
                        </span>
                        <span className="flex items-center gap-1 font-medium text-slate-700">
                          <Users className="w-3.5 h-3.5 text-blue-500" />
                          {resourceClassAssignments.length} Sınıf · {atananCount} Öğrenci
                        </span>
                      </div>
                      <span className="text-blue-600 font-semibold flex items-center gap-0.5">
                        Detay <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Selected Resource Details, Topics & Student Assignments */}
        <div className="lg:col-span-8">
          {activeRes ? (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-6">
              {/* Resource Title & Action Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="px-2.5 py-0.5 rounded-md text-xs font-bold text-white"
                      style={{ backgroundColor: subjects.find((s) => s.id === activeRes.subjectId)?.colorHex || '#2563EB' }}
                    >
                      {subjects.find((s) => s.id === activeRes.subjectId)?.name}
                    </span>
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700">
                      {activeRes.gradeLevel}. Sınıf
                    </span>
                    <h2 className="text-lg font-bold text-slate-900">{activeRes.title}</h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 flex items-center gap-2">
                    <span>Yayıncı: <strong className="text-slate-700">{activeRes.publisher}</strong></span>
                    <span>•</span>
                    <span>Sayfa Kapsamı: <strong className="text-slate-700">{activeRes.startPage} - {activeRes.endPage}</strong> ({activeRes.totalPages} Sayfa)</span>
                  </p>
                  {activeRes.description && (
                    <p className="text-xs text-slate-600 mt-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      {activeRes.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isInstituteAdmin && (
                    <>
                      <button
                        onClick={() => handleOpenEditResource(activeRes)}
                        className="p-2 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                        title="Kaynağı Düzenle"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Düzenle</span>
                      </button>
                      <button
                        onClick={() => void handleOpenDeleteResource(activeRes.id)}
                        className="p-2 border border-rose-200 hover:bg-rose-50 text-rose-600 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                        title="Kaynağı Sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Sil</span>
                      </button>
                    </>
                  )}
                  {isInstituteAdmin && (<button
                    onClick={() => handleOpenAssignModal()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Öğrenciye Ata</span>
                  </button>)}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-slate-700">Tüm öğrencilere verilen farklı sayfalar</span>
                  <span className="font-bold text-emerald-700">
                    %{activeResourceHomeworkCoverage.percentage} · {activeResourceHomeworkCoverage.assignedPageCount} / {activeResourceHomeworkCoverage.totalBookPages} sayfa
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Bu, öğrencilerin aldığı farklı sayfa sayısıdır; öğrenci başına verilen toplamı göstermez.
                  Sınıf ve öğrenci bazındaki ödev toplamları aşağıdaki grafiklerde her sekmede görünür.
                </p>
                <div className="mt-2 h-2.5 bg-white rounded-full overflow-hidden" role="progressbar" aria-label="Tüm öğrencilerde birleşik ödev sayfa kapsamı"
                  aria-valuemin={0} aria-valuemax={100} aria-valuenow={activeResourceHomeworkCoverage.percentage}>
                  <div className="h-full bg-emerald-500 rounded-full transition-all"
                    style={{width: activeResourceHomeworkCoverage.percentage + '%'}} />
                </div>
                {activeResourceHomeworkCoverage.assignedPageCount === 0 && (
                  <p className="mt-1 text-[11px] text-slate-500">Bu kaynaktan henüz sayfa aralıklı ödev verilmemiş.</p>
                )}
              </div>

              {/* Navigation Tabs (Topics vs Teachers vs Assigned Students) */}
              <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                <button
                  onClick={() => setDetailTab('topics')}
                  className={`pb-2 text-xs font-bold flex items-center gap-2 border-b-2 transition-colors ${detailTab === 'topics'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                  <Layers className="w-4 h-4" />
                  Konu ve Sayfa Aralıkları ({activeTopics.length})
                </button>


                <button
                  onClick={() => {
                    setDetailTab('assignments');
                  }}
                  className={`pb-2 text-xs font-bold flex items-center gap-2 border-b-2 transition-colors ${detailTab === 'assignments'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                >
                  <Users className="w-4 h-4" />
                  Atamalar & Öğrenci İlerlemesi ({classAssignments.length + assignedList.length})
                </button>
              </div>

              <section className="grid grid-cols-1 gap-4 xl:grid-cols-2" aria-label="Kaynak için verilen sayfa ödevleri">
                <div className="min-w-0 rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-bold text-slate-800">Sınıf Bazında Verilen Ödev</h3>
                  <p className="mt-1 text-xs text-slate-500">Yüzde, sınıftaki öğrenci başına ortalama verilen sayfanın kaynak sayfa aralığına oranıdır.</p>
                  {homeworkChartData.classData.length > 0 ? (
                    <>
                    <div className="mt-3 overflow-x-auto" role="img" aria-label="Sınıf bazında verilen sayfa ödevi sütun grafiği">
                      <div style={{width: `${Math.max(320, homeworkChartData.classData.length * 100)}px`, height: '270px'}}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={homeworkChartData.classData} margin={{top: 22, right: 16, left: 0, bottom: 8}}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="name" interval={0} tick={{fontSize: 11}} />
                            <YAxis allowDecimals={false} width={42} tick={{fontSize: 11}} />
                            <Tooltip formatter={(value) => [`${value} öğrenci-sayfa`, 'Verilen ödev']} />
                            <Bar dataKey="assignedPageCount" name="Verilen ödev" fill="#2563eb" radius={[5, 5, 0, 0]}>
                              <LabelList dataKey="assignedPageCount" position="top" fontSize={11} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                      {homeworkChartData.classData.map((target) => (
                        <span key={target.id} className="rounded-md bg-blue-50 px-2 py-1 text-blue-800">
                          {target.name}: %{target.percentage} · {target.studentCount
                            ? (target.assignedPageCount / target.studentCount).toFixed(1)
                            : 0}/{target.totalBookPages} sayfa/öğrenci
                        </span>
                      ))}
                    </div>
                    </>
                  ) : (
                    <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Bu kaynak için henüz sınıf veya sınıftaki öğrencilere sayfa ödevi verilmemiş.</p>
                  )}
                </div>

                <div className="min-w-0 rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-bold text-slate-800">Öğrenci Bazında Verilen Ödev</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Yüzde, öğrenciye verilen farklı sayfaların kaynak sayfa aralığına oranıdır; özel öğrenciler de bireysel hedef olarak listelenir.
                  </p>
                  {homeworkChartData.studentData.length > 0 ? (
                    <>
                    <div className="mt-3 overflow-x-auto" role="img" aria-label="Öğrenci bazında verilen sayfa ödevi sütun grafiği">
                      <div style={{width: `${Math.max(360, homeworkChartData.studentData.length * 76)}px`, height: '300px'}}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={homeworkChartData.studentData} margin={{top: 22, right: 16, left: 0, bottom: 78}}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="name" interval={0} angle={-35} textAnchor="end" height={90} tick={{fontSize: 10}} />
                            <YAxis allowDecimals={false} width={42} tick={{fontSize: 11}} />
                            <Tooltip formatter={(value) => [`${value} sayfa`, 'Verilen ödev']} />
                            <Bar dataKey="assignedPageCount" name="Verilen ödev" fill="#0f9f6e" radius={[5, 5, 0, 0]}>
                              <LabelList dataKey="assignedPageCount" position="top" fontSize={10} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                      {homeworkChartData.studentData.map((target) => (
                        <span key={target.id} className="rounded-md bg-emerald-50 px-2 py-1 text-emerald-800">
                          {target.name}: %{target.percentage} · {target.assignedPageCount}/{target.totalBookPages} sayfa
                        </span>
                      ))}
                    </div>
                    </>
                  ) : (
                    <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Bu kaynak için henüz öğrenciye sayfa ödevi verilmemiş.</p>
                  )}
                </div>
              </section>

              {/* TAB 1: Topics & Page Intervals Table */}
              {detailTab === 'topics' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">Tanımlı Konular ve Sayfa Aralıkları</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Öğretmenler veya öğrenciler görev oluştururken bu konuları ve sayfa aralıklarını seçebilir
                      </p>
                    </div>
                    {isInstituteAdmin && (
                      <button
                        onClick={handleOpenAddTopic}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Yeni Konu Ekle
                      </button>
                    )}
                  </div>

                  {activeTopics.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs text-slate-500 font-medium">Bu kitap için henüz konu tanımlanmadı.</p>
                      {isInstituteAdmin && (
                        <button
                          onClick={handleOpenAddTopic}
                          className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
                        >
                          <Plus className="w-3.5 h-3.5" /> İlk konuyu şimdi ekleyin
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                      {/* Mobile card view (< sm) */}
                      <div className="sm:hidden divide-y divide-slate-100">
                        {activeTopics.map((topic, idx) => (
                          <div key={topic.id} className="p-3 space-y-2">
                            <div className="flex items-start gap-2">
                              <span className="shrink-0 w-6 h-6 rounded-full bg-slate-100 text-slate-500 font-bold text-[11px] flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="font-bold text-slate-800 text-xs whitespace-normal break-words">{topic.title}</div>
                                <div className="text-slate-600 font-mono text-[11px] mt-0.5">
                                  Sayfa <span className="font-bold text-slate-900">{topic.startPage} - {topic.endPage}</span>
                                  <span className="ml-2 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                                    {topic.endPage - topic.startPage + 1} Sayfa
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">

                              {isInstituteAdmin && (
                                <>
                                  <button
                                    onClick={() => handleOpenEditTopic(topic)}
                                    className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md border border-slate-200"
                                    title="Konuyu Düzenle"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteTopic(topic.id, topic.title)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md border border-slate-200"
                                    title="Konuyu Sil"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop table view (sm and up) */}
                      <div className="hidden sm:block">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider">
                            <th className="py-2.5 px-4 w-12 text-center">#</th>
                            <th className="py-2.5 px-4">Konu / Ünite Başlığı</th>
                            <th className="py-2.5 px-4">Sayfa Aralığı</th>
                            <th className="py-2.5 px-4 text-center">Sayfa Adedi</th>
                            <th className="py-2.5 px-4 text-right">Eylemler</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeTopics.map((topic, idx) => (
                            <tr key={topic.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 px-4 text-center font-bold text-slate-400">{idx + 1}</td>
                              <td className="py-3 px-4 font-bold text-slate-800">{topic.title}</td>
                              <td className="py-3 px-4 text-slate-600 font-mono">
                                Sayfa <span className="font-bold text-slate-900">{topic.startPage} - {topic.endPage}</span>
                              </td>
                              <td className="py-3 px-4 text-center">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px]">
                                  {topic.endPage - topic.startPage + 1} Sayfa
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-2">

                                  {isInstituteAdmin && (
                                    <>
                                      <button
                                        onClick={() => handleOpenEditTopic(topic)}
                                        className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                                        title="Konuyu Düzenle"
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteTopic(topic.id, topic.title)}
                                        className="p-1 text-slate-400 hover:text-rose-600 rounded-md"
                                        title="Konuyu Sil"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Assigned Students & Progress Overview */}
              {detailTab === 'assignments' && (
                <div className="space-y-4">
                  <section className="rounded-xl border border-slate-200 p-4 space-y-2">
                      <h3 className="font-bold text-slate-800 text-sm">Sınıf ve Bireysel Kaynak Atamaları</h3>
                      {classAssignments.length === 0 && classResourceAssignmentsStatus === 'FAILED' ? (
                        <p className="text-xs text-rose-600">Sınıf atamaları yüklenemedi. Lütfen sayfayı yenileyin.</p>
                      ) : classAssignments.length === 0 && classResourceAssignmentsStatus !== 'READY' ? (
                        <p className="text-xs text-slate-500">Atamalar yükleniyor...</p>
                      ) : classAssignments.length === 0 ? (
                        <p className="text-xs text-slate-500">Bu kaynak için etkin sınıf ataması yok.</p>
                      ) : classAssignments.map((assignment) => {
                        const classStudents = studentProfiles.filter((profile) => {
                          if (profile.classId !== assignment.classId) return false;
                          const user = users.find((candidate) => candidate.id === profile.userId);
                          return user?.role === 'STUDENT' && user.isActive !== false;
                        });
                        const classCoverage = getResourceHomeworkCoverage(
                          activeRes,
                          resourceHomeworkTasks,
                          resourceTopics,
                          classStudents.map((profile) => profile.id),
                          studentResourcePageRanges,
                        );

                        return (
                          <details key={assignment.id} className="rounded-lg border border-slate-100 bg-slate-50/70">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 text-xs">
                              <span className="font-medium text-slate-700">
                                {classes.find((item) => item.id === assignment.classId)?.name || assignment.classId}
                                <span className="ml-2 text-slate-500">
                                  {classCoverage.assignedStudentCount}/{classStudents.length} öğrencide sayfa ödevi
                                </span>
                              </span>
                              {isInstituteAdmin && (
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.preventDefault();
                                    void handleRemoveClassAssignment(assignment);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-rose-600 hover:bg-rose-50"
                                  title="Sınıf kaynak atamasını kaldır"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Kaldır
                                </button>
                              )}
                            </summary>
                            <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-600">
                              Sınıf genelinde: {formatPageRanges(classCoverage.assignedPages)}
                              {classCoverage.assignedPageCount > 0 && ` · ${classCoverage.assignedPageCount} farklı sayfa`}
                            </p>
                            {classStudents.length > 0 ? (
                              <div className="divide-y divide-slate-100 border-t border-slate-100 px-3">
                                {classStudents.map((profile) => {
                                  const coverage = getResourceHomeworkCoverage(
                                    activeRes,
                                    resourceHomeworkTasks,
                                    resourceTopics,
                                    profile.id,
                                    studentResourcePageRanges,
                                  );
                                  const name = users.find((user) => user.id === profile.userId)?.fullName || 'Öğrenci';
                                  return (
                                    <div key={profile.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-xs">
                                      <span className="font-medium text-slate-700">{name}</span>
                                      <span className="text-slate-500">
                                        {formatPageRanges(coverage.assignedPages)}
                                        {coverage.assignedPageCount > 0 && ` · ${coverage.assignedPageCount} farklı sayfa`}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="border-t border-slate-100 p-3 text-xs text-slate-500">Bu sınıfta etkin öğrenci bulunamadı.</p>
                            )}
                          </details>
                        );
                      })}
                      {assignedList.length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                          <h4 className="text-xs font-semibold text-slate-700">Tekil Öğrenci Atamaları</h4>
                          {assignedList.map((assignment) => {
                            const student = studentProfiles.find((item) => item.id === assignment.studentId);
                            const studentName = users.find((item) => item.id === student?.userId)?.fullName || 'Öğrenci';
                            const studentClass = classes.find((item) => item.id === student?.classId);
                            const targetLabel = studentClass
                              ? `Tek öğrenci: ${studentName} (${studentClass.name})`
                              : `Özel öğrenci: ${studentName}`;

                            return (
                              <div key={`individual-${assignment.id}`} className="flex items-center justify-between gap-3 text-xs">
                                <span className="font-medium text-slate-700">{targetLabel}</span>
                                <span className="shrink-0 text-slate-500">
                                  {formatPageRanges(getResourceHomeworkCoverage(
                                    activeRes,
                                    resourceHomeworkTasks,
                                    resourceTopics,
                                    assignment.studentId,
                                    studentResourcePageRanges,
                                  ).assignedPages)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">Öğrenci Bazlı Kaynak İlerlemesi</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Her öğrencinin atanmış sayfa kapsamı, tamamlanan tekil sayfaları ve yüzdesi
                      </p>
                    </div>

                    {isInstituteAdmin && (<button
                      onClick={() => handleOpenAssignModal()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Yeni Öğrenci Ata
                    </button>)}
                  </div>

                  {assignedList.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs text-slate-500 font-medium">Bu kaynak henüz hiçbir öğrenciye atanmadı.</p>
                      {isInstituteAdmin && (<button
                        onClick={() => handleOpenAssignModal()}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" /> Öğrencilere şimdi atayın
                      </button>)}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {assignedList.map((sr) => {
                        const student = studentProfiles.find((s) => s.id === sr.studentId);
                        const user = users.find((u) => u.id === student?.userId);
                        const studentClass = classes.find((c) => c.id === student?.classId);
                        const progress = getResourceProgress(sr.studentId, sr.resourceId);
                        const isExpanded = expandedStudentId === sr.studentId;

                        // Generate page matrix array
                        const matrixPages: number[] = [];
                        for (let p = sr.assignedStartPage; sr.assignedStartPage >= 1 && p <= sr.assignedEndPage; p++) {
                          matrixPages.push(p);
                        }

                        return (
                          <div
                            key={sr.id}
                            className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 transition-all hover:border-slate-300"
                          >
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                              {/* Student Info */}
                              <div className="flex items-center gap-3">
                                <img
                                  src={user?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                                  alt={user?.fullName}
                                  className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                                />
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-bold text-slate-900 text-sm">{user?.fullName}</h4>
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                                      {studentClass ? studentClass.name : 'Özel Ders'}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                                    <span>Kaynak kapsamı: <strong>{sr.assignedStartPage >= 1
                                      && sr.assignedEndPage >= sr.assignedStartPage
                                      ? `Sayfa ${sr.assignedStartPage} - ${sr.assignedEndPage}`
                                      : 'Sayfa aralığı yok'}</strong></span>
                                    <span>•</span>
                                    <span>Toplam: {progress.totalCount} Sayfa</span>
                                    {sr.targetDate && (
                                      <>
                                        <span>•</span>
                                        <span className="text-amber-700 flex items-center gap-1 font-medium">
                                          <Calendar className="w-3 h-3" /> Hedef: {new Date(sr.targetDate).toLocaleDateString('tr-TR')}
                                        </span>
                                      </>
                                    )}
                                    {sr.dailyQuestionTarget && (
                                      <>
                                        <span>•</span>
                                        <span className="text-indigo-700 flex items-center gap-1 font-medium">
                                          <Target className="w-3 h-3" /> {sr.dailyQuestionTarget} Soru/Gün
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  <p className="mt-1 text-xs text-indigo-700">
                                    Verilen sayfa ödevi: <strong>{formatPageRanges(getResourceHomeworkCoverage(
                                      activeRes,
                                      resourceHomeworkTasks,
                                      resourceTopics,
                                      sr.studentId,
                                      studentResourcePageRanges,
                                    ).assignedPages)}</strong>
                                  </p>
                                </div>
                              </div>

                              {/* Progress & Actions */}
                              <div className="flex items-center justify-between md:justify-end gap-4 border-t md:border-t-0 pt-2 md:pt-0">
                                <div className="text-left md:text-right">
                                  <div className="flex items-center md:justify-end gap-2">
                                    <span className="text-sm font-bold text-emerald-700">%{progress.percentage}</span>
                                    <span className="text-xs text-slate-500 font-medium">
                                      ({progress.completedCount}/{progress.totalCount} sayfa)
                                    </span>
                                  </div>
                                  <div className="w-32 bg-slate-200 h-2 rounded-full overflow-hidden mt-1">
                                    <div
                                      className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                                      style={{ width: `${progress.percentage}%` }}
                                    />
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => setExpandedStudentId(isExpanded ? null : sr.studentId)}
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border transition-colors ${isExpanded
                                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                      }`}
                                    title="Sayfa matrisini incele"
                                  >
                                    <BookMarked className="w-3.5 h-3.5" />
                                    <span>Matris</span>
                                  </button>
                                  {isInstituteAdmin && (<button
                                    onClick={() => handleOpenEditSr(sr)}
                                    className="p-1.5 text-slate-400 hover:text-slate-700 bg-white border border-slate-200 rounded-lg"
                                    title="Kapsamı Düzenle"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>)}
                                  {isInstituteAdmin && (<button
                                    onClick={() => handleRemoveStudentResource(sr.id, user?.fullName || 'Öğrenci')}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 bg-white border border-slate-200 rounded-lg"
                                    title="Atamayı Kaldır"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>)}
                                </div>
                              </div>
                            </div>

                            {/* Expanded Interactive Page Matrix for this Student */}
                            {isExpanded && (
                              <div className="mt-4 pt-3 border-t border-slate-200 animate-in fade-in space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-slate-700">
                                    {user?.fullName} — Çözülen / Bekleyen Sayfalar:
                                  </span>
                                  <div className="flex items-center gap-3 text-[11px] text-slate-500">
                                    <span className="flex items-center gap-1">
                                      <span className="w-2.5 h-2.5 rounded bg-emerald-500" /> Çözüldü ({progress.completedCount})
                                    </span>
                                    <span className="flex items-center gap-1">
                                      <span className="w-2.5 h-2.5 rounded bg-white border border-slate-300" /> Kalan ({progress.remainingCount})
                                    </span>
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-1.5 p-3 rounded-xl bg-white border border-slate-200 max-h-40 overflow-y-auto">
                                  {matrixPages.map((pageNum) => {
                                    const isDone = progress.completedPages.includes(pageNum);
                                    return (
                                      <div
                                        key={pageNum}
                                        className={`w-7 h-7 rounded text-[10px] font-bold flex items-center justify-center transition-all ${isDone
                                          ? 'bg-emerald-500 text-white shadow-2xs'
                                          : 'bg-slate-50 text-slate-600 border border-slate-200'
                                          }`}
                                        title={`Sayfa ${pageNum}: ${isDone ? 'Çözüldü' : 'Henüz Çözülmedi'}`}
                                      >
                                        {pageNum}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-xs">
              <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="font-bold text-slate-800 text-base">Kaynak Seçilmedi</h3>
              <p className="text-xs text-slate-500 mt-1">
                İncelemek veya yönetmek istediğiniz kaynak kitabı sol listeden seçin.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: Add Resource Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 max-h-[92vh] flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Yeni Kaynak Kitap Tanımla</h3>
                <p className="text-xs text-slate-500 mt-0.5">Yayıncı, ders, sayfa aralığı ve konu/üniteleri girin</p>
              </div>
              <button onClick={() => setShowAddModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateResource} className="p-5 space-y-4 overflow-y-auto flex-1">
              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kaynak Adı <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Örn: Fenomen Fasikül 3"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ders</label>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Yayıncı</label>
                  <input
                    type="text"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    placeholder="Örn: Fenomen Yayınları"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Sınıf / Kademe</label>
                  <select
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(Number(e.target.value))}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value={5}>5. Sınıf</option>
                    <option value={6}>6. Sınıf</option>
                    <option value={7}>7. Sınıf</option>
                    <option value={8}>8. Sınıf (LGS)</option>
                    <option value={9}>9. Sınıf</option>
                    <option value={10}>10. Sınıf</option>
                    <option value={11}>11. Sınıf</option>
                    <option value={12}>12. Sınıf (YKS)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Toplam Sayfa Adedi</label>
                  <input
                    type="number"
                    min={1}
                    value={totalPages}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setTotalPages(val);
                      setEndPage(val);
                    }}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Başlangıç Sayfası</label>
                  <input
                    type="number"
                    min={1}
                    value={startPage}
                    onChange={(e) => setStartPage(Number(e.target.value))}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bitiş Sayfası</label>
                  <input
                    type="number"
                    min={1}
                    value={endPage}
                    onChange={(e) => setEndPage(Number(e.target.value))}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Açıklama / Kapsam Notu</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Örn: 1. Dönem konuları, yeni nesil soru fasikülü..."
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Topics section inside Add Modal */}
              <div className="pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <label className="text-xs font-bold text-slate-800">Kitap Konu ve Bölümleri</label>
                    <p className="text-[11px] text-slate-400">Üniteleri tanımlayarak sayfa aralıklarını belirleyin</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddTopicRow}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Konu Ekle
                  </button>
                </div>

                <div className="space-y-2">
                  {topicsInput.map((topic, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={topic.title}
                        onChange={(e) => {
                          const updated = [...topicsInput];
                          updated[i].title = e.target.value;
                          setTopicsInput(updated);
                        }}
                        placeholder="Konu Başlığı (örn: Köklü İfadeler)"
                        className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        value={topic.startPage}
                        onChange={(e) => {
                          const updated = [...topicsInput];
                          updated[i].startPage = Number(e.target.value);
                          setTopicsInput(updated);
                        }}
                        placeholder="Başlangıç"
                        className="w-18 px-2 py-1.5 border border-slate-200 rounded-lg text-xs text-center"
                      />
                      <span className="text-slate-400 text-xs">-</span>
                      <input
                        type="number"
                        min={1}
                        value={topic.endPage}
                        onChange={(e) => {
                          const updated = [...topicsInput];
                          updated[i].endPage = Number(e.target.value);
                          setTopicsInput(updated);
                        }}
                        placeholder="Bitiş"
                        className="w-18 px-2 py-1.5 border border-slate-200 rounded-lg text-xs text-center"
                      />
                      {topicsInput.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTopicRow(i)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs"
                >
                  Kaynağı Kütüphaneye Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Edit Resource Modal */}
      {editingResource && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Kaynak Kitap Bilgilerini Düzenle</h3>
                <p className="text-xs text-slate-500 mt-0.5">{editingResource.title}</p>
              </div>
              <button onClick={() => setEditingResource(null)} className="p-1.5 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditResource} className="p-5 space-y-4">
              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
                  {errorMessage}
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kaynak Adı</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ders</label>
                    <select
                      value={editSubjectId}
                      onChange={(e) => setEditSubjectId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Yayıncı</label>
                    <input
                      type="text"
                      value={editPublisher}
                      onChange={(e) => setEditPublisher(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Sınıf</label>
                    <input
                      type="number"
                      value={editGradeLevel}
                      onChange={(e) => setEditGradeLevel(Number(e.target.value))}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Başlangıç</label>
                    <input
                      type="number"
                      value={editStartPage}
                      onChange={(e) => setEditStartPage(Number(e.target.value))}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Bitiş / Toplam</label>
                    <input
                      type="number"
                      value={editEndPage}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setEditEndPage(v);
                        setEditTotalPages(v);
                      }}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm text-center"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Açıklama</label>
                  <textarea
                    rows={2}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingResource(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs"
                >
                  Değişiklikleri Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Delete Resource Confirmation */}
      {deletingResourceId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 p-6 space-y-4 animate-in fade-in">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="text-base font-bold text-slate-900">Bu kaynağı silmek istediğinize emin misiniz?</h3>
              <p className="text-sm font-semibold text-slate-800 mt-2">
                {resources.find((resource) => resource.id === deletingResourceId)?.title}
              </p>
              {isLoadingDeletionPreview ? (
                <p className="text-xs text-slate-500 mt-2">Kaynak ilişkileri kontrol ediliyor...</p>
              ) : resourceDeletionPreview ? (
                <div className="mt-3 text-left text-xs text-slate-600 bg-slate-50 rounded-xl p-3 space-y-1">
                  <p>Konu: <strong>{resourceDeletionPreview.topicCount}</strong></p>
                  <p>Öğrenci ataması: <strong>{resourceDeletionPreview.studentAssignmentCount}</strong></p>
                  <p>Öğretmen ataması: <strong>{resourceDeletionPreview.teacherAssignmentCount}</strong></p>
                  <p>Görev: <strong>{resourceDeletionPreview.taskCount}</strong></p>
                  <p>Tamamlanan sayfa: <strong>{resourceDeletionPreview.completedPageCount}</strong></p>
                  <p>Çalışma kaydı: <strong>{resourceDeletionPreview.studyRecordCount}</strong></p>
                  {resourceDeletionPreview.action === 'ARCHIVE' && (
                    <p className="pt-2 text-amber-700 font-semibold">
                      Geçmiş veriler bulunduğu için kaynak silinmeyecek, arşivlenecek.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
                {errorMessage}
              </div>
            )}
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setDeletingResourceId(null)}
                disabled={isDeletingResource}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Vazgeç
              </button>
              <button
                onClick={() => void handleConfirmDeleteResource()}
                disabled={isLoadingDeletionPreview || isDeletingResource || !resourceDeletionPreview}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-xs"
              >
                {isDeletingResource ? 'Siliniyor...' : 'Kaynağı Sil'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Add / Edit Topic Modal */}
      {showTopicModal && activeRes && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  {editingTopic ? 'Konuyu Düzenle' : 'Yeni Konu / Ünite Ekle'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{activeRes.title}</p>
              </div>
              <button onClick={() => setShowTopicModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTopic} className="p-5 space-y-4">
              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
                  {errorMessage}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Konu Başlığı <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                  placeholder="Örn: Çarpanlar ve Katlar"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Başlangıç Sayfası</label>
                  <input
                    type="number"
                    min={activeRes.startPage}
                    max={activeRes.endPage}
                    value={topicStartPage}
                    onChange={(e) => setTopicStartPage(Number(e.target.value))}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bitiş Sayfası</label>
                  <input
                    type="number"
                    min={activeRes.startPage}
                    max={activeRes.endPage}
                    value={topicEndPage}
                    onChange={(e) => setTopicEndPage(Number(e.target.value))}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                * Kitabın genel sayfa aralığı: {activeRes.startPage} - {activeRes.endPage}
              </p>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowTopicModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs"
                >
                  {editingTopic ? 'Güncelle' : 'Konuyu Ekle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: Assign Resource to Students (Single or Batch) */}
      {isInstituteAdmin && showAssignModal && activeRes && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 max-h-[92vh] flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Kaynağı Öğrenciye Ata</h3>
                <p className="text-xs text-slate-500 mt-0.5">{activeRes.title} ({activeRes.publisher})</p>
              </div>
              <button disabled={isAssigning} onClick={() => setShowAssignModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 disabled:opacity-50 disabled:cursor-not-allowed">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <label className="block text-xs font-semibold">Atama hedefi
                <select value={assignmentTarget} disabled={isAssigning} onChange={(e) => {
                  setAssignmentTarget(e.target.value as typeof assignmentTarget); setSelectedStudentIds([]); setSelectedClassFilter('ALL');
                }} className="w-full border rounded-lg p-2 mt-1">
                  <option value="class">Sınıfın tamamı</option>
                  <option value="student">Sınıftaki tek öğrenci</option>
                  <option value="private">Özel öğrenci</option>
                </select>
              </label>
              {assignmentTarget !== 'private' && <label className="block text-xs font-semibold">Sınıf
                <select value={selectedClassFilter} disabled={isAssigning} onChange={(e) => {
                  setSelectedClassFilter(e.target.value); setSelectedStudentIds([]);
                }} className="w-full border rounded-lg p-2 mt-1">
                  <option value="ALL">Sınıf seçin</option>
                  {eligibleClasses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>}
              {assignmentTarget !== 'class' && <label className="block text-xs font-semibold">Öğrenci
                <select value={selectedStudentIds[0] || ''} disabled={isAssigning} onChange={(e) => setSelectedStudentIds(e.target.value ? [e.target.value] : [])} className="w-full border rounded-lg p-2 mt-1">
                  <option value="">Öğrenci seçin</option>
                  {eligibleStudents.map((sp) => <option key={sp.id} value={sp.id}>{users.find((user) => user.id === sp.userId)?.fullName}</option>)}
                </select>
              </label>}
              {assignmentTarget !== 'class' && <>
              {/* Scope & Topic Preset Selection */}
              <div className="p-4 bg-blue-50/50 rounded-xl border border-blue-100 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-900">
                    Öğrenciye Atanacak Sayfa Kapsamı
                  </label>

                </div>
                <p className="text-xs text-slate-600">Kaynağın sayfa aralığı: {activeResourcePageRange ? `${activeResourcePageRange.startPage} – ${activeResourcePageRange.endPage}` : 'Geçerli aralık tanımlı değil'}</p>
                <p className="text-[11px] text-slate-500">
                  {activeResourcePageRange?.source === 'resource' && 'Kaynak kaydındaki geçerli başlangıç ve bitiş sayfası kullanılıyor.'}
                  {activeResourcePageRange?.source === 'topics' && 'Kaynak aralığı geçersiz; tanımlı konuların en küçük ve en büyük sayfaları kullanılıyor.'}
                  {!activeResourcePageRange && 'No page numbers are stored for this resource. The scope will stay blank, but you can still assign it.'}
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500">Başlangıç Sayfası</span>
                    <input
                      type="number"
                      min={activeResourcePageRange?.startPage ?? 1}
                      max={activeResourcePageRange?.endPage ?? 1}
                      value={activeResourcePageRange?.startPage ?? ''}
                      readOnly
                      disabled={isAssigning}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500">Bitiş Sayfası</span>
                    <input
                      type="number"
                      min={activeResourcePageRange?.startPage ?? 1}
                      max={activeResourcePageRange?.endPage ?? 1}
                      value={activeResourcePageRange?.endPage ?? ''}
                      readOnly
                      disabled={isAssigning}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  * Seçilen öğrencilerin ilerlemesi yalnızca bu {(activeResourcePageRange ? activeResourcePageRange.endPage - activeResourcePageRange.startPage + 1 : 0)} sayfa üzerinden hesaplanacaktır.
                </p>
              </div>

              {/* Optional Target Date & Daily Question Target */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hedef Bitiş Tarihi <span className="text-slate-400 font-normal">(Opsiyonel)</span>
                  </label>
                  <input
                    type="date"
                    value={assignTargetDate}
                    disabled={isAssigning}
                    onChange={(e) => setAssignTargetDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Günlük Soru Hedefi <span className="text-slate-400 font-normal">(Opsiyonel)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={assignDailyTarget}
                    disabled={isAssigning}
                    onChange={(e) => setAssignDailyTarget(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Örn: 20"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Öğrenciye Not / Açıklama <span className="text-slate-400 font-normal">(Opsiyonel)</span>
                </label>
                <textarea
                  rows={2}
                  value={assignDescription}
                  disabled={isAssigning}
                  onChange={(e) => setAssignDescription(e.target.value)}
                  placeholder="Örn: Bu fasikülü dönem sonuna kadar tamamlamanı hedefliyoruz..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              </>}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isAssigning}
                  onClick={() => setShowAssignModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={
                    isAssigning
                    || (assignmentTarget === 'class' && (
                      !selectedClass
                      || selectedClassAlreadyAssigned
                    ))
                  }
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isAssigning
                    ? assignmentTarget === 'class' ? 'Sınıfa atanıyor...' : 'Öğrenciler atanıyor...'
                    : assignmentTarget === 'class'
                      ? selectedClassAlreadyAssigned
                        ? 'Atandı'
                        : selectedClass ? `${selectedClass.name} Sınıfına Ata` : 'Sınıf Seçin'
                      : `${selectedStudentIds.length} Öğrenciye Atamayı Tamamla`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: Edit Student Resource Scope Modal */}
      {isInstituteAdmin && editingStudentResource && activeRes && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Atanan Kapsamı Düzenle</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {users.find((u) => u.id === studentProfiles.find((s) => s.id === editingStudentResource.studentId)?.userId)?.fullName}
                </p>
              </div>
              <button onClick={() => setEditingStudentResource(null)} className="p-1.5 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditSr} className="p-5 space-y-4">
              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
                  {errorMessage}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Başlangıç Sayfası</label>
                  <input
                    type="number"
                    min={activeRes.startPage}
                    max={activeRes.endPage}
                    value={editSrStartPage}
                    onChange={(e) => setEditSrStartPage(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bitiş Sayfası</label>
                  <input
                    type="number"
                    min={activeRes.startPage}
                    max={activeRes.endPage}
                    value={editSrEndPage}
                    onChange={(e) => setEditSrEndPage(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hedef Tarih</label>
                  <input
                    type="date"
                    value={editSrTargetDate}
                    onChange={(e) => setEditSrTargetDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Günlük Soru Hedefi</label>
                  <input
                    type="number"
                    value={editSrDailyTarget}
                    onChange={(e) => setEditSrDailyTarget(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Örn: 25"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Not / Açıklama</label>
                <textarea
                  rows={2}
                  value={editSrDescription}
                  onChange={(e) => setEditSrDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingStudentResource(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs"
                >
                  Kapsamı Güncelle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
