import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart2,
  Calendar,
  ChevronRight,
  FileText,
  Minus,
  Search,
  Target,
  X,
} from 'lucide-react';
import type {ExamResultRankings, StudentExamResult} from '../../types';
import {
  calculateExamResultChange,
  calculateExamResultMetrics,
  EXAM_RESULT_SECTIONS,
  sortExamResultsByDate,
} from '../../utils/examResultMetrics';
import {
  averageExamSubjectNets,
  filterExamResults,
  getExamAcademicYearOptions,
  summarizeExamResults,
} from '../../utils/examResultOverview';

type ExamResultsPanelProps = {
  studentId?: string;
  studentName?: string;
};

type ExamResultsTab = 'report-cards' | 'analysis';

function resultErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'error' in payload
    && typeof payload.error === 'string') return payload.error;
  return fallback;
}

function formatNet(value: number | null): string {
  return value === null ? '—' : value.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
}

function formatSessionNet(section: {status: 'complete' | 'absent' | 'incomplete'; net: number | null}): string {
  return section.status === 'absent' ? 'Girmedi' : formatNet(section.net);
}

function formatExamDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatRank(rank: number | null, count: number): string {
  return count <= 1 || rank === null ? 'Karşılaştırma yok' : `${rank} / ${count}`;
}

export const ExamResultsPanel: React.FC<ExamResultsPanelProps> = ({studentId, studentName}) => {
  const [results, setResults] = useState<StudentExamResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<ExamResultsTab>('report-cards');
  const [searchTerm, setSearchTerm] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [selectedResult, setSelectedResult] = useState<StudentExamResult | null>(null);
  const [rankings, setRankings] = useState<ExamResultRankings | null>(null);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [rankingError, setRankingError] = useState('');
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const sortedResults = useMemo(() => sortExamResultsByDate(results), [results]);
  const visibleResults = useMemo(
    () => filterExamResults(results, searchTerm, academicYear),
    [results, searchTerm, academicYear],
  );
  const overview = useMemo(() => summarizeExamResults(visibleResults), [visibleResults]);
  const academicYears = useMemo(() => getExamAcademicYearOptions(results), [results]);
  const subjectAverages = useMemo(() => averageExamSubjectNets(visibleResults), [visibleResults]);
  const changesByExamId = useMemo(() => new Map(sortedResults.flatMap((result, index) => {
    const previousResult = sortedResults[index + 1];
    return previousResult
      ? [[result.id, calculateExamResultChange(result, previousResult)] as const]
      : [];
  })), [sortedResults]);
  const selectedMetrics = selectedResult ? calculateExamResultMetrics(selectedResult.subjects) : null;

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

  useEffect(() => {
    if (!selectedResult) {
      setRankings(null);
      setRankingError('');
      return;
    }

    const controller = new AbortController();
    const loadRankings = async () => {
      setRankingLoading(true);
      setRankings(null);
      setRankingError('');
      try {
        const query = new URLSearchParams({action: 'ranking', importId: selectedResult.importId});
        if (studentId) query.set('studentId', studentId);
        const response = await fetch(`/api/exam-results?${query}`, {
          credentials: 'same-origin',
          signal: controller.signal,
        });
        const payload = await response.json() as {
          success?: boolean;
          data?: ExamResultRankings;
          error?: string;
        };
        if (!response.ok || payload.success !== true || !payload.data) {
          throw new Error(resultErrorMessage(payload, 'Sınav sıralamaları alınamadı.'));
        }
        setRankings(payload.data);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === 'AbortError') return;
        setRankingError(caught instanceof Error ? caught.message : 'Sınav sıralamaları alınamadı.');
      } finally {
        if (!controller.signal.aborted) setRankingLoading(false);
      }
    };
    void loadRankings();
    return () => controller.abort();
  }, [selectedResult, studentId]);

  useEffect(() => {
    if (!selectedResult) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedResult(null);
    };
    window.addEventListener('keydown', onKeyDown);
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedResult]);

  const resetFilters = () => {
    setSearchTerm('');
    setAcademicYear('');
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="exam-results-heading">
      <header className="border-b border-slate-100 px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Akademik gelişim</p>
            <h2 id="exam-results-heading" className="mt-1 scroll-mt-28 text-xl font-bold text-slate-900">Deneme Sonuçları</h2>
          </div>
          {studentId && (
            <div className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
              Öğrenci: {studentName || 'Seçilen öğrenci'}
            </div>
          )}
        </div>

        <div className="mt-5 flex border-b border-slate-200" role="tablist" aria-label="Deneme sonuçları görünümleri">
          <button
            type="button"
            role="tab"
            id="exam-results-report-tab"
            aria-selected={activeTab === 'report-cards'}
            aria-controls="exam-results-tab-panel"
            onClick={() => setActiveTab('report-cards')}
            className={`flex-1 border-b-2 px-3 py-3 text-sm font-semibold transition sm:flex-none sm:px-5 ${
              activeTab === 'report-cards'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="inline-flex items-center gap-2"><FileText className="h-4 w-4" aria-hidden="true" /> Karneler</span>
          </button>
          <button
            type="button"
            role="tab"
            id="exam-results-analysis-tab"
            aria-selected={activeTab === 'analysis'}
            aria-controls="exam-results-tab-panel"
            onClick={() => setActiveTab('analysis')}
            className={`flex-1 border-b-2 px-3 py-3 text-sm font-semibold transition sm:flex-none sm:px-5 ${
              activeTab === 'analysis'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span className="inline-flex items-center gap-2"><BarChart2 className="h-4 w-4" aria-hidden="true" /> Analizler</span>
          </button>
        </div>
      </header>

      <div className="space-y-5 p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
          <label className="relative block">
            <span className="sr-only">Sınav adı ara</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Sınav adı ara"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />
          </label>
          <label className="relative block">
            <span className="sr-only">Eğitim yılı filtresi</span>
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <select
              value={academicYear}
              onChange={(event) => setAcademicYear(event.target.value)}
              className="w-full appearance-none rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Tüm eğitim yılları</option>
              {academicYears.map(({value, label}) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>

        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        {error ? null : loading ? (
          <p role="status" className="py-6 text-center text-sm text-slate-500">Sonuçlar yükleniyor…</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <article className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-600">Ortalama başarı</p>
                  <Target className="h-4 w-4 text-blue-600" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                  {overview.averageSuccessPercent === null
                    ? '—'
                    : `%${overview.averageSuccessPercent.toLocaleString('tr-TR', {maximumFractionDigits: 1})}`}
                </p>
              </article>
              <article className="rounded-xl border border-amber-100 bg-amber-50/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-600">En yüksek net</p>
                  <Award className="h-4 w-4 text-amber-700" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{formatNet(overview.highestNet)}</p>
                {overview.highestNetExamTitle && (
                  <p className="mt-1 truncate text-xs text-slate-500" title={overview.highestNetExamTitle}>{overview.highestNetExamTitle}</p>
                )}
              </article>
            </div>
            <section aria-label="Oturumlara göre ortalama net" className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <BarChart2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Ortalama net
              </h3>
              <dl className="mt-3 grid grid-cols-3 gap-2">
                {overview.sectionAverages.map(({key, label, averageNet, count}) => (
                  <div key={key}>
                    <dt className="text-xs font-medium text-slate-600">{label}</dt>
                    <dd className="mt-1 font-bold tabular-nums text-slate-900">{formatNet(averageNet)}</dd>
                    <dd className="text-xs text-slate-500">{count} sınav</dd>
                  </div>
                ))}
              </dl>
            </section>
            <p className="text-xs text-slate-500">
              Başarı yüzdesi ve en yüksek toplam net, iki oturumun sonucu bulunan {overview.validExamCount} geçerli sınavdan hesaplandı.
            </p>

            <div id="exam-results-tab-panel" role="tabpanel" aria-labelledby={activeTab === 'report-cards' ? 'exam-results-report-tab' : 'exam-results-analysis-tab'}>
              {activeTab === 'report-cards' ? (
                visibleResults.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      {results.length === 0 ? 'Henüz deneme sonucu bulunmuyor.' : 'Filtrelere uygun sınav bulunamadı.'}
                    </p>
                    {results.length > 0 && (
                      <button type="button" onClick={resetFilters} className="mt-2 text-sm font-semibold text-blue-700 hover:text-blue-800">
                        Filtreleri temizle
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    {visibleResults.map((result, index) => {
                      const metrics = calculateExamResultMetrics(result.subjects);
                      const change = changesByExamId.get(result.id) ?? null;
                      return (
                        <button
                          key={result.id}
                          type="button"
                          onClick={() => setSelectedResult(result)}
                          aria-haspopup="dialog"
                          className={`grid w-full grid-cols-3 items-center gap-x-2 gap-y-3 px-3 py-3.5 text-left transition hover:bg-blue-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(88px,0.34fr))_minmax(120px,0.4fr)_16px] sm:gap-3 sm:px-4 ${
                            index > 0 ? 'border-t border-slate-100' : ''
                          }`}
                        >
                          <span className="col-span-3 flex min-w-0 items-center gap-3 sm:col-span-1">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                              <FileText className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-slate-900">{result.title}</span>
                              <span className="mt-0.5 block text-xs text-slate-500">{formatExamDate(result.examDate)}</span>
                            </span>
                          </span>
                          <span
                            role="group"
                            aria-label={`Sayısal Net: ${formatSessionNet(metrics.sections.numeric)}`}
                            className="flex min-h-12 min-w-0 flex-col justify-center rounded-lg border border-blue-100 bg-blue-50/70 px-2 py-1.5 sm:px-2.5"
                          >
                            <span className="text-[10px] font-medium leading-tight text-blue-700 sm:text-[11px]">Sayısal Net</span>
                            <strong className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 sm:text-base">
                              {formatSessionNet(metrics.sections.numeric)}
                            </strong>
                          </span>
                          <span
                            role="group"
                            aria-label={`Sözel Net: ${formatSessionNet(metrics.sections.verbal)}`}
                            className="flex min-h-12 min-w-0 flex-col justify-center rounded-lg border border-violet-100 bg-violet-50/70 px-2 py-1.5 sm:px-2.5"
                          >
                            <span className="text-[10px] font-medium leading-tight text-violet-700 sm:text-[11px]">Sözel Net</span>
                            <strong className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 sm:text-base">
                              {formatSessionNet(metrics.sections.verbal)}
                            </strong>
                          </span>
                          <span
                            role="group"
                            aria-label={`Toplam Net: ${formatNet(metrics.totalNet)}`}
                            className="flex min-h-12 min-w-0 flex-col justify-center rounded-lg border border-emerald-100 bg-emerald-50/70 px-2 py-1.5 sm:px-2.5"
                          >
                            <span className="text-[10px] font-medium leading-tight text-emerald-700 sm:text-[11px]">Toplam Net</span>
                            <strong className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 sm:text-base">
                              {formatNet(metrics.totalNet)}
                            </strong>
                          </span>
                          <span className="col-span-2 flex items-center gap-1.5 text-xs sm:col-span-1 sm:justify-end sm:text-right">
                            <span className="text-slate-400 sm:hidden">Önceki sınava göre</span>
                            <span>
                              <span className="hidden text-[10px] text-slate-400 sm:block">Önceki sınava göre</span>
                              <span className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
                                change === null ? 'text-slate-400' : change > 0 ? 'text-emerald-700' : change < 0 ? 'text-rose-700' : 'text-slate-500'
                              }`}>
                                {change === null ? <Minus className="h-3.5 w-3.5" aria-hidden="true" /> : change > 0
                                  ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                  : change < 0 ? <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    : <Minus className="h-3.5 w-3.5" aria-hidden="true" />}
                                {change === null ? '—' : `${change > 0 ? '+' : ''}${formatNet(change)}`}
                              </span>
                            </span>
                          </span>
                          <ChevronRight className="hidden h-4 w-4 justify-self-end text-slate-400 sm:block" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                )
              ) : (
                <section className="overflow-hidden rounded-xl border border-slate-200">
                  <header className="border-b border-slate-100 bg-slate-50 px-4 py-3">
                    <h3 className="text-sm font-semibold text-slate-800">Derslere göre ortalama net</h3>
                    <p className="mt-1 text-xs text-slate-500">Yalnızca altı ders verisi ve soru sayıları geçerli sınavlar kullanılır.</p>
                  </header>
                  {overview.validExamCount === 0 ? (
                    <p className="px-4 py-8 text-center text-sm text-slate-500">Analiz için geçerli sınav sonucu bulunmuyor.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {subjectAverages.map(({key, label, questionCount, averageNet}) => {
                        const width = averageNet === null ? 0 : Math.max(0, Math.min(100, averageNet / questionCount * 100));
                        return (
                          <li key={key} className="px-4 py-3">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm font-medium text-slate-700">{label}</span>
                              <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">
                                {formatNet(averageNet)} <span className="font-normal text-slate-400">/ {questionCount}</span>
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                              <div className="h-full rounded-full bg-blue-500" style={{width: `${width}%`}} />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              )}
            </div>
          </>
        )}
      </div>

      {selectedResult && selectedMetrics && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <button
            type="button"
            className="absolute inset-0 h-full w-full cursor-default"
            onClick={() => setSelectedResult(null)}
            aria-label="Sınav ayrıntılarını kapat"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="exam-result-detail-title"
            className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl"
          >
            <header className="flex items-start gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 id="exam-result-detail-title" className="font-bold text-slate-900">{selectedResult.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{formatExamDate(selectedResult.examDate)}</p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setSelectedResult(null)}
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                aria-label="Kapat"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>

            <div className="overflow-y-auto px-5 py-5 sm:px-6">
              <dl className="grid grid-cols-3 gap-2 sm:gap-3">
                {EXAM_RESULT_SECTIONS.map(({key, label}) => {
                  const section = selectedMetrics.sections[key];
                  return (
                    <div key={key} className="rounded-xl bg-blue-50 p-3">
                      <dt className="text-xs font-medium text-blue-700">{label} net</dt>
                      <dd className="mt-1 font-bold tabular-nums text-slate-900">
                        {key !== 'total' && section.status === 'absent' ? 'Girmedi' : formatNet(section.net)}
                        {section.net !== null && <span className="ml-1 text-sm font-medium text-slate-500">/ {section.questionCount}</span>}
                      </dd>
                    </div>
                  );
                })}
              </dl>
              <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-medium text-slate-500">Başarı yüzdesi</p>
                  <p className="mt-1 font-bold tabular-nums text-slate-900">{selectedMetrics.successPercent === null ? '—' : `%${selectedMetrics.successPercent.toLocaleString('tr-TR', {maximumFractionDigits: 1})}`}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-medium text-slate-500">Sınıf sıralaması</p>
                  <p className="mt-1 font-bold tabular-nums text-slate-900">{rankingLoading ? '…' : formatRank(rankings?.classRank ?? null, rankings?.classParticipantCount ?? 0)}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-medium text-slate-500">Kurum sıralaması</p>
                  <p className="mt-1 font-bold tabular-nums text-slate-900">{rankingLoading ? '…' : formatRank(rankings?.institutionRank ?? null, rankings?.institutionParticipantCount ?? 0)}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs font-medium text-slate-500">Yüzdelik dilim</p>
                  <p className="mt-1 font-bold tabular-nums text-slate-900">{rankingLoading ? '…' : 'Veri yok'}</p>
                </div>
              </div>

              {rankingError && <p role="alert" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{rankingError}</p>}
              <p className="mt-3 text-xs text-slate-500">Toplam net ve sıralama için iki oturumda da geçerli sonuç gerekir.</p>
              {selectedMetrics.hasInvalidScores && (
                <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  Bazı ders sonuçları LGS soru sayılarıyla uyuşmuyor.
                </p>
              )}

              <div className="mt-6 overflow-hidden rounded-xl border border-slate-200">
                <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <h4 className="text-sm font-semibold text-slate-800">Ders sonuçları</h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[400px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500">
                        <th scope="col" className="px-4 py-3">Ders</th>
                        <th scope="col" className="px-3 py-3 text-right">D</th>
                        <th scope="col" className="px-3 py-3 text-right">Y</th>
                        <th scope="col" className="px-3 py-3 text-right">B</th>
                        <th scope="col" className="px-4 py-3 text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedMetrics.subjects.map(({subject, label, blankCount, net, questionCount}) => (
                        <tr key={subject.subjectId}>
                          <th scope="row" className="px-4 py-3 font-medium text-slate-800">
                            {label}
                            {questionCount !== undefined && <span className="ml-1 text-xs font-normal text-slate-400">/ {questionCount}</span>}
                          </th>
                          <td className="px-3 py-3 text-right tabular-nums text-emerald-700">{subject.correct}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-rose-700">{subject.incorrect}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-slate-600">{blankCount ?? '—'}</td>
                          <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-900">{formatNet(net)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </section>
  );
};
