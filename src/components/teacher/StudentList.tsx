import React, { useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { 
  Users, 
  Search, 
  Filter, 
  Plus, 
  ChevronRight, 
  Phone, 
  Check, 
  X,
  GraduationCap,
  Copy,
  CheckCheck,
  KeyRound,
  Edit2,
  Loader2,
} from 'lucide-react';

interface StudentListProps {
  onSelectStudent: (studentId: string) => void;
}

export const StudentList: React.FC<StudentListProps> = ({ onSelectStudent }) => {
  const { 
    currentUser,
    studentProfiles, 
    users, 
    classes, 
    addStudent,
    updateStudentProfile,
    getTeacherStudents,
    getTeacherClasses
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSchoolNumber, setEditingSchoolNumber] = useState<{studentId: string; studentName: string} | null>(null);
  const [schoolNumberDraft, setSchoolNumberDraft] = useState('');
  const [schoolNumberError, setSchoolNumberError] = useState('');
  const [isSavingSchoolNumber, setIsSavingSchoolNumber] = useState(false);

  // Form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [isIndependent, setIsIndependent] = useState(false);
  const [classId, setClassId] = useState('class-8a');
  const [studentNumber, setStudentNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const [successToast, setSuccessToast] = useState('');
  const [createdAccountInfo, setCreatedAccountInfo] = useState<{
    name: string;
    email: string;
    initialPassword: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Scoped students & classes based on user role
  const accessibleStudents = currentUser.role === 'TEACHER' 
    ? getTeacherStudents(currentUser.id) 
    : studentProfiles;

  const availableClasses = currentUser.role === 'TEACHER'
    ? getTeacherClasses(currentUser.id)
    : classes;

  // Filtering
  const filteredStudents = accessibleStudents.filter((student) => {
    const user = users.find((u) => u.id === student.userId);
    if (!user || user.isActive === false) return false;

    const matchesSearch = 
      user.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (student.studentNumber && student.studentNumber.includes(searchQuery));

    if (!matchesSearch) return false;

    if (selectedClassFilter === 'INDEPENDENT') {
      return !student.classId;
    }
    if (selectedClassFilter !== 'ALL') {
      return student.classId === selectedClassFilter;
    }

    return true;
  });

  const isTeacher = currentUser.role === 'TEACHER';
  const canEditSchoolNumbers = currentUser.role === 'INSTITUTE_ADMIN';

  const openSchoolNumberEditor = (studentId: string, studentName: string, studentNumber?: string) => {
    setEditingSchoolNumber({studentId, studentName});
    setSchoolNumberDraft(studentNumber || '');
    setSchoolNumberError('');
  };

  const handleSchoolNumberSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingSchoolNumber || isSavingSchoolNumber) return;

    const studentNumberValue = schoolNumberDraft.trim();
    if (studentNumberValue.length > 50) {
      setSchoolNumberError('Okul numarası en fazla 50 karakter olabilir.');
      return;
    }

    setIsSavingSchoolNumber(true);
    setSchoolNumberError('');
    try {
      await updateStudentProfile(editingSchoolNumber.studentId, {studentNumber: studentNumberValue});
      setEditingSchoolNumber(null);
      setSuccessToast('Okul numarası kaydedildi.');
    } catch (error: unknown) {
      setSchoolNumberError(error instanceof Error ? error.message : 'Okul numarası kaydedilemedi.');
    } finally {
      setIsSavingSchoolNumber(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    setFormError('');

    if (!fullName.trim() || fullName.trim().length < 3) {
      setFormError('Öğrenci adı soyadı en az 3 karakter olmalıdır.');
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      const created = await addStudent({
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
        parentPhone: parentPhone.trim() || undefined,
        classId: isIndependent ? undefined : classId,
        studentNumber: studentNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        isIndependent,
      });

      setShowAddModal(false);
      setFullName('');
      setPhone('');
      setParentPhone('');
      setStudentNumber('');
      setNotes('');
      setCreatedAccountInfo({
        name: fullName.trim(),
        email: created.generatedEmail || '',
        initialPassword: created.initialPassword ?? '',
      });
    } catch (err: any) {
      setFormError(err.message || 'Öğrenci eklenirken bir hata oluştu.');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Success Toast */}
      {successToast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center justify-between text-sm shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{successToast}</span>
          </div>
          <button onClick={() => setSuccessToast('')} className="text-emerald-600 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header & Controls */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Öğrenci Yönetimi</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Takip ettiğiniz kurum sınıfları ve bireysel özel ders öğrencileri
            </p>
          </div>

          {!isTeacher && <button
            onClick={() => {
              // Teachers can only add individual/private students (institution-class students remain admin-only)
              if (isTeacher) setIsIndependent(true);
              setShowAddModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            Yeni Öğrenci Ekle
          </button>}
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Öğrenci adı, soyadı veya numarası ara..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
            <select
              value={selectedClassFilter}
              onChange={(e) => setSelectedClassFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">Tüm Sınıflar & Özel Ders</option>
              {availableClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} Sınıfı
                </option>
              ))}
              <option value="INDEPENDENT">Bireysel Özel Ders</option>
            </select>
          </div>
        </div>
      </div>

      {/* Student Cards / Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-800">Öğrenci Bulunamadı</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              Arama kriterinize uygun öğrenci yok. Filtreleri temizleyebilir veya yeni bir öğrenci ekleyebilirsiniz.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedClassFilter('ALL');
              }}
              className="mt-4 px-4 py-2 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
            >
              Filtreleri Sıfırla
            </button>
          </div>
        ) : (
          <>
            {/* Mobile card view (< sm) */}
            <div className="sm:hidden divide-y divide-slate-100">
              {filteredStudents.map((student) => {
                const user = users.find((u) => u.id === student.userId);
                const studentClass = classes.find((c) => c.id === student.classId);

                return (
                  <div
                    key={student.id}
                    className="p-4 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={user?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                        alt={user?.fullName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <button type="button" onClick={() => onSelectStudent(student.id)} className="font-semibold text-slate-900 text-sm truncate hover:text-blue-700 text-left">{user?.fullName}</button>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span>No: {student.studentNumber || '—'}</span>
                          {canEditSchoolNumbers && (
                            <button
                              type="button"
                              onClick={() => openSchoolNumberEditor(student.id, user?.fullName || 'Öğrenci', student.studentNumber)}
                              aria-label={`${user?.fullName || 'Öğrenci'} okul numarasını düzenle`}
                              title="Okul numarasını düzenle"
                              className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {studentClass ? (
                        <span className="inline-flex shrink-0 items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          <GraduationCap className="w-3 h-3" />
                          {studentClass.name}
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          Özel Ders
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => onSelectStudent(student.id)}
                        className="w-full px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1"
                      >
                        Detay
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop table view (sm and up) */}
            <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                  <th className="py-3.5 px-6">Öğrenci</th>
                  <th className="py-3.5 px-4">Sınıf / Tür</th>
                  <th className="py-3.5 px-6 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((student) => {
                  const user = users.find((u) => u.id === student.userId);
                  const studentClass = classes.find((c) => c.id === student.classId);

                  return (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-50/60 transition-colors group"
                    >
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <img
                            src={user?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                            alt={user?.fullName}
                            className="w-10 h-10 rounded-full object-cover border border-slate-200"
                          />
                          <div>
                            <button type="button" onClick={() => onSelectStudent(student.id)} className="font-semibold text-slate-900 text-sm hover:text-blue-700 text-left">{user?.fullName}</button>
                            <div className="flex items-center gap-2 text-xs text-slate-500">
                              <span>No: {student.studentNumber || '—'}</span>
                              {canEditSchoolNumbers && (
                                <button
                                  type="button"
                                  onClick={() => openSchoolNumberEditor(student.id, user?.fullName || 'Öğrenci', student.studentNumber)}
                                  aria-label={`${user?.fullName || 'Öğrenci'} okul numarasını düzenle`}
                                  title="Okul numarasını düzenle"
                                  className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-700"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        {studentClass ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            <GraduationCap className="w-3.5 h-3.5" />
                            {studentClass.name} Sınıfı
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            Bireysel Özel Ders
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => onSelectStudent(student.id)}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1"
                        >
                          Detay
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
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

      {editingSchoolNumber && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSchoolNumberSave}
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-school-number-title"
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="student-school-number-title" className="text-lg font-bold text-slate-900">Okul Numarası</h2>
                <p className="mt-1 text-sm text-slate-600">{editingSchoolNumber.studentName}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSchoolNumber(null)}
                aria-label="Düzenlemeyi kapat"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {schoolNumberError && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {schoolNumberError}
              </p>
            )}

            <label className="block text-sm font-medium text-slate-700">
              Okul Numarası
              <input
                autoFocus
                type="text"
                maxLength={50}
                value={schoolNumberDraft}
                onChange={(event) => setSchoolNumberDraft(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSchoolNumber(null)}
                disabled={isSavingSchoolNumber}
                className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                İptal
              </button>
              <button
                type="submit"
                disabled={isSavingSchoolNumber}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-400"
              >
                {isSavingSchoolNumber && <Loader2 className="h-4 w-4 animate-spin" />}
                {isSavingSchoolNumber ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add New Student Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg max-h-[90vh] rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Yeni Öğrenci Ekle</h3>
                <p className="text-xs text-slate-500 mt-0.5">Kurum sınıfına veya özel ders listenize bağlayın</p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-5 space-y-4 overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {formError}
                </div>
              )}

              {/* Student Type Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Öğrenci Tipi</label>
                {isTeacher ? (
                  // Teachers may only add individual/private students.
                  // Institutional class students remain an admin-only operation.
                  <div className="py-2 px-3 text-xs font-semibold rounded-xl border border-amber-500 bg-amber-50 text-amber-700">
                    Bireysel Özel Ders / Özel Öğrenci
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setIsIndependent(false)}
                      className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all ${
                        !isIndependent
                          ? 'bg-blue-50 border-blue-500 text-blue-700 shadow-2xs'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Kurum Sınıfı Öğrencisi
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsIndependent(true)}
                      className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all ${
                        isIndependent
                          ? 'bg-amber-50 border-amber-500 text-amber-700 shadow-2xs'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Bireysel Özel Ders
                    </button>
                  </div>
                )}
              </div>

              {/* Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ad Soyad <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Örn: Mehmet Demir"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Class picker if not independent */}
                {!isIndependent ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Sınıf</label>
                    <select
                      value={classId}
                      onChange={(e) => setClassId(e.target.value)}
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {availableClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Öğrenci Kodu</label>
                    <input
                      type="text"
                      value={studentNumber}
                      onChange={(e) => setStudentNumber(e.target.value)}
                      placeholder="Örn: ÖZEL-02"
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}

                {/* Phone */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Telefon (Opsiyonel)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05xx xxx xx xx"
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Veli Telefonu (Opsiyonel)</label>
                <input
                  type="tel"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="05xx xxx xx xx"
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Öğretmen Notu</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Hedef sınav, eksik konular, çalışma alışkanlıkları vb."
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Actions */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed rounded-xl shadow-xs transition-colors"
                >
                  {isSubmitting ? 'Kaydediliyor...' : 'Öğrenciyi Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Öğrenci Hesap Bilgileri (E-posta ve Başlangıç Şifresi) */}
      {createdAccountInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                <Check className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Öğrenci Başarıyla Oluşturuldu</h3>
                <p className="text-xs text-slate-500">{createdAccountInfo.name} sisteme kaydedildi.</p>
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
                    className="text-slate-400 hover:text-blue-600 p-1"
                    title="E-postayı Kopyala"
                  >
                    {copiedField === 'email' ? <CheckCheck className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Başlangıç Şifresi
                </div>
                <div className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-900">
                  <span className="select-all break-all font-mono text-xs">{createdAccountInfo.initialPassword || "Parola alınamadı. Kademe yönetiminden sıfırlayın."}</span>
                  <button
                    type="button"
                    disabled={!createdAccountInfo.initialPassword}
                    onClick={() => copyToClipboard(createdAccountInfo.initialPassword, 'password')}
                    className="text-slate-400 hover:text-blue-600 p-1"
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
                Geçici parola yalnızca bu ekranda gösterilir. İlk girişte öğrenciden şifresini değiştirmesi istenecektir.
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setCreatedAccountInfo(null)}
                className="w-full sm:w-auto px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition-colors"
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
