import React, { useEffect, useRef, useState } from 'react';
import type { StudentExamResult } from '../../types';
import { summarizeExamResults, averageExamSubjectNets } from '../../utils/examResultOverview';
import { sortExamResultsByDate } from '../../utils/examResultMetrics';

export function groupClassExams(results: StudentExamResult[]) {
  const groups = new Map<string, StudentExamResult[]>();
  for (const result of sortExamResultsByDate(results)) {
    const group = groups.get(result.importId) ?? [];
    group.push(result);
    groups.set(result.importId, group);
  }
  return [...groups.values()];
}

export function ClassExamReport({
  className,
  studentIds,
}: {
  key?: string;
  className?: string;
  studentIds: string[];
}) {
  const [groups, setGroups] = useState<StudentExamResult[][] | null>(null);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function load() {
    const controller = new AbortController();
    request.current = controller;
    setStatus('loading');
    const rows: StudentExamResult[] = [];
    try {
      // Reuse the student-detail endpoint so each teacher relationship is checked.
      for (let i = 0; i < studentIds.length; i += 3) {
        const batch = await Promise.all(
          studentIds.slice(i, i + 3).map(async (id) => {
            const res = await fetch('/api/exam-results?studentId=' + encodeURIComponent(id), {
              credentials: 'same-origin',
              signal: controller.signal,
            });
            const body = await res.json();
            if (!res.ok || body.success !== true || !Array.isArray(body.data)) throw Error();
            return body.data as StudentExamResult[];
          }),
        );
        rows.push(...batch.flat());
      }
      setGroups(groupClassExams(rows));
      setStatus('');
    } catch {
      if (!controller.signal.aborted) setStatus('error');
      controller.abort();
    }
  }
  const group = groups?.[index];
  const summary = group && summarizeExamResults(group);
  return (
    <section className="rounded-2xl border border-blue-100 bg-white p-5 space-y-3 text-sm">
      <h2 className="font-bold text-slate-900">Sınıf deneme analizi {className && '· ' + className}</h2>
      {!className ? (
        <p>Sınıf filtresinden bir şube seçin.</p>
      ) : !studentIds.length ? (
        <p>Bu sınıfta öğrenci yok.</p>
      ) : (
        <>
          <p className="text-slate-600">
            Erişebildiğiniz {studentIds.length} öğrenci · Tüm sınav tarihleri · Görev dönemi filtresinden
            bağımsız
          </p>
          {!groups && (
            <button
              type="button"
              disabled={status === 'loading'}
              onClick={load}
              className="rounded-lg bg-blue-700 text-white px-4 py-2"
            >
              {status === 'loading' ? 'Sonuçlar alınıyor…' : 'Sınavları getir'}
            </button>
          )}
          {status === 'error' && <p role="alert">Tüm sonuçlar alınamadı. Tekrar deneyin.</p>}
          {groups?.length === 0 && <p>Deneme sonucu bulunamadı.</p>}
          {groups && group && summary && (
            <>
              <select
                aria-label="Sınıf denemesi"
                className="w-full rounded-lg border p-2"
                value={index}
                onChange={(e) => setIndex(Number(e.target.value))}
              >
                {groups.map(([exam], i) => (
                  <option key={exam.importId} value={i}>
                    {exam.examDate.split('-').reverse().join('.')} · {exam.title}
                  </option>
                ))}
              </select>
              <p>
                {group.length} öğrenci sonucu · {summary.validExamCount} tam sınav
              </p>
              <table className="w-full text-left tabular-nums">
                <thead>
                  <tr>
                    <th>Alan</th>
                    <th>Ortalama net</th>
                    <th>Geçerli sonuç</th>
                  </tr>
                </thead>
                <tbody>
                  {[...summary.sectionAverages, ...averageExamSubjectNets(group)].map((row) => (
                    <tr key={row.key} className="border-t border-slate-100">
                      <td className="py-2">{row.label}</td>
                      <td>
                        {row.averageNet?.toLocaleString('tr-TR', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }) ?? '—'}
                      </td>
                      <td>{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </section>
  );
}
