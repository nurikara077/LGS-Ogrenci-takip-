import {useEffect, useState} from 'react';
import {limitCatalogue, limitCatalogueTestLabel, type LimitCatalogueTest} from '../../utils/limitCataloguePreview';

const MAX_SELECTED_TESTS = 100;

export function LimitCataloguePreview({onClose}: {onClose: () => void}) {
  const [tests, setTests] = useState<LimitCatalogueTest[]>();
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    const request = new AbortController();
    void fetch('/api/data', {
      method:'POST', credentials:'same-origin', cache:'no-store', signal:request.signal,
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:limitCatalogue.action}),
    }).then(async response => {
      if (!response.ok) throw new Error('Test kataloğu bu oturumda açılamadı.');
      const payload: {success:boolean; data:LimitCatalogueTest[]} = await response.json();
      if (!payload.success || !Array.isArray(payload.data)) throw new Error('Test kataloğu okunamadı.');
      if (!request.signal.aborted) setTests(payload.data);
    }).catch(reason => {
      if (!request.signal.aborted) setError(reason instanceof Error ? reason.message : 'Katalog yüklenemedi.');
    });
    return () => request.abort();
  }, []);

  const totalQuestions = tests?.reduce((sum, test) => sum + test.questions, 0);
  const selectedQuestions = tests?.reduce((sum, test) => selected.includes(test.id) ? sum + test.questions : sum, 0);
  return <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
    <legend className="px-1 font-semibold">Limit test kataloğu · 8-A</legend>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-slate-600">Önizleme seçimleri ödeve kaydedilmez.</p>
      <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Kataloğu kapat</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!tests && !error && <p role="status">Testler yükleniyor…</p>}
    {tests && <div className="space-y-2">
      <p className="text-sm">{tests.length} test · {totalQuestions} soru</p>
      <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
        {tests.map(test => {
          const checked = selected.includes(test.id);
          return <label key={test.id} className="flex cursor-pointer items-center gap-2 p-2 text-sm">
            <input type="checkbox" checked={checked} disabled={!checked && selected.length >= MAX_SELECTED_TESTS}
              onChange={event => setSelected(previous => event.target.checked
                ? [...previous, test.id] : previous.filter(id => id !== test.id))} />
            <span>{limitCatalogueTestLabel(test)}</span>
          </label>;
        })}
      </div>
      <p aria-live="polite" className="text-sm font-medium">Seçilen {selected.length} test · {selectedQuestions} soru</p>
      {selected.length >= MAX_SELECTED_TESTS && <p className="text-sm">Bir ödevde en fazla {MAX_SELECTED_TESTS} test seçilebilir.</p>}
    </div>}
  </fieldset>;
}
