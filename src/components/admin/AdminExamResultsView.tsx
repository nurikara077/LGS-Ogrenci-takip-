import React, {useEffect, useMemo, useState} from 'react';
import {Check, FileText, Loader2, Upload} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import type {ExamResultImportSummary, ExamResultReviewRow} from '../../types';
import {uploadPdfToSignedUrl} from './uploadPdfToSignedUrl';

const MAX_PDF_BYTES = 20 * 1024 * 1024;

function responseError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'error' in payload
    && typeof payload.error === 'string') return payload.error;
  return fallback;
}

export const AdminExamResultsView: React.FC = () => {
  const {currentUser, studentProfiles, users} = useApp();
  const [title, setTitle] = useState('');
  const [examDate, setExamDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [reviewRows, setReviewRows] = useState<ExamResultReviewRow[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<Record<string, string>>({});
  const [loadingReview, setLoadingReview] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const students = useMemo(() => studentProfiles
    .filter((student) => student.organizationId === currentUser.organizationId)
    .flatMap((student) => {
      const user = users.find((candidate) => candidate.id === student.userId
        && candidate.organizationId === currentUser.organizationId
        && candidate.isActive);
      return user ? [{id: student.id, name: user.fullName}] : [];
    })
    .sort((left, right) => left.name.localeCompare(right.name, 'tr')), [
    currentUser.organizationId,
    studentProfiles,
    users,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    const loadReviewRows = async () => {
      setLoadingReview(true);
      setError('');
      try {
        const response = await fetch('/api/exam-results?action=review', {
          credentials: 'same-origin',
          signal: controller.signal,
        });
        const payload = await response.json() as {
          success?: boolean;
          data?: ExamResultReviewRow[];
          error?: string;
        };
        if (!response.ok || payload.success !== true || !Array.isArray(payload.data)) {
          throw new Error(responseError(payload, 'Onay bekleyen sonuçlar alınamadı.'));
        }
        setReviewRows(payload.data);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === 'AbortError') return;
        setError(caught instanceof Error ? caught.message : 'Onay bekleyen sonuçlar alınamadı.');
      } finally {
        if (!controller.signal.aborted) setLoadingReview(false);
      }
    };
    void loadReviewRows();
    return () => controller.abort();
  }, []);

  if (currentUser.role !== 'INSTITUTE_ADMIN') return null;

  const submitPdf = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!file || !title.trim() || !examDate) {
      setError('Deneme adı, tarihi ve PDF dosyası seçilmelidir.');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.pdf')
      || (file.type && file.type !== 'application/pdf')
      || file.size === 0 || file.size > MAX_PDF_BYTES) {
      setError('20 MB boyutunu aşmayan geçerli bir PDF seçin.');
      return;
    }

    setBusy(true);
    try {
      const uploadRequest = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'request-upload'}),
      });
      const uploadPayload = await uploadRequest.json() as {
        success?: boolean;
        data?: {importId: string; uploadUrl: string};
        error?: string;
      };
      if (!uploadRequest.ok || uploadPayload.success !== true
        || !uploadPayload.data?.importId || !uploadPayload.data.uploadUrl) {
        throw new Error(responseError(uploadPayload, 'PDF yükleme bağlantısı alınamadı.'));
      }

      await uploadPdfToSignedUrl(uploadPayload.data.uploadUrl, file);

      const processRequest = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'process',
          importId: uploadPayload.data.importId,
          title: title.trim(),
          examDate,
        }),
      });
      const processPayload = await processRequest.json() as {
        success?: boolean;
        data?: ExamResultImportSummary;
        error?: string;
      };
      if (!processRequest.ok || processPayload.success !== true || !processPayload.data) {
        throw new Error(responseError(processPayload, 'PDF sonuçları işlenemedi.'));
      }

      setNotice(`${processPayload.data.matchedCount} öğrencinin sonucu eşleştirilip kaydedildi. `
        + `${processPayload.data.pendingCount} öğrenci yönetici onayı bekliyor.`);
      setTitle('');
      setExamDate('');
      setFile(null);
      const input = document.getElementById('exam-results-pdf') as HTMLInputElement | null;
      if (input) input.value = '';
      const reviewResponse = await fetch('/api/exam-results?action=review', {
        credentials: 'same-origin',
      });
      const reviewPayload = await reviewResponse.json() as {
        success?: boolean;
        data?: ExamResultReviewRow[];
        error?: string;
      };
      if (!reviewResponse.ok || reviewPayload.success !== true || !Array.isArray(reviewPayload.data)) {
        throw new Error(responseError(reviewPayload, 'Onay kuyruğu yenilenemedi.'));
      }
      setReviewRows(reviewPayload.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'PDF sonuçları işlenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const approveRow = async (row: ExamResultReviewRow) => {
    const studentId = selectedStudents[row.id];
    if (!studentId) {
      setError('Onaylamak için öğrenci eşleştirin.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'approve', rowId: row.id, studentId}),
      });
      const payload = await response.json() as {success?: boolean; error?: string};
      if (!response.ok || payload.success !== true) {
        throw new Error(responseError(payload, 'Öğrenci eşleştirmesi onaylanamadı.'));
      }
      setReviewRows((current) => current.filter((candidate) => candidate.id !== row.id));
      setSelectedStudents((current) => {
        const next = {...current};
        delete next[row.id];
        return next;
      });
      setNotice(`${row.studentLabel} öğrencisi eşleştirilip sonucu kaydedildi.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Öğrenci eşleştirmesi onaylanamadı.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600">Yönetici araçları</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Deneme Sonuçları</h1>
        <p className="mt-2 text-sm text-slate-600">PDF’deki öğrenci ve ders sonuçları otomatik işlenir; eşleşmeyen öğrenciler onayınıza sunulur.</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <form onSubmit={submitPdf} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Upload className="h-4 w-4" /> Toplu deneme PDF’si yükle</h2>
        <p className="text-sm text-slate-600">Metin seçilebilir, ders başlıkları ile Doğru/Yanlış sütunları bulunan PDF kabul edilir. Net hesabı yapılmaz.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">
            Deneme adı
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Sınav tarihi
            <input type="date" value={examDate} onChange={(event) => setExamDate(event.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
        </div>
        <label htmlFor="exam-results-pdf" className="block text-sm font-medium text-slate-700">
          Sınav PDF’si (en fazla 20 MB)
          <input id="exam-results-pdf" type="file" accept="application/pdf,.pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        <button type="submit" disabled={busy || !file} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> İşleniyor…</> : <><Upload className="h-4 w-4" /> PDF’yi yükle ve işle</>}
        </button>
      </form>

      <section className="space-y-3" aria-labelledby="exam-results-review-heading">
        <header>
          <h2 id="exam-results-review-heading" className="text-lg font-bold text-slate-900">Öğrenci eşleştirme onayı</h2>
          <p className="mt-1 text-sm text-slate-600">Sistemin eşleştiremediği satırları doğru öğrenci profiline bağlayın.</p>
        </header>
        {loadingReview ? (
          <p role="status" className="text-sm text-slate-500">Onay kuyruğu yükleniyor…</p>
        ) : reviewRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">Onay bekleyen öğrenci eşleştirmesi yok.</div>
        ) : reviewRows.map((row) => (
          <article key={row.id} className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-5">
            <div className="flex items-start gap-3">
              <FileText className="mt-1 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <h3 className="font-semibold text-slate-900">{row.studentLabel}</h3>
                <p className="text-sm text-slate-600">{row.title} · {new Date(`${row.examDate}T00:00:00`).toLocaleDateString('tr-TR')}</p>
                <p className="mt-2 text-xs text-slate-600">{row.subjects.map((subject) => `${subject.subjectName}: ${subject.correct}D / ${subject.incorrect}Y`).join(' · ')}</p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="flex-1 text-sm font-medium text-slate-700">
                Eşleştirilecek öğrenci
                <select value={selectedStudents[row.id] || ''} onChange={(event) => setSelectedStudents((current) => ({...current, [row.id]: event.target.value}))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                  <option value="">Öğrenci seçin</option>
                  {students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}
                </select>
              </label>
              <button type="button" onClick={() => void approveRow(row)} disabled={busy || !selectedStudents[row.id]} className="inline-flex items-center justify-center gap-2 self-end rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                <Check className="h-4 w-4" /> Onayla ve kaydet
              </button>
            </div>
          </article>
        ))}
      </section>
    </section>
  );
};
