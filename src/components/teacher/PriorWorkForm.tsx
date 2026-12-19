import React, {useRef, useState} from 'react';
import {useApp} from '../../context/AppContext';
import type {Resource} from '../../types';
import {priorWorkNote, schoolToday} from '../../utils/teacherCompletion';
import {getResourceDisplayTitle} from '../../utils/resourceDisplay';

interface Props {
  studentId: string;
  teacherId: string;
  books: Resource[];
}

export function PriorWorkForm({studentId, teacherId, books}: Props) {
  const {subjects, currentUser, canTeacherAssignSubject, addDailyTask, dailyTasks} = useApp();
  const [open, setOpen] = useState(false);
  const [subjectId, setSubject] = useState('');
  const [resourceId, setBook] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  const today = schoolToday();
  const options = subjects.filter(s => canTeacherAssignSubject(currentUser.id, s.id)
    || books.some(book => book.subjectId === s.id));
  const bookRequired = Boolean(subjectId && !canTeacherAssignSubject(currentUser.id, subjectId));
  const field = 'block w-full rounded-lg border border-slate-300 bg-white p-2 mt-1';
  const button = 'rounded-lg bg-blue-700 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50';

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const data = new FormData(event.currentTarget);
    const description = String(data.get('description') || '').trim();
    const taskDate = String(data.get('date'));
    if (!description && !resourceId) return setMessage('Yapılan çalışmayı yazın.');
    if (!resourceId && dailyTasks.some(task => !task.isDeleted && task.studentId === studentId
      && task.subjectId === subjectId && task.taskDate === taskDate && !task.resourceId
      && task.description?.trim().toLocaleLowerCase('tr') === description.toLocaleLowerCase('tr'))) {
      return setMessage('Bu çalışma zaten kayıtlı. Mevcut ödevin onayını kontrol edin.');
    }
    busy.current = true;
    setSaving(true);
    setMessage('');
    try {
      await addDailyTask({
        studentId, teacherId, subjectId, taskDate, dueDate: taskDate,
        description: description || undefined,
        ...(resourceId ? {
          resourceId, taskType: 'PAGE_TARGET' as const,
          startPage: Number(data.get('first')), endPage: Number(data.get('last')),
        } : {taskType: 'FREE_TASK' as const}),
        verificationStatus: 'VERIFIED', verificationNote: priorWorkNote,
      });
      setOpen(false);
      setSubject('');
      setBook('');
      setMessage('Çalışma onaylandı ve öğrenciye kaydedildi.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Çalışma kaydedilemedi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return <section className="space-y-2">
    {!open ? <button type="button" className={button} onClick={() => {setOpen(true); setMessage('');}}>
      + Geçmiş çalışma ekle
    </button> : <form onSubmit={save} className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm">
      <h3 className="font-bold">Geçmiş çalışmayı onayla</h3>
      <p className="mt-1 text-slate-600">Çalışma tamamlanmış olarak kaydedilir. Öğrenciye yeni ödev bildirimi gitmez.</p>
      <fieldset disabled={saving} className="mt-3 grid gap-3 sm:grid-cols-2">
        <label>Çalışma tarihi<input className={field} type="date" name="date" required max={today} defaultValue={today}/></label>
        <label>Ders<select className={field} required value={subjectId} onChange={e => {setSubject(e.target.value); setBook('');}}>
          <option value="">Ders seçin</option>
          {options.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select></label>
        <label>Kaynak<select className={field} required={bookRequired} value={resourceId} onChange={e => setBook(e.target.value)}>
          <option value="">{bookRequired ? 'Kaynak seçin' : 'Kitapsız çalışma'}</option>
          {books.filter(b => b.subjectId === subjectId).map(b => <option key={b.id} value={b.id}>{b.publisher} · {getResourceDisplayTitle(b)}</option>)}
        </select></label>
        <label>Yapılan çalışma<input className={field} name="description" required={!resourceId} placeholder="Örn. Basınç testi 3"/></label>
        {resourceId && <React.Fragment key={resourceId}>
          <label>İlk sayfa<input className={field} type="number" min="1" required name="first"/></label>
          <label>Son sayfa<input className={field} type="number" min="1" required name="last"/></label>
        </React.Fragment>}
        <div className="flex gap-4 sm:col-span-2">
          <button type="submit" className={button}>{saving ? 'Kaydediliyor…' : 'Onayla ve kaydet'}</button>
          <button type="button" onClick={() => {setOpen(false); setMessage(''); setBook(''); setSubject('');}}>Vazgeç</button>
        </div>
      </fieldset>
    </form>}
    {message && <p role="status" className={open ? 'text-red-700' : 'text-emerald-700'}>{message}</p>}
  </section>;
}
