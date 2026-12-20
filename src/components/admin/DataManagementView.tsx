import React, { useMemo, useState } from 'react';
import { Archive, AlertTriangle, CheckSquare, KeyRound, Loader2, UserX } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DataManagementOperation, DataManagementPreview, DataManagementResult } from '../../types';

const CONFIRMATIONS: Record<DataManagementOperation, string> = {
  STUDENT_RESOURCE_ASSIGNMENTS: 'KAYNAK ATAMALARINI TEMİZLE',
  STUDENT_DEACTIVATE: 'ÖĞRENCİYİ PASİFE AL',
  STUDENT_PASSWORD_RESET: 'ŞİFREYİ 12345 YAP',
  TEACHER_PASSWORD_RESET: 'ÖĞRETMEN ŞİFRESİNİ 12345 YAP',
  INSTITUTIONAL_RELATIONS_BY_TEACHER: 'ÖĞRENCİ ATAMALARINI TEMİZLE',
  INSTITUTIONAL_RELATIONS_ALL: 'TÜM KURUMSAL ATAMALARI TEMİZLE',
  INSTITUTIONAL_RELATION_BY_ID: 'TEK KURUMSAL ATAMAYI KALDIR',
  INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS: 'SEÇİLİ KURUMSAL ATAMALARI KALDIR',
  TEACHER_ARCHIVE: 'ÖĞRETMENİ ARŞİVLE',
};

const sections = ['Öğretmenler', 'Öğrenciler', 'Kaynaklar', 'Ödevler'] as const;

export const TeacherArchivePreviewDetails: React.FC<{
  effects: NonNullable<DataManagementPreview['teacherArchiveEffects']>;
}> = ({effects}) => (
  <div className="mt-4 grid gap-4 md:grid-cols-2">
    <div className="rounded-lg border border-red-200 bg-white p-3">
      <h3 className="font-semibold text-red-900">Devre dışı bırakılacak</h3>
      <ul className="mt-2 space-y-1 text-xs text-red-800">
        <li>Öğretmen hesabı: {effects.deactivated.users}</li>
        <li>Öğretmen profili: {effects.deactivated.teachers}</li>
        <li>Aktif sınıf ilişkileri: {effects.deactivated.activeTeacherClassRelations}</li>
      </ul>
    </div>
    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
      <h3 className="font-semibold text-emerald-900">Korunacak kayıtlar</h3>
      <ul className="mt-2 space-y-1 text-xs text-emerald-800">
        <li>Aktif INSTITUTIONAL ilişkiler: {effects.preserved.activeInstitutionalRelations}</li>
        <li>Aktif PRIVATE_TUTOR ilişkiler: {effects.preserved.activePrivateTutorRelations}</li>
        <li>Aktif öğretmen kaynak atamaları: {effects.preserved.activeTeacherResourceAssignments}</li>
        <li>Öğretmenin tüm görevleri (arşivlenmiş dahil): {effects.preserved.tasks}</li>
        <li>Pasif ilişkiler, çalışma kayıtları, haftalık planlar ve öğrenci kaynak atamaları değiştirilmez.</li>
        <li>Tamamlanan sayfalar korunur; öğretmen bazında aidiyet doğrulanamadığından sayı gösterilmez.</li>
        <li>Öğrenci hesapları/profilleri, sınıflar ve kaynaklar değiştirilmez.</li>
      </ul>
    </div>
  </div>
);

export const DataManagementView: React.FC<{onNavigate?: (tab: string) => void}> = ({onNavigate}) => {
  const {
    currentUser,
    teacherProfiles,
    studentProfiles,
    users,
    teacherClassRelations,
    teacherStudentRelations,
    teacherResources,
    studentResources,
    classes,
    dailyTasks,
    studyRecords,
    dataManagementPreview,
    dataManagementExecute,
  } = useApp();
  const [activeSection, setActiveSection] = useState<(typeof sections)[number]>('Öğretmenler');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [preview, setPreview] = useState<DataManagementPreview | null>(null);
  const [result, setResult] = useState<DataManagementResult | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [operationSuccess, setOperationSuccess] = useState('');

  const teacher = teacherProfiles.find((item) => item.id === selectedTeacherId);
  const teacherUser = teacher ? users.find((item) => item.id === teacher.userId) : undefined;
  const institutionalRelations = teacherStudentRelations.filter((relation) =>
    relation.teacherId === selectedTeacherId && relation.relationType === 'INSTITUTIONAL' && relation.isActive !== false
  );
  const privateTutorRelations = teacherStudentRelations.filter((relation) =>
    relation.teacherId === selectedTeacherId && relation.relationType === 'PRIVATE_TUTOR' && relation.isActive !== false
  );
  const teacherTasks = dailyTasks.filter((task) => task.teacherId === selectedTeacherId);
  const teacherTaskIds = new Set(teacherTasks.map((task) => task.id));
  const teacherStudyRecords = studyRecords.filter((record) => teacherTaskIds.has(record.dailyTaskId));
  const teacherClasses = teacherClassRelations.filter((relation) =>
    relation.teacherId === selectedTeacherId && relation.isActive !== false
  );
  const teacherResourceAssignments = teacherResources.filter((assignment) =>
    assignment.teacherId === selectedTeacherId && assignment.isActive !== false
  );
  const teacherStudentResourceAssignments = studentResources.filter((assignment) =>
    assignment.assignedByTeacherId === selectedTeacherId
  );
  const teacherClassNames = teacherClasses
    .map((relation) => classes.find((item) => item.id === relation.classId)?.name || relation.classId);

  const studentName = (studentId: string) => {
    const profile = studentProfiles.find((item) => item.id === studentId);
    return users.find((item) => item.id === profile?.userId)?.fullName || studentId;
  };
  const teacherOptions = useMemo(() => teacherProfiles.map((profile) => ({
    id: profile.id,
    name: users.find((user) => user.id === profile.userId)?.fullName || profile.userId,
  })), [teacherProfiles, users]);
  const studentOptions = useMemo(() => studentProfiles.flatMap((profile) => {
    const user = users.find((item) => item.id === profile.userId && item.role === 'STUDENT');
    if (!user) return [];
    return [{
      id: profile.id,
      userId: profile.userId,
      name: user.fullName,
      email: user.email,
      className: classes.find((item) => item.id === profile.classId)?.name || 'Sınıfsız',
      studentNumber: profile.studentNumber,
      isActive: user.isActive !== false,
    }];
  }).sort((first, second) => first.name.localeCompare(second.name, 'tr')), [classes, studentProfiles, users]);
  const selectedStudent = studentOptions.find((student) => student.id === selectedStudentId);

  const resetFeedback = () => {
    setOperationError('');
    setOperationSuccess('');
    setResult(null);
  };

  const runPreview = async (
    operation: DataManagementOperation,
    options: { studentId?: string; relationId?: string; studentIds?: string[] } = {},
  ) => {
    resetFeedback();
    setBusy(true);
    try {
      const nextPreview = await dataManagementPreview(operation, selectedTeacherId || undefined, options);
      setPreview(nextPreview);
      setConfirmation('');
      setOperationSuccess(`Önizleme hazır: ${nextPreview.targetCount} hedef kayıt.`);
    } catch (caught) {
      setOperationError(caught instanceof Error ? caught.message : 'Önizleme alınamadı.');
    } finally {
      setBusy(false);
    }
  };

  const execute = async () => {
    if (!preview) return;
    resetFeedback();
    setBusy(true);
    try {
      const nextResult = await dataManagementExecute(
        preview.operation,
        confirmation,
        preview.planToken,
        preview.teacherId,
        { studentId: preview.studentId, relationId: preview.relationId, studentIds: preview.studentIds },
      );
      setResult(nextResult);
      setPreview(null);
      setConfirmation('');
      setSelectedStudentIds([]);
      if (nextResult.operation === 'STUDENT_DEACTIVATE') setSelectedStudentId('');
      setOperationSuccess(`İşlem tamamlandı: ${nextResult.cleanedCount} kayıt işlendi.`);
    } catch (caught) {
      setOperationError(caught instanceof Error ? caught.message : 'İşlem başarısız oldu.');
    } finally {
      setBusy(false);
    }
  };

  const toggleStudent = (studentId: string) => {
    setSelectedStudentIds((current) => current.includes(studentId)
      ? current.filter((id) => id !== studentId)
      : [...current, studentId]);
  };

  if (currentUser.role !== 'INSTITUTE_ADMIN') return null;

  return (
    <section className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-600">Yönetici araçları</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Veri Yönetimi</h1>
        <p className="mt-2 text-sm text-slate-600">Kayıtları değiştiren her işlem önce bağımlılık önizlemesi ve açık onay gerektirir.</p>
      </header>

      <nav className="flex flex-wrap gap-2" aria-label="Veri yönetimi bölümleri">
        {sections.map((section) => (
          <button
            key={section}
            type="button"
            onClick={() => {
              if (onNavigate && (section === 'Kaynaklar' || section === 'Ödevler')) {
                onNavigate(section === 'Kaynaklar' ? 'admin-resources' : 'admin-tasks');
                return;
              }
              setActiveSection(section);
              setPreview(null);
              setConfirmation('');
              resetFeedback();
            }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${activeSection === section ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700'}`}
          >
            {section}
          </button>
        ))}
      </nav>

      {operationError && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{operationError}</div>}
      {operationSuccess && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{operationSuccess}</div>}
      {result && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">İşlem tamamlandı: {result.cleanedCount} kayıt işlendi.</div>}

      {activeSection === 'Öğretmenler' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <label className="block text-sm font-medium text-slate-700">
              Öğretmen seçin
              <select value={selectedTeacherId} onChange={(event) => { setSelectedTeacherId(event.target.value); setSelectedStudentIds([]); setPreview(null); }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                <option value="">Öğretmen seçin</option>
                {teacherOptions.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </label>
          </div>

          {teacher && (
            <>
              <div className="grid gap-4 md:grid-cols-4">
                <Summary label="Öğrenci" value={institutionalRelations.length} />
                <Summary label="PRIVATE_TUTOR" value={privateTutorRelations.length} />
                <Summary label="Sınıf" value={teacherClasses.length} />
                <Summary label="Aktif kaynak" value={teacherResourceAssignments.length} />
                <Summary label="Öğrenci kaynak ataması" value={teacherStudentResourceAssignments.length} />
                <Summary label="Görev" value={teacherTasks.length} />
                <Summary label="Tamamlanan görev" value={teacherTasks.filter((task) => task.isCompleted).length} />
                <Summary label="Çalışma kaydı" value={teacherStudyRecords.length} />
                <Summary label="Durum" value={teacherUser?.isActive === false ? 'Pasif' : 'Aktif'} />
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-slate-900">{teacherUser?.fullName || teacher.userId}</h2>
                <p className="mt-1 text-sm text-slate-600">{teacher.branch || teacher.branchSubjectId} · {teacherUser?.email || 'E-posta yok'}</p>
                <p className="mt-2 text-xs text-slate-500">Bağlı sınıflar: {teacherClassNames.length > 0 ? teacherClassNames.join(', ') : 'Yok'}</p>
                <div className="mt-5 grid gap-5 lg:grid-cols-2">
                  <RelationList title="INSTITUTIONAL öğrenciler" relations={institutionalRelations} studentName={studentName} selectedIds={selectedStudentIds} onToggle={toggleStudent} />
                  <RelationList title="PRIVATE_TUTOR öğrenciler (korumalı)" relations={privateTutorRelations} studentName={studentName} />
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button type="button" disabled={busy || !teacherUser || teacherUser.isActive === false} onClick={() => runPreview('TEACHER_PASSWORD_RESET')} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><KeyRound className="h-4 w-4" /> Şifreyi 12345 yap</button>
                  <button
                    type="button"
                    disabled={busy || selectedStudentIds.length === 0}
                    onClick={() => {
                      if (selectedStudentIds.length === 1) {
                        const relation = institutionalRelations.find((item) => item.studentId === selectedStudentIds[0]);
                        if (relation) void runPreview('INSTITUTIONAL_RELATION_BY_ID', { relationId: relation.id });
                      } else {
                        void runPreview('INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS', { studentIds: selectedStudentIds });
                      }
                    }}
                    className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    Seçili atamaları kaldır
                  </button>
                  <button type="button" disabled={busy || institutionalRelations.length === 0} onClick={() => runPreview('INSTITUTIONAL_RELATIONS_BY_TEACHER')} className="rounded-lg border border-amber-600 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-50">Tüm kurumsal atamaları kaldır</button>
                  <button type="button" disabled={busy} onClick={() => runPreview('TEACHER_ARCHIVE')} className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"><Archive className="h-4 w-4" /> Öğretmeni arşivle</button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {activeSection === 'Öğrenciler' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <label className="block text-sm font-medium text-slate-700">
              Öğrenci seçin
              <select
                value={selectedStudentId}
                onChange={(event) => {
                  setSelectedStudentId(event.target.value);
                  setPreview(null);
                  setConfirmation('');
                  resetFeedback();
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Öğrenci seçin</option>
                {studentOptions.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name} · {student.className}{student.studentNumber ? ` · ${student.studentNumber}` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selectedStudent && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Öğrenci hesabı</p>
                  <h2 className="mt-1 text-lg font-semibold text-slate-900">{selectedStudent.name}</h2>
                  <p className="mt-1 text-sm text-slate-600">{selectedStudent.email}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {selectedStudent.className}
                    {selectedStudent.studentNumber ? ` · No: ${selectedStudent.studentNumber}` : ''}
                    {' · '}{selectedStudent.isActive ? 'Aktif' : 'Pasif'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || !selectedStudent.isActive}
                    onClick={() => runPreview('STUDENT_PASSWORD_RESET', {studentId: selectedStudent.id})}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" />
                    Şifreyi 12345 yap
                  </button>
                  <button
                    type="button"
                    disabled={busy || !selectedStudent.isActive}
                    onClick={() => runPreview('STUDENT_DEACTIVATE', {studentId: selectedStudent.id})}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
                  >
                    <UserX className="h-4 w-4" />
                    Öğrenciyi pasife al
                  </button>
                </div>
              </div>
              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                Şifre sıfırlanınca öğrenci <strong>12345</strong> ile giriş yapar ve yeni bir şifre belirlemeden sisteme devam edemez.
              </div>
            </div>
          )}
        </div>
      )}

      {activeSection !== 'Öğretmenler' && activeSection !== 'Öğrenciler' && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600">
          Bu bölümün veri değiştiren işlemleri sonraki aşamada, aynı preview/confirmation güvenlik modeliyle eklenecek.
        </div>
      )}

      {preview && (
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-1 h-5 w-5 text-red-600" />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold text-red-900">İşlem onayı gerekli</h2>
              {preview.teacherAccountEffects ? (
                <div className="mt-2 space-y-1 text-sm text-red-800">
                  <p><strong>{preview.teacherAccountEffects.fullName}</strong> · {preview.teacherAccountEffects.email}</p>
                  <p>Öğretmenin parolası 12345 olarak sıfırlanacak ve ilk girişte parola değişikliği zorunlu olacak.</p>
                </div>
              ) : preview.studentAccountEffects ? (
                <div className="mt-2 space-y-1 text-sm text-red-800">
                  <p><strong>{preview.studentAccountEffects.fullName}</strong> · {preview.studentAccountEffects.email}</p>
                  <p>
                    {preview.studentAccountEffects.action === 'RESET_PASSWORD'
                      ? 'Parola 12345 olarak sıfırlanacak ve ilk girişte parola değişikliği zorunlu olacak.'
                      : 'Öğrencinin hesabı ve öğrenci profili pasife alınacak; giriş yapamayacak.'}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-sm text-red-800">İşlem: {preview.operation} · Kurum: {preview.organizationId} · Hedef: {preview.targetCount} · Korunan PRIVATE_TUTOR: {preview.protectedPrivateTutorCount}</p>
              )}
              {preview.dependencyCounts && <p className="mt-2 text-xs text-red-700">Hesap: {preview.dependencyCounts.user} · Profil: {preview.dependencyCounts.teacherProfile} · Sınıf ilişkisi: {preview.dependencyCounts.teacherClassRelations} · Görev: {preview.dependencyCounts.tasks} · Çalışma: {preview.dependencyCounts.studyRecords}</p>}
              {preview.blockedReason && <p className="mt-2 font-semibold text-red-800">{preview.blockedReason}</p>}
              {preview.operation === 'TEACHER_ARCHIVE' && preview.teacherArchiveEffects && (
                <TeacherArchivePreviewDetails effects={preview.teacherArchiveEffects} />
              )}
              <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder={CONFIRMATIONS[preview.operation]} className="mt-4 w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-sm" />
              <button type="button" disabled={busy || preview.blocked === true || confirmation !== CONFIRMATIONS[preview.operation]} onClick={execute} className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {busy ? <Loader2 className="inline h-4 w-4 animate-spin" /> : 'Onayla ve uygula'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

function Summary({ label, value }: { label: string; value: number | string }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold text-slate-900">{value}</p></div>;
}

function RelationList({ title, relations, studentName, selectedIds, onToggle }: {
  title: string;
  relations: { id: string; studentId: string }[];
  studentName: (studentId: string) => string;
  selectedIds?: string[];
  onToggle?: (studentId: string) => void;
}) {
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800"><CheckSquare className="h-4 w-4" />{title}</h3>
      {relations.length === 0 ? <p className="text-sm text-slate-500">Kayıt yok.</p> : (
        <ul className="space-y-2">
          {relations.map((relation) => (
            <li key={relation.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              {onToggle && <input type="checkbox" checked={selectedIds?.includes(relation.studentId) === true} onChange={() => onToggle(relation.studentId)} />}
              <span>{studentName(relation.studentId)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
