import {useEffect, useRef, useState, type FormEvent} from 'react';
import type {DailyTask, ResourceTest, ResourceTopic, User} from '../../types';
import {TestHomeworkPicker, useResourceTestCatalog} from '../common/TestHomeworkPicker';
import {TestHomeworkProgress} from '../common/TestHomeworkProgress';
import {TestHomeworkSubmissionForm} from '../student/TestHomeworkSubmissionForm';
import {ResourceTestCatalogPanel} from './ResourceTestCatalogPanel';
import {ExamResultsPanel} from '../common/ExamResultsPanel';
import {testHomeworkRequest} from '../../repositories/supabase/TestHomeworkRepository';
import {getLocalToday} from '../../utils/dateUtils';
import {isSelfReportedTestHomework} from '../../utils/testHomeworkProgress';

type Named = {id: string; name: string};
type Workspace = {
  educationLevel: string;
  students: (Named & {classId: string | null})[];
  teachers: (Named & {subjectId: string})[];
  resources: (Named & {subjectId: string; classIds: string[]; studentIds: string[]})[];
  classes: Named[];
  teacherAccounts: Named[];
  topics: ResourceTopic[];
  tasks: DailyTask[];
};
const inputClass = 'rounded-lg border border-slate-300 bg-white px-3 py-2';
const primary = 'tarhan-button tarhan-button-primary';
const secondary = 'tarhan-button tarhan-button-secondary';

function request<T>(action: string, fields: Record<string, unknown> = {}, signal?: AbortSignal) {
  return testHomeworkRequest<T>(action, fields, signal, 'HIGH_SCHOOL');
}

function Select({label, name, rows, value, onChange}: {
  label: string; name?: string; rows: Named[]; value?: string; onChange?: (id: string) => void;
}) {
  return <label className="grid gap-1">{label}
    <select name={name} className={inputClass} required={!!name} value={value}
      onChange={onChange ? event => onChange(event.currentTarget.value) : undefined}>
      <option value="">Seçin</option>
      {rows.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
  </label>;
}

export function HighSchoolHomeworkView({role, showExamResults = false}: {
  role: User['role']; showExamResults?: boolean;
}) {
  const [revision, refresh] = useState(0);
  const [workspace, setWorkspace] = useState<Workspace>();
  const [selectedClassId, setSelectedClassId] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [tests, setTests] = useState<ResourceTest[]>([]);
  const [submission, setSubmission] = useState<DailyTask>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const requestKey = useRef<{body: string; key: string} | undefined>(undefined);
  const isAdmin = role === 'INSTITUTE_ADMIN';
  const isStudent = role === 'STUDENT';
  const classes = workspace?.classes ?? [];
  const classChoices = workspace?.students.some(student => !student.classId)
    ? [...classes, {id: 'INDEPENDENT', name: 'Özel öğrenciler'}] : classes;
  const classId = classChoices.some(item => item.id === selectedClassId)
    ? selectedClassId : classChoices.length === 1 ? classChoices[0].id : '';
  const resource = workspace?.resources.find(item => item.id === resourceId);
  const classResources = workspace?.resources.filter(item =>
    item.classIds.includes(classId) || workspace.students.some(student =>
      (student.classId ?? 'INDEPENDENT') === classId && item.studentIds.includes(student.id))) ?? [];
  const recipients = workspace?.students.filter(student => (student.classId ?? 'INDEPENDENT') === classId
    && resource && (resource.classIds.includes(classId) || resource.studentIds.includes(student.id))) ?? [];
  const wholeClass = classId !== 'INDEPENDENT' && recipients.length > 0
    && recipients.length === workspace?.students.filter(student => student.classId === classId).length;
  const catalog = useResourceTestCatalog(resourceId, revision, classId === 'INDEPENDENT' ? '' : classId);

  useEffect(() => {
    const controller = new AbortController();
    void request<Workspace>('workspace', {}, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      if (data.educationLevel !== 'HIGH_SCHOOL') throw new Error('Kademe değişti. Paneli yeniden açın.');
      setWorkspace(data);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Ödevler yüklenemedi.');
    });
    return () => controller.abort();
  }, [revision]);

  async function run(action: string, fields: Record<string, unknown>, message: string) {
    if (busy) return false;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request(action, fields);
      setNotice(message);
      refresh(value => value + 1);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'İşlem tamamlanamadı.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const target = fields.get('studentId');
    const studentIds = target === 'ALL' && wholeClass
      ? recipients.map(item => item.id) : recipients.filter(item => item.id === target).map(item => item.id);
    const teacherId = isAdmin ? fields.get('teacherId') : workspace?.teachers[0]?.id;
    if (!studentIds.length || !teacherId || !resource || !classId || !tests.length) return;
    const input = {resourceId, teacherId, studentIds, classId: classId === 'INDEPENDENT' ? undefined : classId,
      taskDate: fields.get('taskDate'), dueDate: fields.get('dueDate'), description: fields.get('description') || undefined,
      testSelections: tests.map(test => ({resourceTestId: test.id, expectedRevision: test.revision}))};
    const body = JSON.stringify(input);
    if (requestKey.current?.body !== body) requestKey.current = {body, key: crypto.randomUUID()};
    if (await run('create', {...input, requestKey: requestKey.current.key}, `${studentIds.length} öğrenciye test ödevi verildi.`)) {
      setTests([]);
      requestKey.current = undefined;
    }
  }

  async function addTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (await run('topic-create', {resourceId, name: fields.get('name'), startPage: Number(fields.get('startPage')),
      endPage: Number(fields.get('endPage'))}, 'Konu kaydedildi.')) form.reset();
  }

  async function prepareClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    await run('class-setup', {resourceId, classId: fields.get('classId'), teacherUserId: fields.get('teacherUserId')},
      'Lise sınıfına öğretmen ve kaynak atandı.');
  }

  if (showExamResults) {
    const student = workspace?.students.find(item => item.id === studentId);
    return <section className="space-y-4">
      {error && <p role="alert">{error}</p>}
      <Select label="Öğrenci" rows={workspace?.students ?? []} value={studentId} onChange={setStudentId} />
      {student && <div key={student.id}><ExamResultsPanel studentId={student.id} studentName={student.name} expectedLevel="HIGH_SCHOOL" /></div>}
    </section>;
  }

  const teachers = workspace?.teachers.filter(item => item.subjectId === resource?.subjectId) ?? [];
  return <section className="space-y-4">
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {notice && <p role="status" className="text-emerald-800">{notice}</p>}
    {!workspace && !error && <p role="status">Ödevler yükleniyor…</p>}
    {workspace && !isStudent && <section className="space-y-4 rounded-xl border bg-white p-4">
      <Select label="Sınıf" rows={classChoices} value={classId}
        onChange={value => {setSelectedClassId(value); setResourceId(''); setTests([]);}} />
      <Select label="Kaynak" rows={isAdmin ? workspace.resources : classResources} value={resourceId}
        onChange={value => {setResourceId(value); setTests([]);}} />
      {resource && isAdmin && <>
        <details>
          <summary>Sınıfa öğretmen ve kaynak ata</summary>
          {workspace.teacherAccounts.length && workspace.classes.length ? (
            <form onSubmit={event => void prepareClass(event)} className="mt-2 flex flex-wrap items-end gap-2">
              <Select label="Lise sınıfı" name="classId" rows={workspace.classes} />
              <Select label="Lise yetkili öğretmen" name="teacherUserId" rows={workspace.teacherAccounts} />
              <button className={secondary} type="submit" disabled={busy}>Atamayı kaydet</button>
            </form>
          ) : <p className="mt-2 text-sm">Atama için bir lise sınıfı ve lise yetkili öğretmen hesabı gerekir.</p>}
        </details>
        <details>
          <summary>Konu ekle</summary>
          <form onSubmit={event => void addTopic(event)} className="mt-2 flex flex-wrap items-end gap-2">
            <label>Konu adı <input name="name" maxLength={120} required className={inputClass} /></label>
            <label>İlk sayfa <input name="startPage" type="number" min="1" required className={inputClass} /></label>
            <label>Son sayfa <input name="endPage" type="number" min="1" required className={inputClass} /></label>
            <button className={secondary} type="submit" disabled={busy}>Konuyu kaydet</button>
          </form>
        </details>
        <div key={resource.id}><ResourceTestCatalogPanel resourceId={resource.id} topics={workspace.topics
          .filter(topic => topic.resourceId === resource.id)} onCatalogChanged={() => {
            setTests([]); refresh(value => value + 1);
          }} /></div>
      </>}
      {resource && (isAdmin ? teachers.length > 0 : workspace.teachers.length > 0) && recipients.length > 0 && (
        <form key={classId + ':' + resourceId} onSubmit={event => void assign(event)} className="space-y-4">
          <h2 className="font-semibold">Test ödevi ver</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {isAdmin && <Select label="Öğretmen" name="teacherId" rows={teachers} />}
            <label className="grid gap-1">Öğrenci
              <select name="studentId" required defaultValue={wholeClass ? 'ALL' : ''} className={inputClass}>
                <option value="">Seçin</option>
                {wholeClass && <option value="ALL">Tüm sınıf ({recipients.length} öğrenci)</option>}
                {recipients.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>Başlangıç <input name="taskDate" type="date" required defaultValue={getLocalToday()} className={inputClass} /></label>
            <label>Son teslim <input name="dueDate" type="date" required defaultValue={getLocalToday()} className={inputClass} /></label>
            <label>Açıklama <input name="description" maxLength={2000} className={inputClass} /></label>
          </div>
          <TestHomeworkPicker catalog={catalog} selected={tests} onSelectionChange={setTests} disabled={busy} />
          <button className={primary} type="submit" disabled={busy || !tests.length}>Ödevi ver</button>
        </form>
      )}
      {resource && isAdmin && !teachers.length && (
        <p className="text-sm text-slate-600">Ödev vermek için bu kaynağın dersinde bir lise öğretmeni profili gerekir.</p>
      )}
    </section>}
    {workspace?.tasks.length === 0 && <p>Bu kademede test ödevi bulunmuyor.</p>}
    {workspace?.tasks.map(task => <article key={task.id} className="space-y-2 rounded-xl border bg-white p-4">
      <h3 className="font-semibold">{task.description || 'Test ödevi'}</h3>
      <p className="text-sm text-slate-600">{workspace.students.find(item => item.id === task.studentId)?.name} · {task.dueDate ?? task.taskDate}</p>
      <TestHomeworkProgress task={task} />
      {isStudent && task.verificationStatus !== 'VERIFIED' && !!task.tests?.length &&
        <button type="button" className={secondary} onClick={() => setSubmission(task)}>Ödev teslimi</button>}
      {!isStudent && task.isCompleted && !isSelfReportedTestHomework(task)
        && (task.verificationStatus === 'PENDING' || task.verificationStatus === 'VERIFIED') && (
        <button type="button" className={secondary} disabled={busy} onClick={() => void run('approval',
          {taskId: task.id, approved: task.verificationStatus === 'PENDING'}, 'Onay durumu kaydedildi.')}>
          {task.verificationStatus === 'PENDING' ? 'Teslimi onayla' : 'Onayı geri al'}
        </button>
      )}
    </article>)}
    {submission && <TestHomeworkSubmissionForm task={submission} onClose={() => setSubmission(undefined)}
      onSuccess={() => refresh(value => value + 1)} />}
  </section>;
}
