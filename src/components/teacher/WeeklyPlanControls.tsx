import {useEffect, useId, useState, type FormEvent} from 'react';
import {getDataStore} from '../../repositories';
import type {WeeklyPlan} from '../../types';
import {formatDateInputTR} from '../../utils/dateUtils';

type PlanDraft = {
  id?: string;
  title: string;
  weekStartDate: string;
  weekEndDate: string;
};

const inputClass = 'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';

export function WeeklyPlanControls({studentId, start, end}: {studentId: string; start: string; end: string}) {
  const repository = getDataStore().weeklyPlans;
  const [weeklyPlans, setWeeklyPlans] = useState<WeeklyPlan[]>();
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [draft, setDraft] = useState<PlanDraft>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const headingId = useId();
  const plans = (weeklyPlans ?? [])
    .filter((plan) => plan.studentId === studentId && plan.weekStartDate <= end && plan.weekEndDate >= start)
    .sort((a, b) => a.weekStartDate.localeCompare(b.weekStartDate) || a.createdAt.localeCompare(b.createdAt));

  useEffect(() => {
    let active = true;
    setLoadError(false);
    void repository.getAll().then((rows) => {
      if (active) setWeeklyPlans(rows);
    }).catch(() => {
      if (active) setLoadError(true);
    });
    return () => { active = false; };
  }, [repository, loadAttempt]);

  function openPlan(plan?: WeeklyPlan) {
    setError('');
    setMessage('');
    setDraft({
      id: plan?.id,
      title: plan?.title ?? '',
      weekStartDate: plan?.weekStartDate ?? start,
      weekEndDate: plan?.weekEndDate ?? end,
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    setError('');
    if (draft.weekEndDate < draft.weekStartDate) {
      setError('Bitiş tarihi başlangıç tarihinden önce olamaz.');
      return;
    }
    setSaving(true);
    try {
      const {id, title, weekStartDate, weekEndDate} = draft;
      const input = {studentId, title: title.trim(), weekStartDate, weekEndDate};
      const saved = id
        ? await repository.update(id, input)
        : await repository.create({...input, createdAt: new Date().toISOString()});
      setWeeklyPlans((previous) => [...(previous ?? []).filter((plan) => plan.id !== saved.id), saved]);
      setDraft(undefined);
      setMessage(id ? 'Haftalık plan güncellendi.' : 'Haftalık plan kaydedildi.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Haftalık plan kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby={headingId} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="font-semibold text-slate-900">Haftalık Planlar</h2>
        {weeklyPlans && !draft && (
          <button type="button" onClick={() => openPlan()} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800">
            Plan Ekle
          </button>
        )}
      </div>
      {loadError && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-red-800">Haftalık planlar yüklenemedi.</p>
          <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-800">
            Yeniden Yükle
          </button>
        </div>
      )}
      {!weeklyPlans && !loadError && <p role="status" className="text-sm text-slate-600">Haftalık planlar yükleniyor…</p>}
      {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
      {plans.length > 0 ? (
        <ul className="divide-y divide-slate-200">
          {plans.map((plan) => (
            <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">{plan.title || 'Başlıksız plan'}</p>
                <p className="text-xs text-slate-600">{formatDateInputTR(plan.weekStartDate)} – {formatDateInputTR(plan.weekEndDate)}</p>
              </div>
              {!draft && (
                <button type="button" onClick={() => openPlan(plan)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                  Düzenle
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : weeklyPlans && !draft && <p className="text-sm text-slate-600">Bu haftaya ait plan yok.</p>}
      {draft && (
        <form onSubmit={submit} className="space-y-3 border-t border-slate-200 pt-3">
          <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-sm font-medium">
              <span>Plan başlığı</span>
              <input className={inputClass} value={draft.title} onChange={(event) => setDraft({...draft, title: event.target.value})} />
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>Başlangıç tarihi</span>
              <input type="date" required className={inputClass} value={draft.weekStartDate} onChange={(event) => setDraft({...draft, weekStartDate: event.target.value})} />
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>Bitiş tarihi</span>
              <input type="date" required min={draft.weekStartDate} className={inputClass} value={draft.weekEndDate} onChange={(event) => setDraft({...draft, weekEndDate: event.target.value})} />
            </label>
          </fieldset>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">
              {saving ? 'Kaydediliyor…' : draft.id ? 'Değişiklikleri Kaydet' : 'Planı Kaydet'}
            </button>
            <button type="button" disabled={saving} onClick={() => setDraft(undefined)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
              Vazgeç
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
