import {useModalKeyboard} from '../../hooks/useModalKeyboard';
import {useRef, useState} from 'react';
import type {DailyTask} from '../../types';
import {refreshTestHomework, testHomeworkRequest} from '../../repositories/supabase/TestHomeworkRepository';

export function TestHomeworkSubmissionForm({task, onClose, onSuccess}: {task: DailyTask; onClose: () => void; onSuccess?: () => void}) {
  const tests = (task.tests ?? []).filter((item) => item.origin === 'ASSIGNED');
  const questions = tests.reduce((sum, test) => sum + test.questionCount, 0);
  const locked = task.verificationStatus === 'VERIFIED' || task.isPreJoinExempt === true;
  const requestKey = useRef<string | undefined>(undefined);
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const dialog=useModalKeyboard<HTMLElement>(true,onClose,saving);
  async function completeHomework() {
    if (!tests.length || locked || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError('');
    requestKey.current ??= crypto.randomUUID();
    try {
      await testHomeworkRequest('submit', {taskId: task.id, completeAll: true, requestKey: requestKey.current});
      refreshTestHomework();
      onSuccess?.();
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Ödev tamamlanamadı.');
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
    <section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Ödev teslimi" className="modal-readable max-h-[90dvh] overflow-y-auto w-full max-w-md space-y-4 rounded-xl bg-white p-5">
      <h2 className="font-bold">Ödev teslimi</h2>
      {tests.length > 0 ? <p>{tests.length} test · {questions} soru</p> : <p>Atanan test bilgisi alınamadı.</p>}
      {locked && <p>{task.isPreJoinExempt ? 'Bu ödevden muafsınız.' : 'Bu ödev tamamlandı.'}</p>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {!locked && tests.length > 0 && <button type="button" disabled={saving}
          className="tarhan-button tarhan-button-primary" onClick={() => void completeHomework()}>
          {saving ? 'Kaydediliyor…' : 'Ödevin tamamını yaptım'}
        </button>}
        <button type="button" disabled={saving} className="tarhan-button tarhan-button-secondary" onClick={onClose}>Kapat</button>
      </div>
    </section>
  </div>;
}
