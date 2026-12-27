import React, {useEffect, useState} from 'react';
import {useApp} from '../../context/AppContext';

type MembershipReviewRow = {
  id: string;
  student_id: string;
  class_id: string;
  left_at: string | null;
  verification_status: 'NEEDS_REVIEW';
  evidence: string | null;
};

function isMembershipReviewRow(value: unknown): value is MembershipReviewRow {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string'
    && typeof row.student_id === 'string'
    && typeof row.class_id === 'string'
    && (row.left_at === null || typeof row.left_at === 'string')
    && row.verification_status === 'NEEDS_REVIEW'
    && (row.evidence === null || typeof row.evidence === 'string');
}

export const AdminStudentMembershipsView: React.FC = () => {
  const {currentUser, studentProfiles, classes, users} = useApp();
  const [rows, setRows] = useState<MembershipReviewRow[]>([]);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [listState, setListState] = useState<'loading' | 'ready' | 'error' | 'denied'>('loading');
  const reloadList = () => {
    setListState('loading');
    setError(undefined);
    setRevision(value => value + 1);
  };

  const loadRows = async (signal?: AbortSignal) => {
    const response = await fetch('/api/admin-student-class-memberships', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({action: 'list'}),
    });
    if (response.status === 401 || response.status === 403) {
      if (!signal?.aborted) setListState('denied');
      return;
    }
    if (!response.ok) throw new Error('Katılım kayıtları yüklenemedi.');
    const payload = await response.json();
    if (payload?.success !== true || !Array.isArray(payload.data)
      || !payload.data.every(isMembershipReviewRow)) {
      throw new Error('Geçersiz katılım listesi.');
    }
    if (!signal?.aborted) {
      setRows(payload.data);
      setListState('ready');
    }
  };

  useEffect(() => {
    if (currentUser.role !== 'INSTITUTE_ADMIN') return;
    const controller = new AbortController();
    setListState('loading');
    void loadRows(controller.signal).catch(() => {
      if (!controller.signal.aborted) setListState('error');
    });
    return () => controller.abort();
  }, [currentUser.role, currentUser.id, revision]);

  const verifyMembership = async (row: MembershipReviewRow) => {
    const date = dates[row.id];
    const proof = evidence[row.id]?.trim();
    if (!date || !proof || proof.length > 500) {
      setError('Doğrulama için katılım tarihi ve en fazla 500 karakterlik kanıt açıklaması gereklidir.');
      return;
    }
    setBusyId(row.id);
    setError(undefined);
    setNotice(undefined);
    try {
      const response = await fetch('/api/admin-student-class-memberships', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'verify',
          membershipId: row.id,
          joinedAt: `${date}T00:00:00.000Z`,
          evidence: proof,
        }),
      });
      const payload = await response.json() as {success?: unknown; error?: unknown};
      if (!response.ok || payload.success !== true) {
        throw new Error(typeof payload.error === 'string' ? payload.error : 'Katılım tarihi doğrulanamadı.');
      }
      setNotice('Katılım tarihi kanıtıyla birlikte doğrulandı ve denetim kaydına eklendi.');
      reloadList();
    } catch (verifyError: unknown) {
      setError(verifyError instanceof Error ? verifyError.message : 'Katılım tarihi doğrulanamadı.');
    } finally {
      setBusyId(undefined);
    }
  };

  if (currentUser.role !== 'INSTITUTE_ADMIN') return null;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="rounded-2xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-bold text-slate-900">Öğrenci Sınıf Katılım Tarihleri</h1>
        <p className="mt-2 text-sm text-slate-600">
          Bilinmeyen eski tarihler otomatik tahmin edilmez. Yalnızca kayıt kanıtıyla doğrulanabilen başlangıç tarihlerini onaylayın.
        </p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <section className="space-y-3">
        {listState === 'loading' ? (
          <p role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Kayıtlar yükleniyor...</p>
        ) : listState === 'denied' ? (
          <p role="alert">Katılım kayıtlarına erişim doğrulanamadı. Oturumunuzu ve yetkinizi kontrol edin.</p>
        ) : listState === 'error' ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p role="alert">Katılım kayıtları yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.</p>
            <button type="button" className="mt-3 rounded-lg border bg-white px-4 py-2 font-semibold" onClick={reloadList}>Tekrar dene</button>
          </div>
        ) : rows.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Doğrulama bekleyen üyelik kaydı yok.</p>
        ) : rows.map((row) => {
          const student = studentProfiles.find((profile) => profile.id === row.student_id);
          const studentName = users.find((user) => user.id === student?.userId)?.fullName || row.student_id;
          const className = classes.find((classItem) => classItem.id === row.class_id)?.name || row.class_id;
          return (
            <article key={row.id} className="rounded-2xl border border-amber-200 bg-white p-5">
              <div className="mb-4">
                <h2 className="font-semibold text-slate-900">{studentName} · {className}</h2>
                <p className="mt-1 text-xs text-amber-800">Başlangıç tarihi bilinmiyor; doğrulanana kadar geçmiş ödev uygunluğu yönetici incelemesindedir.</p>
                {row.left_at && <p className="mt-1 text-xs text-slate-500">Sınıftan ayrılma: {row.left_at.slice(0, 10)}</p>}
              </div>
              <div className="grid gap-3 md:grid-cols-[1fr_2fr_auto]">
                <label className="text-xs font-medium text-slate-700">
                  Kanıtlanan katılım tarihi
                  <input
                    type="date"
                    value={dates[row.id] || ''}
                    onChange={(event) => setDates((previous) => ({...previous, [row.id]: event.target.value}))}
                    className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Doğrulama kanıtı
                  <input
                    type="text"
                    maxLength={500}
                    value={evidence[row.id] || ''}
                    onChange={(event) => setEvidence((previous) => ({...previous, [row.id]: event.target.value}))}
                    placeholder="Örn. kayıt formu veya okul kayıt belgesi"
                    className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void verifyMembership(row)}
                  disabled={Boolean(busyId)}
                  className="self-end rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busyId === row.id ? 'Kaydediliyor...' : 'Tarihi doğrula'}
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
};
