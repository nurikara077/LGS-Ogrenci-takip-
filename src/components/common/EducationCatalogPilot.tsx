import {useEffect, useId, useState, type FormEvent} from 'react';
import {educationGrades, type EducationLevel} from '../../utils/educationLevel';

const labels: Record<EducationLevel, string> = {MIDDLE_SCHOOL: 'Ortaokul', HIGH_SCHOOL: 'Lise'};
type CatalogClass = {id: string; name: string; gradeLevel: number; academicYear: string};
type Catalog = {
  educationLevel: EducationLevel;
  classes: CatalogClass[];
  subjectCount: number;
  resourceCount: number;
};

async function request<T>(action: string, fields: Record<string, unknown> = {}, signal?: AbortSignal) {
  const response = await fetch('/api/data', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action, ...fields}),
    signal,
  });
  const result = await response.json() as {success?: boolean; data?: T; error?: string};
  if (!response.ok || !result.success || result.data == null) {
    throw new Error(result.error || 'Kademe kataloğuna şu anda erişilemiyor.');
  }
  return result.data;
}

export function EducationCatalogPilot({
  activeLevel, canCreateClass, alwaysOpen = false,
}: {
  activeLevel: EducationLevel;
  canCreateClass: boolean;
  alwaysOpen?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const panelId = useId();
  const open = alwaysOpen || expanded;

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setCatalog(null);
    request<Catalog>('education-level-catalog', {}, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        if (data?.educationLevel !== activeLevel) throw new Error('Kademe değişti. Kataloğu yeniden açın.');
        setCatalog(data);
      })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, [open, activeLevel, reload]);

  const createClass = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await request<{educationLevel: EducationLevel; class: CatalogClass}>('education-level-class-create', {
        expectedLevel: activeLevel,
        data: {name: fields.get('name'), gradeLevel: Number(fields.get('grade')), academicYear: fields.get('year')},
      });
      if (result?.educationLevel !== activeLevel) throw new Error('Kademe değişti. Sınıf listesini yenileyin.');
      form.reset();
      setReload(value => value + 1);
      setNotice(result.class.name + ' oluşturuldu.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Sınıf oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const grades = educationGrades(activeLevel);

  return (
    <section className="mx-auto my-3 w-[calc(100%-2rem)] max-w-5xl rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      {!alwaysOpen && <button type="button" aria-expanded={open} aria-controls={panelId}
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        onClick={() => { setError(''); setNotice(''); setExpanded(value => !value); }}>
        {open ? 'Kademe kataloğunu kapat' : 'Kademe kataloğu'}
      </button>}
      <div id={panelId} hidden={!open} className="mt-4 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">{labels[activeLevel]} kataloğu</h2>
        {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
        {notice && <p role="status" className="text-sm font-medium text-green-800">{notice}</p>}
        {activeLevel && !catalog && !error && <p role="status" className="text-sm text-slate-600">Katalog yükleniyor…</p>}
        {activeLevel && catalog?.educationLevel === activeLevel && (
          <>
            <p className="text-sm text-slate-600">{catalog.subjectCount} ders · {catalog.resourceCount} kaynak</p>
            <h3 className="font-medium text-slate-900">Sınıflar</h3>
            {catalog.classes.length ? (
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 px-3 text-sm">
                {catalog.classes.map(item => (
                  <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-slate-600">{item.gradeLevel}. sınıf · {item.academicYear}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-600">Bu kademede henüz aktif sınıf yok.</p>}
            {canCreateClass && (
              <form onSubmit={event => void createClass(event)} className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-4">
                <label className="grid gap-1 text-sm">Sınıf adı
                  <input name="name" maxLength={100} required className="rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <label className="grid gap-1 text-sm">Sınıf seviyesi
                  <select name="grade" className="rounded-lg border border-slate-300 px-3 py-2">
                    {grades.map(grade => <option key={grade} value={grade}>{grade}. sınıf</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">Eğitim yılı
                  <input name="year" pattern="[0-9]{4}-[0-9]{4}" placeholder="2026-2027" required
                    className="rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <button type="submit" disabled={busy} className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                  Sınıf oluştur
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </section>
  );
}
