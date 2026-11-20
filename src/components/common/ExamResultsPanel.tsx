import React, {useEffect, useState} from 'react';
import {FileText} from 'lucide-react';
import type {StudentExamResult} from '../../types';

type ExamResultsPanelProps = {
  studentId?: string;
};

function resultErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'error' in payload
    && typeof payload.error === 'string') return payload.error;
  return fallback;
}

export const ExamResultsPanel: React.FC<ExamResultsPanelProps> = ({studentId}) => {
  const [results, setResults] = useState<StudentExamResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const loadResults = async () => {
      setLoading(true);
      setError('');
      try {
        const query = studentId ? `?studentId=${encodeURIComponent(studentId)}` : '';
        const response = await fetch(`/api/exam-results${query}`, {
          credentials: 'same-origin',
          signal: controller.signal,
        });
        const payload = await response.json() as {
          success?: boolean;
          data?: StudentExamResult[];
          error?: string;
        };
        if (!response.ok || payload.success !== true || !Array.isArray(payload.data)) {
          throw new Error(resultErrorMessage(payload, 'Deneme sonuçları alınamadı.'));
        }
        setResults(payload.data);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === 'AbortError') return;
        setError(caught instanceof Error ? caught.message : 'Deneme sonuçları alınamadı.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void loadResults();
    return () => controller.abort();
  }, [studentId]);

  return (
    <section className="space-y-5" aria-labelledby="exam-results-heading">
      <header>
        <h2 id="exam-results-heading" className="text-lg font-bold text-slate-900">Deneme Sınavı Sonuçları</h2>
        <p className="mt-1 text-sm text-slate-600">Her denemede ders bazında doğru ve yanlış sayılarını görüntüleyin.</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {loading ? (
        <p role="status" className="text-sm text-slate-500">Sonuçlar yükleniyor…</p>
      ) : results.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">Henüz deneme sonucu bulunmuyor.</div>
      ) : (
        <div className="space-y-3">
          {results.map((result) => (
            <article key={result.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-start gap-3">
                <FileText className="mt-1 h-5 w-5 shrink-0 text-blue-600" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-slate-900">{result.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">{new Date(`${result.examDate}T00:00:00`).toLocaleDateString('tr-TR')}</p>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[320px] text-left text-sm">
                      <thead><tr className="border-b border-slate-200 text-xs text-slate-500"><th className="py-2 pr-3">Ders</th><th className="py-2 pr-3">Doğru</th><th className="py-2">Yanlış</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {result.subjects.map((subject) => (
                          <tr key={subject.subjectId}><th scope="row" className="py-2 pr-3 font-medium text-slate-800">{subject.subjectName}</th><td className="py-2 pr-3 text-emerald-700">{subject.correct}</td><td className="py-2 text-rose-700">{subject.incorrect}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
