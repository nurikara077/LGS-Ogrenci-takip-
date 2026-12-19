import {useState} from 'react';
import type {DailyTask, ResourceTest} from '../../types';
import {TestHomeworkPicker, useResourceTestCatalog} from '../common/TestHomeworkPicker';
import {refreshTestHomework, testHomeworkRequest} from '../../repositories/supabase/TestHomeworkRepository';

export function LegacyTaskTestConversionPanel({task}: {task: DailyTask}) {
  const [open, setOpen] = useState(false);
  const [tests, setTests] = useState<ResourceTest[]>([]);
  const [evidenceRef, setEvidenceRef] = useState('');
  const [plan, setPlan] = useState<{mode: string; reason?: string; fingerprint?: string; token?: string; expiresAt?: number}>();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [conversionId, setConversionId] = useState<string>();
  const [requestKey, setRequestKey] = useState('');
  const catalog = useResourceTestCatalog(open && !conversionId && !task.testConversionId ? task.resourceId ?? '' : '');
  if (!task.resourceId || (!task.startPage && !conversionId && !task.testConversionId) || task.isPreJoinExempt) return null;

  const draft = {taskId: task.id, evidenceRef,
    testSelections: tests.map((test) => ({resourceTestId: test.id, expectedRevision: test.revision}))};
  const run = async (operation: 'preview' | 'apply' | 'revert') => {
    if (busy) return;
    setBusy(true);
    setStatus('');
    try {
      if (operation === 'preview') {
        setPlan(undefined);
        setPlan(await testHomeworkRequest<typeof plan>('conversion-preview', draft));
        setRequestKey(crypto.randomUUID());
      } else if (operation === 'apply') {
        const result = await testHomeworkRequest<{conversionId: string}>('conversion-apply', {...draft, ...plan, requestKey});
        setConversionId(result.conversionId);
        setPlan(undefined);
        refreshTestHomework();
        setStatus('Dönüşüm kaydedildi.');
      } else {
        await testHomeworkRequest('conversion-revert', {taskId: task.id, conversionId: conversionId ?? task.testConversionId});
        setConversionId(undefined);
        refreshTestHomework();
        setStatus('Dönüşüm geri alındı.');
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Dönüşüm işlemi tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  };
  return <div className="my-2 space-y-2 rounded border p-2 text-sm">
    <button className="underline" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Test eşleştirmesini incele</button>
    {open && <>
      {(conversionId || task.testConversionId) ? <button className="ml-2 rounded border px-2" disabled={busy} onClick={() => void run('revert')}>
        Eşleştirmeyi geri al
      </button> : <>
        <p>Eski kapsam: sayfa {task.startPage}–{task.endPage}. Kontrol: {task.verificationStatus ?? 'PENDING'}.</p>
        <TestHomeworkPicker catalog={catalog} selected={tests} disabled={busy} onSelectionChange={(selected) => {
          setPlan(undefined);
          setTests(selected);
        }} />
        <label className="block">Eşleştirme kanıtı
          <input value={evidenceRef} maxLength={500} className="ml-2 border p-1"
            onChange={(event) => {setEvidenceRef(event.target.value); setPlan(undefined);}} />
        </label>
        <button type="button" className="rounded border px-2" disabled={!tests.length || !evidenceRef.trim() || busy}
          onClick={() => void run('preview')}>Dönüşümü önizle</button>
        {plan && <p role="status">{plan.reason ?? (plan.mode === 'CONVERT'
          ? 'Ödev aynı kimlikle test ödevine dönüştürülebilir.'
          : plan.mode === 'HISTORICAL' ? 'Mevcut ödev ve onayı korunarak tarihsel eşleştirme eklenebilir.'
            : 'Bu ödev için daha önce bir dönüşüm uygulanmış.')}</p>}
        {plan?.token && <button type="button" className="rounded bg-blue-700 px-2 text-white" disabled={busy}
          onClick={() => void run('apply')}>Eşleştirmeyi onayla</button>}
      </>}
      {status && <p role="status">{status}</p>}
    </>}
  </div>;
}
