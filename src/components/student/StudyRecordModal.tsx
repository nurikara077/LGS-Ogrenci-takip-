import {useModalKeyboard} from '../../hooks/useModalKeyboard';
import {remainingRanges} from '../../utils/pageProgress';
import {hasHomeworkPages} from '../../utils/homeworkSchedule';
import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {getResourceDisplayName} from '../../utils/resourceDisplay';
import { X } from 'lucide-react';
import { DailyTask } from '../../types';
import { getLocalToday } from '../../utils/dateUtils';
import {TestHomeworkSubmissionForm} from './TestHomeworkSubmissionForm';

interface StudyRecordModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: DailyTask | null;
  onSuccess?: () => void;
  plannedPages?: {startPage: number; endPage: number};
}

export const StudyRecordModal: React.FC<StudyRecordModalProps> = ({ isOpen, onClose, task, onSuccess, plannedPages }) => {
  const {
    currentUser, studyRecords = [],
    studentProfiles,
    resourceTopics,
    resources,
    studentResources,
    isTaskOverdue,
    saveStudyRecord,
    completeLateDailyTask,
  } = useApp();

  const [actualQuestions, setActualQuestions] = useState<number>(0);
  const [actualMinutes, setActualMinutes] = useState<number>(0);
  const [startPage, setStartPage] = useState<number>(1);
  const [endPage, setEndPage] = useState<number>(1);
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const assignedSr = task?.resourceId
    ? studentResources.find(
        (sr) => sr.studentId === task.studentId && sr.resourceId === task.resourceId
      )
    : undefined;

  const first = plannedPages?.startPage ?? task?.startPage ?? 0;
  const last = plannedPages?.endPage ?? task?.endPage ?? 0;
  const pageMode = task && task.resourceId && hasHomeworkPages(task) &&
    task.taskType !== 'TEST_TARGET' && task.verificationStatus !== 'REJECTED' && last >= first;
  const gaps = pageMode && task ? remainingRanges(task.id, first, last, studyRecords) : [];
  const initialStart = gaps[0]?.[0] ?? first;
  const initialEnd = gaps[0]?.[1] ?? last;

  useEffect(() => {
    if (task) {
      setActualQuestions(0);
      setActualMinutes(0);
      setStartPage(initialStart);
      setEndPage(initialEnd);
      setNotes('');
      setErrorMessage('');
    }
  }, [task?.id, isOpen, initialStart, initialEnd]);

  const dialog=useModalKeyboard<HTMLDivElement>(isOpen && !!task && task.taskType!=='TEST_TARGET',onClose,saving);
  if (!isOpen || !task) return null;
  if (task.taskType === 'TEST_TARGET') {
    return <React.Fragment key={task.id}><TestHomeworkSubmissionForm task={task} onClose={onClose} onSuccess={onSuccess} /></React.Fragment>;
  }

  const topic = resourceTopics.find(item => item.id === task.resourceTopicId);
  const locked = task.verificationStatus === 'VERIFIED';
  const resource = resources.find((r) => r.id === task.resourceId);
  const currentStudent = studentProfiles.find((profile) => profile.userId === currentUser.id);
  const isOverdueTask = isTaskOverdue(task, getLocalToday());

  const rangeError = !pageMode ? '' :
    !Number.isInteger(startPage) || !Number.isInteger(endPage) || startPage < first || endPage > last || startPage > endPage
      ? first + '–' + last + ' içinde geçerli bir aralık girin.'
      : !gaps.some(([a,b]) => startPage >= a && endPage <= b)
        ? 'Bu aralıkta daha önce kaydedilmiş sayfalar var. Yalnızca kalan sayfaları seçin.' : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || rangeError) return;
    setErrorMessage('');

    if (locked) { setErrorMessage('Bu ödev öğretmeniniz tarafından onaylandı.'); return; }
    if (task.resourceId && (!Number.isInteger(startPage) || !Number.isInteger(endPage) || startPage < 1 || endPage < startPage)) {
      setErrorMessage('Ödevin sayfa kapsamı bulunamadı. Öğretmeninizden ödevi güncellemesini isteyin.'); return;
    }

    if (assignedSr && assignedSr.assignedStartPage >= 1
      && assignedSr.assignedEndPage >= assignedSr.assignedStartPage && startPage && endPage) {
      if (startPage < assignedSr.assignedStartPage || endPage > assignedSr.assignedEndPage) {
        setErrorMessage(
          `Girdiğiniz sayfa aralığı (${startPage} - ${endPage}), size atanan aralık olan Sayfa ${assignedSr.assignedStartPage} - ${assignedSr.assignedEndPage} dışındadır.`
        );
        return;
      }
      if (startPage > endPage) {
        setErrorMessage('Başlangıç sayfası bitiş sayfasından büyük olamaz.');
        return;
      }
    }

    setSaving(true);
    try {
      if (!currentStudent || currentStudent.id !== task.studentId) {
        throw new Error('Yalnızca kendi göreviniz için çalışma kaydı girebilirsiniz.');
      }

      const actualQuestionCount = Number(actualQuestions);
      const actualDurationMinutes = Number(actualMinutes);
      const completedStartPage = startPage ? Number(startPage) : undefined;
      const completedEndPage = endPage ? Number(endPage) : undefined;
      const studentNotes = notes.trim() || undefined;

      if (isOverdueTask && !plannedPages && !pageMode) {
        const result = await completeLateDailyTask(
          task.id,
          currentStudent.id,
          actualQuestionCount,
          actualDurationMinutes,
          completedStartPage,
          completedEndPage,
          studentNotes,
        );
        if (!result.success) {
          throw new Error(result.error || 'Gecikmiş görev tamamlanamadı.');
        }
      } else {
        await saveStudyRecord({
          dailyTaskId: task.id,
          actualQuestionCount,
          actualDurationMinutes,
          completedStartPage,
          completedEndPage,
          studentNotes,
          completeTask: !plannedPages && !pageMode,
        });
      }

      onSuccess?.();
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Kayıt kaydedilirken bir hata oluştu.');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Ödev Bildirimi" tabIndex={-1} className="modal-readable bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-base mt-0.5">Ödev Bildirimi</h3>
            <p className="text-xs text-slate-500">
              {resource ? getResourceDisplayName(resource) : 'Ödev Görevi'} • {task.dayOfWeek}
            </p>
          </div>
          <button aria-label="Çalışma penceresini kapat" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-5 overflow-y-auto flex-1">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
              {errorMessage}
            </div>
          )}

          <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
            <p className="text-xs font-semibold text-blue-700">Ödev Konusu</p>
            <p className="mt-1 font-bold text-slate-900">{topic?.title || task.description || 'Öğretmeninizin verdiği çalışma'}</p>
            {startPage > 0 && endPage >= startPage && <p className="mt-2 text-sm text-blue-800">Sayfa {startPage}–{endPage} · {endPage - startPage + 1} sayfa</p>}
            <p className="mt-2 text-xs text-slate-600">{pageMode ? 'Çözdüğün sayfaları seç. Ödevin tüm sayfaları bitince öğretmen onayına gönderilir.' : plannedPages ? 'Bu günlük hedef kaydedilir. Tüm sayfa hedeflerin tamamlandığında ödevin otomatik öğretmen onayına gönderilir.' : 'Yaptım dediğinde ödev öğretmen onayına gönderilir. Öğretmenin onayladığında tamamlanmış sayılır.'}</p>
          </div>
          {locked && <p className="text-sm text-emerald-700">Bu ödev öğretmeniniz tarafından onaylandı.</p>}

          {pageMode && !locked && <fieldset disabled={saving} className="space-y-3 text-sm text-slate-700">
            <legend className="font-semibold">Kalan sayfalar{plannedPages ? ' (günlük hedef)' : ''} · {gaps.map(([a,b]) => a === b ? a : a + '–' + b).join(', ') || 'Yok'}</legend>
            <div className="grid grid-cols-2 gap-3">
              <label>Başlangıç sayfası
                <input type="number" required min={first} max={last} value={startPage || ''}
                  onChange={e => setStartPage(Number(e.target.value))} className="w-full border rounded-lg p-2" />
              </label>
              <label>Bitiş sayfası
                <input type="number" required min={first} max={last} value={endPage || ''}
                  onChange={e => setEndPage(Number(e.target.value))} className="w-full border rounded-lg p-2" />
              </label>
            </div>
            {rangeError && <p role="alert" className="text-rose-700">{rangeError}</p>}
          </fieldset>}
          {/* Notes / Feedback */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Öğretmenine Notun (İsteğe Bağlı)
            </label>
            <textarea aria-label="Öğretmenine notun"
              disabled={locked || saving}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Örn: 8. soruyu yapamadım, derste üzerinden geçebilir miyiz?"
              className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              Vazgeç
            </button>
            <button
              disabled={locked || saving || Boolean(rangeError)}
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
            >
              {saving ? 'Kaydediliyor...' : pageMode ? 'Sayfaları Kaydet' : plannedPages ? 'Günlük Hedefi Tamamladım' : 'Ödevi Yaptım'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
