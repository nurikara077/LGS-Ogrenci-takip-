import React, {useEffect, useMemo, useState} from 'react';
import {Check, FileSpreadsheet, FileText, Loader2, Upload} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import type {
  ExamResultExcelPreview,
  ExamResultImportSummary,
  ExamResultReviewRow,
  ExamSubjectKey,
  ParsedExamExcelRow,
} from '../../types';
import {parseOkulistikExcel} from '../../utils/okulistikExcelParser';
import {uploadPdfToSignedUrl} from './uploadPdfToSignedUrl';

const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const EXCEL_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const EXAM_SUBJECT_COLUMNS: Array<{key: ExamSubjectKey; label: string}> = [
  {key: 'turkish', label: 'Türkçe'},
  {key: 'social', label: 'Sosyal'},
  {key: 'religion', label: 'Din Kültürü'},
  {key: 'english', label: 'İngilizce'},
  {key: 'math', label: 'Matematik'},
  {key: 'science', label: 'Fen'},
];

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
  const [parsedExcelRows, setParsedExcelRows] = useState<ParsedExamExcelRow[] | null>(null);
  const [excelPreview, setExcelPreview] = useState<ExamResultExcelPreview | null>(null);
  const [reviewRows, setReviewRows] = useState<ExamResultReviewRow[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<Record<string, string>>({});
  const [loadingReview, setLoadingReview] = useState(true);
  const [parsingExcel, setParsingExcel] = useState(false);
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

  const clearImportForm = () => {
    setTitle('');
    setExamDate('');
    setFile(null);
    setParsedExcelRows(null);
    setExcelPreview(null);
    const input = document.getElementById('exam-results-file') as HTMLInputElement | null;
    if (input) input.value = '';
  };

  const refreshReviewRows = async () => {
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
  };

  const handleFileChange = async (selectedFile: File | null) => {
    setFile(selectedFile);
    setParsedExcelRows(null);
    setExcelPreview(null);
    setError('');
    setNotice('');
    if (!selectedFile) return;

    const isExcel = selectedFile.name.toLowerCase().endsWith('.xlsx');
    if (!isExcel) return;

    setParsingExcel(true);
    try {
      const parsed = await parseOkulistikExcel(await selectedFile.arrayBuffer());
      setParsedExcelRows(parsed.rows);
      setTitle(parsed.detectedExamName ?? '');
      setExamDate(parsed.detectedExamDate ?? '');
      setNotice(parsed.detectedExamName || parsed.detectedExamDate
        ? 'Excel dosyasındaki sınav bilgileri okundu. Gerekirse düzenleyip önizleyebilirsiniz.'
        : 'Excel dosyasında sınav adı veya tarih bulunamadı. Alanları doldurup önizleyebilirsiniz.');
    } catch (caught) {
      setFile(null);
      setParsedExcelRows(null);
      setTitle('');
      setExamDate('');
      const input = document.getElementById('exam-results-file') as HTMLInputElement | null;
      if (input) input.value = '';
      setError(caught instanceof Error ? caught.message : 'Excel dosyası okunamadı.');
    } finally {
      setParsingExcel(false);
    }
  };

  const submitImportFile = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!file || !title.trim() || !examDate) {
      setError('Deneme adı, tarihi ve PDF veya Excel dosyası seçilmelidir.');
      return;
    }
    const isPdf = file.name.toLowerCase().endsWith('.pdf');
    const isExcel = file.name.toLowerCase().endsWith('.xlsx');
    if ((!isPdf && !isExcel) || file.size === 0 || file.size > MAX_IMPORT_BYTES
      || (isPdf && file.type && file.type !== 'application/pdf')
      || (isExcel && file.type && file.type !== EXCEL_MIME_TYPE
        && file.type !== 'application/octet-stream')) {
      setError('20 MB boyutunu aşmayan geçerli bir PDF veya .xlsx dosyası seçin.');
      return;
    }

    setBusy(true);
    try {
      if (isExcel) {
        const rows = parsedExcelRows ?? (await parseOkulistikExcel(await file.arrayBuffer())).rows;
        const previewRequest = await fetch('/api/exam-results', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            action: 'preview-excel',
            title: title.trim(),
            examDate,
            rows,
          }),
        });
        const previewPayload = await previewRequest.json() as {
          success?: boolean;
          data?: ExamResultExcelPreview;
          error?: string;
        };
        if (!previewRequest.ok || previewPayload.success !== true
          || !previewPayload.data?.previewToken || !Array.isArray(previewPayload.data.rows)) {
          throw new Error(responseError(previewPayload, 'Excel önizlemesi oluşturulamadı.'));
        }
        setParsedExcelRows(rows);
        setExcelPreview(previewPayload.data);
        setNotice('Excel önizlemesi hazır. Sınav adı, tarih ve öğrenci eşleşmelerini kontrol edip kaydedin.');
        return;
      }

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
      clearImportForm();
      await refreshReviewRows();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Dosya sonuçları işlenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const saveExcelPreview = async () => {
    if (!excelPreview || !parsedExcelRows) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/exam-results', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'process-excel',
          previewToken: excelPreview.previewToken,
          title: title.trim(),
          examDate,
          rows: parsedExcelRows,
        }),
      });
      const payload = await response.json() as {
        success?: boolean;
        data?: ExamResultImportSummary;
        error?: string;
      };
      if (!response.ok || payload.success !== true || !payload.data) {
        throw new Error(responseError(payload, 'Excel sonuçları kaydedilemedi.'));
      }
      setNotice(`${payload.data.matchedCount} öğrencinin sonucu kaydedildi. `
        + `${payload.data.pendingCount} öğrenci yönetici onayı bekliyor.`);
      clearImportForm();
      await refreshReviewRows();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Excel sonuçları kaydedilemedi.');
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
        <p className="mt-2 text-sm text-slate-600">PDF veya OKULİSTİK HBS Excel dosyasındaki öğrenci ve ders sonuçları işlenir; eşleşmeyen öğrenciler onayınıza sunulur.</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <form onSubmit={submitImportFile} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Upload className="h-4 w-4" /> Toplu deneme sonucu yükle</h2>
        <p className="text-sm text-slate-600">PDF desteği korunur. OKULİSTİK HBS .xlsx dosyası seçildiğinde sınav adı ve tarihi dosyadan okunur; alanları düzenleyebilirsiniz. Excel kaydedilmeden önce ayrıştırılır ve öğrenci eşleşmeleriyle birlikte önizlenir. Yalnızca doğru/yanlış sayıları alınır; net ve puan alanları kullanılmaz.</p>
        <label htmlFor="exam-results-file" className="block text-sm font-medium text-slate-700">
          Sınav PDF veya Excel dosyası (en fazla 20 MB)
          <input id="exam-results-file" type="file" accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xlsx" onChange={(event) => {
            void handleFileChange(event.target.files?.[0] || null);
          }} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        {parsingExcel && <p role="status" className="text-sm text-slate-600">Excel dosyası okunuyor…</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">
            Deneme adı
            <input value={title} onChange={(event) => {
              setTitle(event.target.value);
              setExcelPreview(null);
            }} maxLength={120} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="Excel’den otomatik doldurulur" />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Sınav tarihi
            <input type="date" value={examDate} onChange={(event) => {
              setExamDate(event.target.value);
              setExcelPreview(null);
            }} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
        </div>
        <button type="submit" disabled={busy || parsingExcel || !file} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> İşleniyor…</> : file?.name.toLowerCase().endsWith('.xlsx')
            ? <><FileSpreadsheet className="h-4 w-4" /> Excel’i önizle</>
            : <><Upload className="h-4 w-4" /> PDF’yi yükle ve işle</>}
        </button>
      </form>

      {excelPreview && (
        <section className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/40 p-5" aria-labelledby="excel-preview-heading">
          <header>
            <h2 id="excel-preview-heading" className="flex items-center gap-2 font-semibold text-slate-900">
              <FileSpreadsheet className="h-4 w-4" /> Excel içeriği ve eşleştirme önizlemesi
            </h2>
            <div className="mt-2 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
              <p><span className="font-medium text-slate-900">Sınav adı:</span> {title.trim() || '—'}</p>
              <p><span className="font-medium text-slate-900">Sınav tarihi:</span> {examDate ? new Date(`${examDate}T00:00:00`).toLocaleDateString('tr-TR') : '—'}</p>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {excelPreview.rows.length} öğrenci · {excelPreview.matchedCount} eşleşti · {excelPreview.pendingCount} yönetici incelemesi bekliyor
            </p>
            <p className="mt-1 text-xs text-slate-500">Sınav adı veya tarihi değiştirilirse bu önizleme geçersiz olur ve yeniden önizleme gerekir. Kaydetme işlemi net, puan ve genel ortalama alanlarını içermez.</p>
          </header>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="min-w-[1100px] w-full border-collapse text-left text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="p-2">Satır</th>
                  <th className="p-2">Öğrenci No</th>
                  <th className="p-2">Ad Soyad</th>
                  <th className="p-2">Sınıf</th>
                  {EXAM_SUBJECT_COLUMNS.map((subject) => <th key={subject.key} className="p-2">{subject.label} D/Y</th>)}
                  <th className="p-2">Eşleşme</th>
                </tr>
              </thead>
              <tbody>
                {excelPreview.rows.map((row) => (
                  <tr key={row.rowNumber} className="border-t border-slate-100">
                    <td className="p-2">{row.rowNumber}</td>
                    <td className="p-2">{row.studentNumber}</td>
                    <td className="p-2">{row.studentName}</td>
                    <td className="p-2">{row.className}</td>
                    {EXAM_SUBJECT_COLUMNS.map((subject) => (
                      <td key={subject.key} className="whitespace-nowrap p-2">
                        {row.subjects[subject.key].correct}D / {row.subjects[subject.key].incorrect}Y
                      </td>
                    ))}
                    <td className="p-2">
                      {row.matchedStudentId
                        ? <span className="font-medium text-emerald-700">Eşleşti: {row.matchedStudentName}</span>
                        : <span className="font-medium text-amber-700">Yönetici incelemesi</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => void saveExcelPreview()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Kaydediliyor…</> : <><Check className="h-4 w-4" /> Önizlemeyi doğrula ve kaydet</>}
          </button>
        </section>
      )}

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
