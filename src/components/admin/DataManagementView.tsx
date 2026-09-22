import React, { useMemo, useState } from 'react';
import { AlertTriangle, Database, Loader2, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DataManagementOperation, DataManagementPreview, DataManagementResult } from '../../types';

const CONFIRMATIONS: Record<DataManagementOperation, string> = {
  STUDENT_RESOURCE_ASSIGNMENTS: 'KAYNAK ATAMALARINI TEMİZLE',
  INSTITUTIONAL_RELATIONS_BY_TEACHER: 'ÖĞRENCİ ATAMALARINI TEMİZLE',
  INSTITUTIONAL_RELATIONS_ALL: 'TÜM KURUMSAL ATAMALARI TEMİZLE',
};

export const DataManagementView: React.FC = () => {
  const {
    currentUser,
    teacherProfiles,
    users,
    dataManagementPreview,
    dataManagementExecute,
  } = useApp();
  const [teacherId, setTeacherId] = useState('');
  const [preview, setPreview] = useState<DataManagementPreview | null>(null);
  const [result, setResult] = useState<DataManagementResult | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [operationSuccess, setOperationSuccess] = useState('');

  const teacherOptions = useMemo(() => teacherProfiles.map((teacher) => ({
    ...teacher,
    name: users.find((user) => user.id === teacher.userId)?.fullName || teacher.userId,
  })), [teacherProfiles, users]);

  const runPreview = async (operation: DataManagementOperation) => {
    setBusy(true);
    setOperationError('');
    setOperationSuccess('');
    setResult(null);
    try {
      const nextPreview = await dataManagementPreview(
        operation,
        operation === 'INSTITUTIONAL_RELATIONS_BY_TEACHER' ? teacherId : undefined,
      );
      setPreview(nextPreview);
      setOperationSuccess(`Önizleme hazır: ${nextPreview.targetCount} hedef kayıt.`);
      setConfirmation('');
    } catch (caught) {
      setOperationError(caught instanceof Error ? caught.message : 'Önizleme alınamadı.');
    } finally {
      setBusy(false);
    }
  };

  const execute = async () => {
    if (!preview) return;
    setBusy(true);
    setOperationError('');
    setOperationSuccess('');
    try {
      const nextResult = await dataManagementExecute(
        preview.operation,
        confirmation,
        preview.planToken,
        preview.teacherId,
      );
      setResult(nextResult);
      setOperationSuccess(`İşlem tamamlandı: ${nextResult.cleanedCount} kayıt temizlendi.`);
      setPreview(null);
      setConfirmation('');
    } catch (caught) {
      setOperationError(caught instanceof Error ? caught.message : 'Temizlik işlemi başarısız oldu.');
    } finally {
      setBusy(false);
    }
  };

  if (currentUser.role !== 'INSTITUTE_ADMIN') return null;

  return (
    <section className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-600">Yönetici araçları</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Veri Yönetimi</h1>
        <p className="mt-2 text-sm text-slate-600">Kritik temizlik işlemleri önce önizlenir, sonra açık onayla çalıştırılır.</p>
      </header>

      {operationError && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{operationError}</div>}
      {operationSuccess && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{operationSuccess}</div>}
      {result && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          İşlem tamamlandı: {result.cleanedCount} kayıt temizlendi. Kalan hedef kayıt: {result.residualCount}.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <Database className="mt-1 h-5 w-5 text-blue-600" />
            <div>
              <h2 className="font-semibold text-slate-900">KAYNAK ATAMALARI</h2>
              <p className="mt-1 text-sm text-slate-600">Kaynakların kendisi korunur; yalnızca öğrenci-kaynak atamaları temizlenir.</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => runPreview('STUDENT_RESOURCE_ASSIGNMENTS')}
            className="mt-5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Önizle
          </button>
        </article>

        <article className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-1 h-5 w-5 text-amber-600" />
            <div>
              <h2 className="font-semibold text-slate-900">ÖĞRETMEN-ÖĞRENCİ ATAMALARI</h2>
              <p className="mt-1 text-sm text-slate-600">Yalnızca INSTITUTIONAL ilişkiler hedeflenir. PRIVATE_TUTOR korunur.</p>
            </div>
          </div>
          <label className="mt-5 block text-sm font-medium text-slate-700">
            Öğretmen
            <select value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
              <option value="">Öğretmen seçin</option>
              {teacherOptions.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
            </select>
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy || !teacherId} onClick={() => runPreview('INSTITUTIONAL_RELATIONS_BY_TEACHER')} className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Seçili öğretmeni önizle</button>
            <button type="button" disabled={busy} onClick={() => runPreview('INSTITUTIONAL_RELATIONS_ALL')} className="rounded-lg border border-amber-600 px-3 py-2 text-sm font-semibold text-amber-800 disabled:opacity-50">Tüm kurumsal atamaları önizle</button>
          </div>
        </article>
      </div>

      {preview && (
        <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-1 h-5 w-5 text-red-600" />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold text-red-900">Temizlik onayı gerekli</h2>
              <p className="mt-2 text-sm text-red-800">İşlem: {preview.operation} · Kurum: {preview.organizationId} · Hedef kayıt: {preview.targetCount} · Korunan PRIVATE_TUTOR: {preview.protectedPrivateTutorCount}</p>
              <p className="mt-1 text-xs text-red-700">Kullanıcı, öğretmen, öğrenci, sınıf, ders, kaynak ve kaynak konuları korunur.</p>
              <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder={CONFIRMATIONS[preview.operation]} className="mt-4 w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-sm" />
              <button type="button" disabled={busy || confirmation !== CONFIRMATIONS[preview.operation]} onClick={execute} className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {busy ? <Loader2 className="inline h-4 w-4 animate-spin" /> : 'Temizle'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
