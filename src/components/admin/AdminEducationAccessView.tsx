import {useEffect, useState, type FormEvent} from 'react';
import type {EducationLevel} from '../../utils/educationLevel';

const levelLabels: Record<EducationLevel, string> = {MIDDLE_SCHOOL: 'Ortaokul', HIGH_SCHOOL: 'Lise'};
const educationLevels: EducationLevel[] = ['MIDDLE_SCHOOL', 'HIGH_SCHOOL'];
const roleLabels: Record<string, string> = {ADMIN: 'Yönetici', TEACHER: 'Öğretmen', STUDENT: 'Öğrenci'};

type AccountAccess = {
  id: string;
  displayName: string;
  email: string | null;
  role: string;
  levels: EducationLevel[];
};
type AccountPage = {accounts: AccountAccess[]; nextCursor: string | null};
type AccessChange = Pick<AccountAccess, 'id' | 'levels'>;

async function request<T>(action: string, fields: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/auth', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action, ...fields}), signal,
  });
  const payload = await response.json() as {success?: boolean; data?: T; error?: string};
  if (!response.ok || payload.success !== true || !payload.data) {
    throw new Error(payload.error || 'Kademe yetkileri alınamadı.');
  }
  return payload.data;
}

export function AdminEducationAccessView({currentUserId, onOwnAccessChanged}: {
  currentUserId: string;
  onOwnAccessChanged: () => void;
}) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({search: '', cursors: [null] as (string | null)[]});
  const [page, setPage] = useState<AccountPage>();
  const [selectedId, setSelectedId] = useState<string>();
  const [draft, setDraft] = useState<EducationLevel[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const account = page?.accounts.find(row => row.id === selectedId);

  useEffect(() => {
    const controller = new AbortController();
    request<AccountPage>('education-access-list', {
      search: query.search, after: query.cursors[query.cursors.length - 1],
    }, controller.signal).then(
      result => { if (!controller.signal.aborted) setPage(result); },
      reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Hesaplar alınamadı.'); },
    );
    return () => controller.abort();
  }, [query]);

  function loadPage(searchTerm: string, cursors: (string | null)[]) {
    setPage(undefined);
    setSelectedId(undefined);
    setError('');
    setNotice('');
    setQuery({search: searchTerm, cursors});
  }

  function selectAccount(selected: AccountAccess) {
    setSelectedId(selected.id);
    setDraft(selected.levels);
    setError('');
    setNotice('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await request<AccessChange>('education-access-save', {
        id: account.id, levels: draft, expectedLevels: account.levels,
      });
      setPage(previous => previous && ({
        ...previous, accounts: previous.accounts.map(row => row.id === result.id ? {...row, levels: result.levels} : row),
      }));
      setDraft(result.levels);
      setNotice('Kademe yetkileri kaydedildi.');
      if (result.id === currentUserId) onOwnAccessChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Kademe yetkileri kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  const changed = account && (draft.length !== account.levels.length || draft.some(level => !account.levels.includes(level)));
  const wouldRemoveOwnAccess = account?.id === currentUserId && draft.length === 0;

  return (
    <section aria-label="Kurum hesapları" className="space-y-4">
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        if (!saving) loadPage(search.trim(), [null]);
      }}>
        <label className="grid w-full max-w-sm gap-1 text-sm font-semibold">
          Ad veya e-posta
          <input value={search} onChange={event => setSearch(event.target.value)} maxLength={120} disabled={saving}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal" />
        </label>
        <button type="submit" disabled={saving} className="tarhan-button tarhan-button-secondary">Hesap ara</button>
      </form>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
      {!page && !error && <p role="status" className="text-sm text-slate-600">Kurum hesapları yükleniyor…</p>}
      {page && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-2">
            {!page.accounts.length && <p className="text-sm text-slate-600">Aramanıza uyan hesap bulunamadı.</p>}
            <ul className="max-h-[32rem] divide-y divide-slate-200 overflow-auto rounded-xl border border-slate-200 bg-white">
              {page.accounts.map(row => (
                <li key={row.id}>
                  <button type="button" onClick={() => selectAccount(row)} disabled={saving}
                    aria-pressed={row.id === selectedId}
                    className="block w-full px-4 py-3 text-left hover:bg-slate-50 aria-pressed:bg-blue-50">
                    <span className="block font-semibold">{row.displayName}</span>
                    <span className="block break-words text-sm text-slate-600">{row.email}</span>
                    <span className="block text-sm text-slate-600">
                      {roleLabels[row.role] ?? row.role} · {row.levels.map(level => levelLabels[level]).join(', ') || 'Kademe yetkisi yok'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              {query.cursors.length > 1 && (
                <button type="button" disabled={saving} onClick={() => loadPage(query.search, query.cursors.slice(0, -1))}
                  className="tarhan-button tarhan-button-secondary">Önceki hesaplar</button>
              )}
              {page.nextCursor && (
                <button type="button" disabled={saving} onClick={() => loadPage(query.search, [...query.cursors, page.nextCursor])}
                  className="tarhan-button tarhan-button-secondary">Sonraki hesaplar</button>
              )}
            </div>
          </div>
          {account && (
            <form onSubmit={event => void save(event)}
              className="self-start space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <fieldset disabled={saving} className="space-y-3">
                <legend className="mb-2 text-lg font-semibold">{account.displayName}</legend>
                {educationLevels.map(level => (
                  <label key={level} className="flex items-center gap-3">
                    <input type="checkbox" checked={draft.includes(level)}
                      onChange={event => {
                        const checked = event.currentTarget.checked;
                        setDraft(previous => checked ? [...previous, level] : previous.filter(value => value !== level));
                        setNotice('');
                      }} />
                    {levelLabels[level]}
                  </label>
                ))}
              </fieldset>
              {wouldRemoveOwnAccess && <p className="text-sm text-slate-600">Kendi hesabınızda en az bir kademe seçin.</p>}
              <button type="submit" disabled={!changed || saving || wouldRemoveOwnAccess}
                className="tarhan-button tarhan-button-primary">
                {saving ? 'Kaydediliyor…' : 'Yetkileri kaydet'}
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
