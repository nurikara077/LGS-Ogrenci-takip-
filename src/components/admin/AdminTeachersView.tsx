import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { 
  Users, 
  Plus, 
  Search, 
  BookOpen, 
  Mail, 
  Phone, 
  GraduationCap, 
  CheckCircle2, 
  X, 
  Building2,
  ChevronRight,
  Copy,
  CheckCheck,
  KeyRound,
  Check,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { emailLocalPart } from '../../utils/accountUtils';
import { organizationIdsMatch } from '../../utils/organizationUtils';
import {Organization, User} from '../../types';

interface AdminTeachersViewProps {
  onSelectTeacher?: (teacherId: string) => void;
  onNavigateTab?: (tab: string) => void;
}

export function isUserInOrganization(user: User, currentUser: User, organizations: Organization[]): boolean {
  void organizations;
  // Legacy Supabase rows carry `org-1` or no organizationId at all for the
  // same Tarhan Koleji kurumu (the protected admin's own Kullanicilar row is
  // blank), so the canonical comparator is used instead of a strict `kurum-1`
  // equality that hid every teacher of the institution. A foreign tenant still
  // never matches.
  return organizationIdsMatch(user.organizationId, currentUser.organizationId);
}

export function teacherSaveButtonState(isSaving: boolean): {disabled: boolean; label: string} {
  return {
    disabled: isSaving,
    label: isSaving ? 'Kaydediliyor…' : 'Öğretmeni Kaydet',
  };
}

export function acquireTeacherSaveLock(lock: {current: boolean}): boolean {
  if (lock.current) return false;
  lock.current = true;
  return true;
}

export const AdminTeachersView: React.FC<AdminTeachersViewProps> = ({ onSelectTeacher, onNavigateTab }) => {
  const { 
    currentUser, 
    teacherProfiles, 
    archivedTeachers,
    users, 
    organizations,
    subjects, 
    classes, 
    teacherClassRelations, 
    studentProfiles,
    teacherStudentRelations,
    addTeacher,
    archiveTeacher,
    resetUserPassword,
    getLegacyPasswordTransitionSummary,
    refreshArchivedTeachers,
    reactivateTeacher,
    assignTeacherToClass,
    assignTeacherToStudent,
    unassignTeacherFromStudent,
    getTeacherStudents
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedTeacherForAssign, setSelectedTeacherForAssign] = useState<string | null>(null);
  const [assignClassId, setAssignClassId] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);
  const [showStudentAssignModal, setShowStudentAssignModal] = useState(false);
  const [assignStudentId, setAssignStudentId] = useState('');
  const isAssigningRef = useRef(false);
  const [openingAssignments, setOpeningAssignments] = useState<Record<string, 'class' | 'student'>>({});
  const [teacherListMode, setTeacherListMode] = useState<'active' | 'archived'>('active');
  const [reactivatingTeacherId, setReactivatingTeacherId] = useState<string | null>(null);
  const [archivedTeacherError, setArchivedTeacherError] = useState('');
  const [archivedTeacherOwnerId, setArchivedTeacherOwnerId] = useState<string | null>(null);
  const archivedTeacherOwnerKey = `${currentUser.id}:${currentUser.organizationId ?? ''}:${currentUser.role}`;

  // Form State
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [branch, setBranch] = useState('Matematik');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [formError, setFormError] = useState('');
  const [isSavingTeacher, setIsSavingTeacher] = useState(false);
  const isSavingTeacherRef = useRef(false);
  const [successToast, setSuccessToast] = useState('');
  const [createdAccountInfo, setCreatedAccountInfo] = useState<{
    name: string;
    email: string;
    initialPassword: string;
    isReset?: boolean;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [passwordResetError, setPasswordResetError] = useState('');
  const [legacyPasswordAccountCount, setLegacyPasswordAccountCount] = useState<number | null>(null);
  const [legacyPasswordSummaryLoading, setLegacyPasswordSummaryLoading] = useState(false);
  const [legacyPasswordSummaryError, setLegacyPasswordSummaryError] = useState('');
  const saveButton = teacherSaveButtonState(isSavingTeacher);

  const refreshLegacyPasswordSummary = useCallback(async () => {
    setLegacyPasswordSummaryLoading(true);
    setLegacyPasswordSummaryError('');
    try {
      setLegacyPasswordAccountCount(await getLegacyPasswordTransitionSummary());
    } catch (error: unknown) {
      setLegacyPasswordAccountCount(null);
      setLegacyPasswordSummaryError(error instanceof Error ? error.message : 'Geçiş özeti doğrulanamadı.');
    } finally {
      setLegacyPasswordSummaryLoading(false);
    }
  }, [getLegacyPasswordTransitionSummary]);

  useEffect(() => {
    let active = true;
    setArchivedTeacherOwnerId(null);
    setTeacherListMode('active');
    setArchivedTeacherError('');
    if (currentUser.role !== 'INSTITUTE_ADMIN') return () => { active = false; };
    void refreshArchivedTeachers().then(() => {
      if (active) setArchivedTeacherOwnerId(archivedTeacherOwnerKey);
    }).catch((error: unknown) => {
      if (active) {
        setArchivedTeacherError(error instanceof Error
          ? error.message
          : 'Arşivlenen öğretmenler okunamadı.');
      }
    });
    return () => { active = false; };
  }, [currentUser.id, currentUser.organizationId, currentUser.role]);

  useEffect(() => {
    if (currentUser.role === 'INSTITUTE_ADMIN') {
      void refreshLegacyPasswordSummary();
    }
  }, [currentUser.id, currentUser.role, refreshLegacyPasswordSummary]);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const predictedEmail = (firstName || lastName)
    ? `${emailLocalPart(`${firstName} ${lastName}`)}@tarhankoleji.k12.tr`
    : 'ad.soyad@tarhankoleji.k12.tr';

  const openAssignmentModal = (teacherId: string, type: 'class' | 'student') => {
    if (openingAssignments[teacherId]) return;
    setFormError('');
    setOpeningAssignments((previous) => ({...previous, [teacherId]: type}));

    // Yield one paint so the clicked action provides immediate feedback before
    // the modal is mounted.
    window.setTimeout(() => {
      setSelectedTeacherForAssign(teacherId);
      if (type === 'class') {
        const teacher = teacherProfiles.find((profile) => profile.id === teacherId);
        setAssignClassId(classes[0]?.id ?? '');
        setAssignSubjectId(teacher?.branchSubjectId ?? '');
        setShowAssignModal(true);
      } else {
        setAssignStudentId('');
        setShowStudentAssignModal(true);
      }
      setOpeningAssignments((previous) => {
        const next = {...previous};
        delete next[teacherId];
        return next;
      });
    }, 0);
  };

  // Kurum öğretmenleri
  const institutionTeachers = useMemo(() => teacherProfiles.filter((tp) => {
    const u = users.find((user) => user.id === tp.userId);
    if (!u) return false;
    return u.role === 'TEACHER' && u.isActive !== false && isUserInOrganization(u, currentUser, organizations);
  }), [currentUser, organizations, teacherProfiles, users]);

  const teacherStudentCounts = useMemo(() => new Map(
    institutionTeachers.map((teacher) => {
      const user = users.find((candidate) => candidate.id === teacher.userId);
      return [teacher.id, user ? getTeacherStudents(user.id).length : 0] as const;
    }),
  ), [getTeacherStudents, institutionTeachers, users]);

  const filteredTeachers = institutionTeachers.filter((tp) => {
    const u = users.find((user) => user.id === tp.userId);
    if (!u) return false;

    const matchesSearch = 
      u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (tp.branch && tp.branch.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (selectedBranchFilter !== 'ALL') {
      const sub = subjects.find((s) => s.id === tp.branchSubjectId);
      if (sub?.name !== selectedBranchFilter && tp.branch !== selectedBranchFilter) {
        return false;
      }
    }

    return true;
  });

  const visibleArchivedTeachers = archivedTeacherOwnerId === archivedTeacherOwnerKey ? archivedTeachers : [];
  const filteredArchivedTeachers = visibleArchivedTeachers.filter((teacher) =>
    `${teacher.fullName} ${teacher.email} ${subjects.find((subject) => subject.id === teacher.branchSubjectId)?.name ?? ''}`
      .toLocaleLowerCase('tr')
      .includes(searchQuery.toLocaleLowerCase('tr'))
    && (selectedBranchFilter === 'ALL'
      || subjects.find((subject) => subject.id === teacher.branchSubjectId)?.name === selectedBranchFilter)
  );

  const handleReactivateTeacher = async (teacherId: string) => {
    setArchivedTeacherError('');
    setReactivatingTeacherId(teacherId);
    try {
      await reactivateTeacher(teacherId);
      setTeacherListMode('active');
      setSuccessToast('Öğretmen yeniden aktifleştirildi. Sınıf atamaları yeniden yapılmalıdır.');
      setTimeout(() => setSuccessToast(''), 5000);
    } catch (error: unknown) {
      setArchivedTeacherError(error instanceof Error
        ? error.message
        : 'Öğretmen yeniden aktifleştirilemedi.');
    } finally {
      setReactivatingTeacherId(null);
    }
  };

  const handleResetPassword = async (userId: string, fullName: string, emailAddress: string) => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') return;
    setPasswordResetError('');
    setResettingUserId(userId);
    try {
      const temporaryPassword = await resetUserPassword(userId);
      void refreshLegacyPasswordSummary();
      setCreatedAccountInfo({
        name: fullName,
        email: emailAddress,
        initialPassword: temporaryPassword,
        isReset: true,
      });
    } catch (error: unknown) {
      setPasswordResetError(error instanceof Error ? error.message : 'Öğretmen parolası sıfırlanamadı.');
    } finally {
      setResettingUserId(null);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!firstName.trim() || !lastName.trim()) {
      setFormError('Lütfen ad ve soyad alanlarını doldurun.');
      return;
    }
    if (!branch.trim()) {
      setFormError('Lütfen bir branş belirleyin.');
      return;
    }

    if (!acquireTeacherSaveLock(isSavingTeacherRef)) return;
    setIsSavingTeacher(true);
    try {
      const created = await addTeacher({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        branch: branch.trim(),
        status,
        phone: phone.trim() || undefined,
      });

      setShowAddModal(false);
      setFirstName('');
      setLastName('');
      setPhone('');
      setStatus('ACTIVE');
      setCreatedAccountInfo({
        name: `${firstName.trim()} ${lastName.trim()}`,
        email: created.generatedEmail || '',
        initialPassword: created.initialPassword,
      });
      setSuccessToast(`Öğretmen oluşturuldu. E-posta: ${created.generatedEmail || ''}`);
      setTimeout(() => setSuccessToast(''), 6000);
    } catch (err: any) {
      setFormError(err.message || 'Öğretmen eklenirken bir hata oluştu.');
    } finally {
      isSavingTeacherRef.current = false;
      setIsSavingTeacher(false);
    }
  };

  const handleArchiveTeacher = async (teacherId: string, teacherName: string) => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') return;
    if (!window.confirm(`${teacherName} adlı öğretmeni silmek istediğinize emin misiniz?`)) return;

    setFormError('');
    try {
      await archiveTeacher(teacherId);
      setSuccessToast('Öğretmen arşivlendi.');
      setTimeout(() => setSuccessToast(''), 4000);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Öğretmen silinirken bir hata oluştu.');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAssigningRef.current || !selectedTeacherForAssign) return;
    setFormError('');
    const selectedTeacher = teacherProfiles.find((teacher) => teacher.id === selectedTeacherForAssign);
    if (!selectedTeacher?.branchSubjectId) {
      setFormError('Seçilen öğretmenin geçerli bir branş profili bulunamadı.');
      return;
    }
    if (assignSubjectId !== selectedTeacher.branchSubjectId) {
      setFormError('Öğretmen yalnızca kendi profilindeki branşa atanabilir.');
      return;
    }
    if (!classes.some((classItem) => classItem.id === assignClassId) || !subjects.some((subject) => subject.id === assignSubjectId)) {
      setFormError('Atama için geçerli bir şube ve ders seçin.');
      return;
    }

    isAssigningRef.current = true;
    setIsAssigning(true);
    try {
      await assignTeacherToClass(selectedTeacherForAssign, assignClassId, assignSubjectId);
      setShowAssignModal(false);
      setSelectedTeacherForAssign(null);
      setSuccessToast('Öğretmen başarıyla sınıfa atandı!');
      setTimeout(() => setSuccessToast(''), 4000);
    } catch (err: any) {
      setFormError(err.message || 'Atama sırasında bir hata oluştu.');
    } finally {
      isAssigningRef.current = false;
      setIsAssigning(false);
    }
  };

  const assignedPrivateStudents = selectedTeacherForAssign
    ? teacherStudentRelations.filter((relation) =>
      relation.teacherId === selectedTeacherForAssign
      && relation.relationType === 'PRIVATE_TUTOR'
      && relation.isActive !== false
    )
    : [];
  const independentStudents = studentProfiles.filter((profile) =>
    !profile.classId && organizationIdsMatch(profile.organizationId, currentUser.organizationId)
  );

  const handleStudentAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeacherForAssign || !assignStudentId || isAssigning) return;
    setFormError('');
    setIsAssigning(true);
    try {
      await assignTeacherToStudent(selectedTeacherForAssign, assignStudentId);
      setAssignStudentId('');
    } catch (err: any) {
      setFormError(err.message || 'Öğrenci ataması sırasında hata oluştu.');
    } finally {
      setIsAssigning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {successToast && (
        <div className="fixed bottom-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span className="text-sm font-medium">{successToast}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <Users className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Öğretmenler</h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Kurum bünyesindeki branş öğretmenlerini yönetin, yeni öğretmen ekleyin ve sınıf atamalarını düzenleyin.
          </p>
        </div>

        <button
          onClick={() => {
            setFormError('');
            setShowAddModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold rounded-xl shadow-xs transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Öğretmen Ekle</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Toplam Öğretmen</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{institutionTeachers.length}</div>
          <p className="text-xs text-slate-500 mt-1">Kurumda kayıtlı branş eğiticisi</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Aktif Branşlar</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {new Set(institutionTeachers.map((tp) => tp.branch || tp.branchSubjectId)).size}
          </div>
          <p className="text-xs text-slate-500 mt-1">Farklı uzmanlık alanı</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Sınıf Eşleşmeleri</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{teacherClassRelations.length}</div>
          <p className="text-xs text-slate-500 mt-1">Öğretmen-şube ataması</p>
        </div>
      </div>

      {currentUser.role === 'INSTITUTE_ADMIN' && (
        <section
          aria-label="Ortak parola geçiş özeti"
          className="bg-amber-50 p-5 rounded-2xl border border-amber-200 shadow-xs"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-amber-950">Ortak başlangıç parolasını kullanan hesaplar</h2>
              <p className="mt-1 text-xs text-amber-800">Öğrenci ve öğretmen hesaplarının sayısı; kişisel bilgiler gösterilmez.</p>
              <div className="mt-2 text-2xl font-bold text-amber-950" aria-live="polite">
                {legacyPasswordSummaryLoading ? '…' : legacyPasswordAccountCount ?? '—'}
              </div>
              {legacyPasswordSummaryError && (
                <p className="mt-1 text-xs text-rose-700">Veri doğrulanamadı: {legacyPasswordSummaryError}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void refreshLegacyPasswordSummary()}
              disabled={legacyPasswordSummaryLoading}
              className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 disabled:opacity-50"
            >
              {legacyPasswordSummaryLoading ? 'Yükleniyor…' : 'Yenile'}
            </button>
          </div>
        </section>
      )}

      {currentUser.role === 'INSTITUTE_ADMIN' && (
        <div className="flex gap-2" role="tablist" aria-label="Öğretmen listesi">
          <button
            type="button"
            role="tab"
            aria-selected={teacherListMode === 'active'}
            onClick={() => setTeacherListMode('active')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border ${
              teacherListMode === 'active'
                ? 'bg-purple-600 text-white border-purple-600'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Aktif Öğretmenler
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={teacherListMode === 'archived'}
            onClick={() => setTeacherListMode('archived')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold border ${
              teacherListMode === 'archived'
                ? 'bg-purple-600 text-white border-purple-600'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Arşivlenen Öğretmenler ({visibleArchivedTeachers.length})
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Öğretmen adı, e-posta veya branş ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9.5 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs text-slate-500 font-medium">Branş:</span>
          <select
            value={selectedBranchFilter}
            onChange={(e) => setSelectedBranchFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="ALL">Tüm Branşlar</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.name}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {archivedTeacherError && teacherListMode === 'archived' && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700">
          {archivedTeacherError}
        </div>
      )}
      {passwordResetError && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700">
          {passwordResetError}
        </div>
      )}

      {/* Teachers Table / Grid */}
      {teacherListMode === 'active' || currentUser.role !== 'INSTITUTE_ADMIN' ? (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {filteredTeachers.length === 0 ? (
          <div className="py-8 text-center text-slate-500 text-xs">
            Aranan kriterlere uygun öğretmen bulunamadı.
          </div>
        ) : (
          <>
            {/* Mobile card view (< sm) */}
            <div className="sm:hidden divide-y divide-slate-100">
              {filteredTeachers.map((tp) => {
                const user = users.find((u) => u.id === tp.userId);
                if (!user) return null;

                const assignedClassRelations = teacherClassRelations.filter((tcr) => tcr.teacherId === tp.id);
                const assignedClasses = classes.filter((c) =>
                  assignedClassRelations.some((tcr) => tcr.classId === c.id)
                );
                const studentCount = teacherStudentCounts.get(tp.id) ?? 0;
                const subject = subjects.find((s) => s.id === tp.branchSubjectId);
                const branchName = tp.branch || subject?.name || 'Branş Belirtilmemiş';

                return (
                  <div key={tp.id} className="p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={user.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                        alt={user.fullName}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900 text-sm truncate">{user.fullName}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 truncate">
                          <Mail className="w-3 h-3 shrink-0" />
                          <span className="truncate">{user.email}</span>
                        </div>
                      </div>
                      <span className={`shrink-0 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                        user.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {user.isActive ? 'Aktif' : 'Pasif'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                        {branchName}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {studentCount} öğrenci
                      </span>
                    </div>

                    {assignedClasses.length === 0 ? (
                      <span className="text-xs text-slate-400 italic">Şube atanmadı</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {assignedClasses.map((c) => (
                          <span key={c.id} className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                            {c.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openAssignmentModal(tp.id, 'class')}
                        disabled={openingAssignments[tp.id] === 'class'}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold text-purple-700 hover:bg-purple-50 border border-purple-200 transition-colors"
                      >
                        {openingAssignments[tp.id] === 'class'
                          ? <Loader2 className="w-3 h-3 animate-spin" />
                          : <Plus className="w-3 h-3" />}
                        <span>{openingAssignments[tp.id] === 'class' ? 'Açılıyor...' : 'Şube Ata'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAssignmentModal(tp.id, 'student')}
                        disabled={openingAssignments[tp.id] === 'student'}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-50 border border-blue-200 transition-colors"
                      >
                        {openingAssignments[tp.id] === 'student'
                          ? <Loader2 className="w-3 h-3 animate-spin" />
                          : <Users className="w-3 h-3" />}
                        <span>{openingAssignments[tp.id] === 'student' ? 'Açılıyor...' : 'Öğrenci Ata'}</span>
                      </button>
                      {currentUser.role === 'INSTITUTE_ADMIN' && (
                        <button
                          type="button"
                          disabled={resettingUserId === user.id || !user.isActive}
                          onClick={() => void handleResetPassword(user.id, user.fullName, user.email)}
                          className="col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50 border border-amber-200 transition-colors"
                        >
                          {resettingUserId === user.id
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <KeyRound className="w-3 h-3" />}
                          <span>{resettingUserId === user.id ? 'Sıfırlanıyor...' : 'Parolayı Sıfırla'}</span>
                        </button>
                      )}
                      {currentUser.role === 'INSTITUTE_ADMIN' && (
                        <button
                          type="button"
                          onClick={() => void handleArchiveTeacher(tp.id, user.fullName)}
                          className="col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 transition-colors"
                        >
                          <X className="w-3 h-3" />
                          Sil
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop table view (sm and up) */}
            <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Öğretmen</th>
                <th className="py-3.5 px-4">Branş</th>
                <th className="py-3.5 px-4">Atandığı Şubeler</th>
                <th className="py-3.5 px-4">Öğrenci Sayısı</th>
                <th className="py-3.5 px-4">Durum</th>
                <th className="py-3.5 px-4 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTeachers.map((tp) => {
                  const user = users.find((u) => u.id === tp.userId);
                  if (!user) return null;

                  const assignedClassRelations = teacherClassRelations.filter((tcr) => tcr.teacherId === tp.id);
                  const assignedClasses = classes.filter((c) => 
                    assignedClassRelations.some((tcr) => tcr.classId === c.id)
                  );
                  const studentCount = teacherStudentCounts.get(tp.id) ?? 0;
                  const subject = subjects.find((s) => s.id === tp.branchSubjectId);
                  const branchName = tp.branch || subject?.name || 'Branş Belirtilmemiş';

                  return (
                    <tr key={tp.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={user.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                            alt={user.fullName}
                            className="w-9 h-9 rounded-full object-cover border border-slate-200"
                          />
                          <div>
                            <div className="font-semibold text-slate-900">{user.fullName}</div>
                            <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                              <Mail className="w-3 h-3" />
                              <span>{user.email}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                          {branchName}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {assignedClasses.length === 0 ? (
                          <span className="text-xs text-slate-400 italic">Şube atanmadı</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {assignedClasses.map((c) => (
                              <span key={c.id} className="px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                {c.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-700">
                        {studentCount} öğrenci
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          user.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}>
                          {user.isActive ? 'Aktif' : 'Pasif'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openAssignmentModal(tp.id, 'class')}
                          disabled={openingAssignments[tp.id] === 'class'}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-purple-700 hover:bg-purple-50 border border-purple-200 transition-colors"
                        >
                          {openingAssignments[tp.id] === 'class'
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <Plus className="w-3 h-3" />}
                          <span>{openingAssignments[tp.id] === 'class' ? 'Açılıyor...' : 'Şube Ata'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openAssignmentModal(tp.id, 'student')}
                          disabled={openingAssignments[tp.id] === 'student'}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-700 hover:bg-blue-50 border border-blue-200 transition-colors"
                        >
                          {openingAssignments[tp.id] === 'student'
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <Users className="w-3 h-3" />}
                          <span>{openingAssignments[tp.id] === 'student' ? 'Açılıyor...' : 'Öğrenci Ata'}</span>
                        </button>
                        {currentUser.role === 'INSTITUTE_ADMIN' && (
                          <button
                            type="button"
                            disabled={resettingUserId === user.id || !user.isActive}
                            onClick={() => void handleResetPassword(user.id, user.fullName, user.email)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 ml-1 rounded-lg text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50 border border-amber-200 transition-colors"
                          >
                            {resettingUserId === user.id
                              ? <Loader2 className="w-3 h-3 animate-spin" />
                              : <KeyRound className="w-3 h-3" />}
                            <span>{resettingUserId === user.id ? 'Sıfırlanıyor...' : 'Parolayı Sıfırla'}</span>
                          </button>
                        )}
                        {currentUser.role === 'INSTITUTE_ADMIN' && (
                          <button
                            type="button"
                            onClick={() => void handleArchiveTeacher(tp.id, user.fullName)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 ml-1 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 transition-colors"
                          >
                            <X className="w-3 h-3" />
                            Sil
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
            </div>
          </>
        )}
      </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {filteredArchivedTeachers.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-xs">
              Arşivlenen öğretmen bulunamadı.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredArchivedTeachers.map((teacher) => (
                <li key={teacher.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{teacher.fullName}</div>
                    <div className="text-xs text-slate-500">{teacher.email}</div>
                    <div className="mt-1 text-xs text-purple-700">
                      {subjects.find((subject) => subject.id === teacher.branchSubjectId)?.name ?? 'Branş belirtilmemiş'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={reactivatingTeacherId === teacher.id}
                    onClick={() => void handleReactivateTeacher(teacher.id)}
                    className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 disabled:opacity-60"
                  >
                    {reactivatingTeacherId === teacher.id
                      ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      : <RotateCcw className="w-3.5 h-3.5" />}
                    Yeniden Aktifleştir
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Modal: Yeni Öğretmen Ekle */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-purple-600" />
                <h3 className="text-base font-bold text-slate-900">Yeni Öğretmen Oluştur</h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                disabled={isSavingTeacher}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ad *</label>
                  <input
                    type="text"
                    required
                    disabled={isSavingTeacher}
                    placeholder="Örn: Serdar"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Soyad *</label>
                  <input
                    type="text"
                    required
                    disabled={isSavingTeacher}
                    placeholder="Örn: Yılmaz"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kurumsal E-posta (Otomatik Oluşturulur)</label>
                <div className="w-full px-3 py-2.5 bg-purple-50/50 border border-purple-200 rounded-xl text-xs font-mono text-purple-900 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-purple-500" />
                    <span>{predictedEmail}</span>
                  </div>
                  <span className="text-[10px] bg-purple-200 text-purple-800 px-2 py-0.5 rounded font-sans font-medium">Otomatik</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Ad ve soyad üzerinden @tarhankoleji.k12.tr uzantılı olarak otomatik tanımlanır.</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Branş *</label>
                <select
                  value={branch}
                  disabled={saveButton.disabled}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                  <option value="Matematik">Matematik</option>
                  <option value="Türkçe">Türkçe</option>
                  <option value="Fen Bilimleri">Fen Bilimleri</option>
                  <option value="Sosyal Bilgiler">Sosyal Bilgiler</option>
                  <option value="İngilizce">İngilizce</option>
                  <option value="Din Kültürü">Din Kültürü</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Telefon</label>
                  <input
                    type="text"
                    placeholder="0555 123 4567"
                    value={phone}
                    disabled={isSavingTeacher}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hesap Durumu</label>
                  <select
                    value={status}
                    disabled={isSavingTeacher}
                    onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="ACTIVE">Aktif</option>
                    <option value="INACTIVE">Pasif</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  disabled={isSavingTeacher}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSavingTeacher}
                  className="px-4 py-2 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white rounded-xl shadow-xs transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {saveButton.label}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Şube Ata */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl border border-slate-200 p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Öğretmeni Şubeye Ata</h3>
              <button
                onClick={() => setShowAssignModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="mt-4 space-y-3.5">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Şube Seçin</label>
                <select
                  value={assignClassId}
                  onChange={(e) => setAssignClassId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.academicYear})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ders / Branş</label>
                <select
                  value={assignSubjectId}
                  disabled={isAssigning}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {(() => {
                    const subject = subjects.find((item) => item.id === assignSubjectId);
                    return subject
                      ? <option value={subject.id}>{subject.name}</option>
                      : <option value="">Branş bulunamadı</option>;
                  })()}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={isAssigning}
                  className="px-4 py-2 text-xs font-semibold bg-purple-600 hover:bg-purple-700 text-white rounded-xl shadow-xs transition-colors"
                >
                  {isAssigning ? 'Atanıyor...' : 'Atamayı Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Bireysel Öğrenci Ata */}
      {showStudentAssignModal && selectedTeacherForAssign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Bireysel Öğrenciler</h3>
              <button type="button" onClick={() => setShowStudentAssignModal(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            {formError && <div className="mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">{formError}</div>}
            <div className="mt-4 space-y-3">
              <form onSubmit={handleStudentAssignSubmit} className="flex gap-2">
                <select
                  value={assignStudentId}
                  onChange={(event) => setAssignStudentId(event.target.value)}
                  className="min-w-0 flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                >
                  <option value="">Bireysel öğrenci seçin</option>
                  {independentStudents
                    .filter((student) => !assignedPrivateStudents.some((relation) => relation.studentId === student.id))
                    .map((student) => {
                      const user = users.find((item) => item.id === student.userId);
                      return <option key={student.id} value={student.id}>{user?.fullName || student.id}</option>;
                    })}
                </select>
                <button type="submit" disabled={!assignStudentId || isAssigning} className="px-3 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold disabled:opacity-50">
                  Ata
                </button>
              </form>
              <div className="space-y-2">
                {assignedPrivateStudents.length === 0
                  ? <p className="text-xs text-slate-500">Henüz bireysel öğrenci atanmadı.</p>
                  : assignedPrivateStudents.map((relation) => {
                    const student = studentProfiles.find((profile) => profile.id === relation.studentId);
                    const user = student ? users.find((item) => item.id === student.userId) : undefined;
                    return (
                      <div key={relation.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2">
                        <span className="text-sm text-slate-700">{user?.fullName || relation.studentId}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await unassignTeacherFromStudent(relation.id);
                            } catch (err: any) {
                              setFormError(err.message || 'Atama kaldırılamadı.');
                            }
                          }}
                          className="text-xs font-semibold text-rose-600 hover:text-rose-700"
                        >
                          Kaldır
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Öğretmen Hesap Bilgileri (E-posta ve Başlangıç Şifresi) */}
      {createdAccountInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 text-purple-600 flex items-center justify-center">
                <Check className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {createdAccountInfo.isReset ? 'Öğretmen Parolası Sıfırlandı' : 'Öğretmen Başarıyla Oluşturuldu'}
                </h3>
                <p className="text-xs text-slate-500">
                  {createdAccountInfo.isReset
                    ? `${createdAccountInfo.name} için yeni geçici parola oluşturuldu.`
                    : `${createdAccountInfo.name} kuruma eklendi.`}
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
              <div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Otomatik Oluşturulan E-posta
                </div>
                <div className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-900">
                  <span className="select-all font-mono text-xs">{createdAccountInfo.email}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(createdAccountInfo.email, 'email')}
                    className="text-slate-400 hover:text-purple-600 p-1"
                    title="E-postayı Kopyala"
                  >
                    {copiedField === 'email' ? <CheckCheck className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  {createdAccountInfo.isReset ? 'Geçici Parola' : 'Başlangıç Şifresi'}
                </div>
                <div className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-900">
                  <span className="select-all font-mono text-xs">{createdAccountInfo.initialPassword}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(createdAccountInfo.initialPassword, 'password')}
                    className="text-slate-400 hover:text-purple-600 p-1"
                    title="Şifreyi Kopyala"
                  >
                    {copiedField === 'password' ? <CheckCheck className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3.5 py-2.5 rounded-xl flex items-start gap-2">
              <KeyRound className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="leading-snug">
                İlk girişte öğretmenden parolasını değiştirmesi istenecektir.
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setCreatedAccountInfo(null)}
                className="w-full sm:w-auto px-5 py-2 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-xs transition-colors"
              >
                Bilgileri Kaydettim, Kapat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
