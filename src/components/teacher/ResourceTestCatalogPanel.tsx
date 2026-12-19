import {useEffect, useState} from 'react';
import type {ResourceTest, ResourceTopic} from '../../types';
import {testHomeworkRequest} from '../../repositories/supabase/TestHomeworkRepository';

export function ResourceTestCatalogPanel({resourceId, topics, onCatalogChanged}: {
  resourceId: string; topics: ResourceTopic[]; onCatalogChanged?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ResourceTest[]>([]);
  const [editing, setEditing] = useState<ResourceTest>();
  const [revision, refresh] = useState(0);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void testHomeworkRequest<ResourceTest[]>('catalog', {resourceId}, controller.signal)
      .then((tests) => { if (!controller.signal.aborted) setRows(tests); })
      .catch((error) => { if (!controller.signal.aborted) setStatus(error.message); });
    return () => controller.abort();
  }, [open, resourceId, revision]);

  return <section className="space-y-3 rounded-lg border p-3">
    <button type="button" className="font-semibold" aria-expanded={open} onClick={() => setOpen(!open)}>Test kataloğu</button>
    {open && <>
      {rows.length > 0 && <ul className="space-y-2">
        {rows.map((test) => <li key={test.id}>
          <button type="button" className="underline" onClick={() => setEditing(test)}>
            {test.topicName} · Test {test.testNumber} · {test.questionCount} soru ·
            {test.state === 'PUBLISHED' ? ' Yayımlandı' : test.state === 'DRAFT' ? ' Taslak' : ' Arşivde'}
          </button>
        </li>)}
      </ul>}
      {editing && <button type="button" className="underline" onClick={() => setEditing(undefined)}>Yeni test ekle</button>}
      <form key={editing?.id ?? `new-${revision}`} className="grid gap-2 sm:grid-cols-2" onSubmit={async (event) => {
        event.preventDefault();
        if (saving) return;
        const form = new FormData(event.currentTarget);
        setSaving(true);
        setStatus('');
        try {
          const numberOrUndefined = (name: string) => form.get(name) ? Number(form.get(name)) : undefined;
          await testHomeworkRequest('catalog-save', {
            resourceId, id: editing?.id, expectedRevision: editing?.revision,
            topicId: editing?.resourceTopicId ?? form.get('topicId'),
            unitName: form.get('unitName'),
            testNumber: editing?.testNumber ?? numberOrUndefined('testNumber'),
            questionCount: numberOrUndefined('questionCount'), startPage: numberOrUndefined('startPage'),
            endPage: numberOrUndefined('endPage'), evidenceRef: form.get('evidenceRef'), state: form.get('state'),
          });
          setEditing(undefined);
          refresh((value) => value + 1);
          onCatalogChanged?.();
          setStatus('Test kaydedildi.');
        } catch (error) {
          setStatus(error instanceof Error ? error.message : 'Test kaydedilemedi.');
        } finally {
          setSaving(false);
        }
      }}>
        <label>Konu <select name="topicId" required defaultValue={editing?.resourceTopicId ?? ''} disabled={Boolean(editing)} className="block border p-1">
          <option value="">Konu seçin</option>
          {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
        </select></label>
        <label>Ünite <input name="unitName" maxLength={120} defaultValue={editing?.unitName ?? ''} className="block border p-1" /></label>
        <label>Test numarası <input name="testNumber" type="number" min={1} required defaultValue={editing?.testNumber}
          disabled={Boolean(editing)} className="block border p-1" /></label>
        <label>Soru sayısı <input name="questionCount" type="number" min={1} required defaultValue={editing?.questionCount} className="block border p-1" /></label>
        <label>İlk sayfa <input name="startPage" type="number" min={1} defaultValue={editing?.startPage ?? ''} className="block border p-1" /></label>
        <label>Son sayfa <input name="endPage" type="number" min={1} defaultValue={editing?.endPage ?? ''} className="block border p-1" /></label>
        <label>Doğrulanan fotoğraf veya baskı referansı <input name="evidenceRef" maxLength={500} className="block w-full border p-1" /></label>
        <label>Durum <select name="state" defaultValue="DRAFT" className="block border p-1">
          <option value="DRAFT">Taslak</option><option value="PUBLISHED">Yayımla</option><option value="ARCHIVED">Arşivle</option>
        </select></label>
        <button type="submit" className="justify-self-start rounded bg-blue-700 px-3 py-1 text-white" disabled={saving}>Testi kaydet</button>
      </form>
      {status && <p role="status">{status}</p>}
    </>}
  </section>;
}
