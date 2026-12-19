import {educationLevelPortalEnabled} from '../../hooks/useEducationLevelPortal';
import {useEffect, useId, useState} from 'react';
import type {ResourceTest} from '../../types';
import {testHomeworkRequest} from '../../repositories/supabase/TestHomeworkRepository';

const MAX_SELECTED_TESTS = 100;

type CatalogResult =
  | {resourceId: string; classId: string; rows: ResourceTest[]; closedTopics: string[]; error?: never}
  | {resourceId: string; classId: string; rows?: never; closedTopics?: never; error: string};

export function useResourceTestCatalog(resourceId: string, refresh = 0, classId = '') {
  const [result, setResult] = useState<CatalogResult>();

  useEffect(() => {
    if (!resourceId) return;
    const controller = new AbortController();
    void Promise.all([
      testHomeworkRequest<ResourceTest[]>('catalog', {resourceId}, controller.signal),
      classId ? testHomeworkRequest<string[]>('closed-topics', {resourceId, classId}, controller.signal) : Promise.resolve([]),
    ]).then(([rows, closedTopics]) => {
        if (!controller.signal.aborted) setResult({resourceId, classId, closedTopics,
          rows: rows.filter((test) => test.state === 'PUBLISHED')});
      }).catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({resourceId, classId, error: error instanceof Error ? error.message : 'Testler yüklenemedi.'});
        }
      });
    return () => controller.abort();
  }, [resourceId, refresh, classId]);

  return result?.resourceId === resourceId && result.classId === classId ? result : undefined;
}

export function TestHomeworkPicker({catalog, selected, onSelectionChange, disabled = false}: {
  catalog: CatalogResult | undefined;
  selected: ResourceTest[];
  onSelectionChange: (tests: ResourceTest[]) => void;
  disabled?: boolean;
}) {
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const topicSelectId = useId();

  if (!catalog) return <p role="status">Testler yükleniyor…</p>;
  if (!catalog.rows) return <p role="alert">{catalog.error}</p>;
  if (!catalog.rows.length) return <p>Bu kitapta yayımlanmış test bulunmuyor.</p>;

  const topics = new Map<string, ResourceTest[]>();
  for (const test of catalog.rows) {
    const tests = topics.get(test.resourceTopicId);
    if (tests) tests.push(test);
    else topics.set(test.resourceTopicId, [test]);
  }
  const selectedIds = new Set(selected.map((test) => test.id));
  const selectionFull = selected.length >= MAX_SELECTED_TESTS;
  const selectedQuestions = selected.reduce((sum, test) => sum + test.questionCount, 0);
  if (educationLevelPortalEnabled) return <fieldset disabled={disabled} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
    <legend className="px-1 text-sm font-semibold text-slate-900">Konular ve testler</legend>
    {[...topics].map(([topicId, tests]) => {
      const {unitName, topicName, topicStartPage, topicEndPage} = tests[0];
      const closed = catalog.closedTopics?.includes(topicId) ?? false;
      const label = unitName && unitName !== topicName ? `${unitName} · ${topicName}` : topicName;
      const questionCount = tests.reduce((sum, test) => sum + test.questionCount, 0);
      const remaining = tests.filter((test) => !selectedIds.has(test.id));
      const selectedCount = tests.length - remaining.length;
      const expanded = selectedTopicId === topicId;
      const panelId = `${topicSelectId}-${topicId}`;
      return <div key={topicId} className="rounded-xl border border-slate-200 bg-white">
        <button type="button" aria-expanded={expanded} aria-controls={panelId}
          onClick={() => setSelectedTopicId(expanded ? '' : topicId)}
          className="flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-blue-600">
          <span className="font-semibold text-slate-900">{label}</span>
          <span className="text-slate-600">{tests.length} test · {questionCount} soru
            {closed && <span className="ml-2 font-semibold text-emerald-800">Konu tamamlandı</span>}
            {selectedCount > 0 && <span className="ml-2 font-semibold text-blue-700">{selectedCount} seçildi</span>}</span>
        </button>
        <div id={panelId} hidden={!expanded} className="space-y-2 border-t border-slate-100 p-3 text-sm">
          {topicStartPage != null && topicEndPage != null && <p className="font-medium">Konu sayfaları {topicStartPage}–{topicEndPage}</p>}
          {closed && <p className="text-emerald-800">Bu konunun tüm testleri sınıftaki öğrencilere verildi.</p>}
          {!closed && <button type="button" disabled={selected.length + remaining.length > MAX_SELECTED_TESTS}
            className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-blue-700 disabled:opacity-50"
            onClick={() => onSelectionChange(remaining.length
              ? [...selected, ...remaining]
              : selected.filter((test) => test.resourceTopicId !== topicId))}>
            {remaining.length ? 'Konudaki tüm testleri seç' : 'Konunun seçimini kaldır'}
          </button>}
          {tests.map((test) => <label key={test.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
            <input type="checkbox" checked={selectedIds.has(test.id)} disabled={closed || (selectionFull && !selectedIds.has(test.id))}
              onChange={(event) => onSelectionChange(event.target.checked
                ? [...selected, test]
                : selected.filter((item) => item.id !== test.id))} />
            <span>Test {test.testNumber} · {test.questionCount} soru
              {test.startPage != null && test.endPage != null ? ` · s. ${test.startPage}–${test.endPage}` : ''}</span>
          </label>)}
          {!closed && selected.length + remaining.length > MAX_SELECTED_TESTS && <p>Bir ödevde en fazla {MAX_SELECTED_TESTS} test seçilebilir.</p>}
        </div>
      </div>;
    })}
    <p aria-live="polite" className="font-semibold text-slate-900">
      Seçilen toplam {selected.length} test · {selectedQuestions} soru
    </p>
  </fieldset>;

  const tests = topics.get(selectedTopicId);
  const selectedTopic = tests?.[0];
  const closed = catalog.closedTopics.includes(selectedTopicId);
  const remaining = tests?.filter((test) => !selectedIds.has(test.id)) ?? [];
  const canSelectTopic = selected.length + remaining.length <= MAX_SELECTED_TESTS;

  return <fieldset disabled={disabled} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
    <legend className="px-1 text-sm font-semibold text-slate-900">Ödev Konusu</legend>
    <label htmlFor={topicSelectId} className="block text-xs font-semibold text-slate-700">Konu</label>
    <select id={topicSelectId} value={tests ? selectedTopicId : ''}
      onChange={(event) => setSelectedTopicId(event.target.value)}
      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
      <option value="">Konu seçin...</option>
      {[...topics].map(([topicId, topicTests]) => {
        const {unitName, topicName} = topicTests[0];
        const label = unitName && unitName !== topicName ? `${unitName} · ${topicName}` : topicName;
        const selectedCount = topicTests.filter((test) => selectedIds.has(test.id)).length;
        return <option key={topicId} value={topicId}>
          {label}{catalog.closedTopics.includes(topicId) ? ' · Konu tamamlandı' : ''}
          {selectedCount > 0 ? ` · ${selectedCount} test seçildi` : ''}
        </option>;
      })}
    </select>
    {selectedTopic && tests && <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <p className="font-medium">
        {selectedTopic.topicStartPage != null && selectedTopic.topicEndPage != null &&
          `Konu sayfaları ${selectedTopic.topicStartPage}–${selectedTopic.topicEndPage} · `}
        {tests.length} test · {tests.reduce((sum, test) => sum + test.questionCount, 0)} soru
      </p>
      {closed && <p className="text-emerald-800">Bu konunun tüm testleri sınıftaki öğrencilere verildi.</p>}
      {!closed && <button type="button" disabled={!canSelectTopic}
        className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-blue-700 disabled:opacity-50"
        onClick={() => onSelectionChange(remaining.length
          ? [...selected, ...remaining]
          : selected.filter((test) => test.resourceTopicId !== selectedTopicId))}>
        {remaining.length ? 'Konudaki tüm testleri seç' : 'Konunun seçimini kaldır'}
      </button>}
      {tests.map((test) => <label key={test.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
        <input type="checkbox" checked={selectedIds.has(test.id)} disabled={closed || (selectionFull && !selectedIds.has(test.id))}
          onChange={(event) => onSelectionChange(event.target.checked
            ? [...selected, test]
            : selected.filter((item) => item.id !== test.id))} />
        <span>Test {test.testNumber} · {test.questionCount} soru
          {test.startPage != null && test.endPage != null ? ` · s. ${test.startPage}–${test.endPage}` : ''}</span>
      </label>)}
      {!closed && !canSelectTopic && <p>Bir ödevde en fazla {MAX_SELECTED_TESTS} test seçilebilir.</p>}
    </div>}
    <p aria-live="polite" className="font-semibold text-slate-900">
      Seçilen toplam {selected.length} test · {selectedQuestions} soru
    </p>
  </fieldset>;
}
