import {useEffect, useState, type FormEvent} from 'react';
import {educationGrades, type EducationLevel} from '../../utils/educationLevel';

export const educationDirectoryEnabled =
  (import.meta as ImportMeta & {env?: Record<string, string | undefined>}).env?.VITE_EDUCATION_LEVEL_DIRECTORY === 'true';

const sections = [
  {id: 'classes', title: 'Sınıflar', singular: 'Sınıf'},
  {id: 'students', title: 'Öğrenciler', singular: 'Öğrenci profili'},
  {id: 'subjects', title: 'Dersler', singular: 'Ders'},
  {id: 'resources', title: 'Kaynaklar', singular: 'Kaynak'},
] as const;
type Entity = typeof sections[number]['id'];
type Row = {
  id: string;
  name: string;
  gradeLevel?: number;
  academicYear?: string;
  studentNumber?: string | null;
  classId?: string | null;
  code?: string;
  subjectId?: string | null;
  publisher?: string | null;
  totalPages?: number | null;
  startPage?: number | null;
  endPage?: number | null;
};
type Directory = Record<Entity, Row[]> & {
  educationLevel: EducationLevel;
  studentAccounts: {id: string; name: string; email: string | null}[];
};

async function request<T>(
  level: EducationLevel, action: string, fields: Record<string, unknown> = {}, signal?: AbortSignal,
): Promise<T> {
  const response = await fetch('/api/data', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action, expectedLevel: level, ...fields}), signal,
  });
  const result = await response.json() as {success?: boolean; data?: T; error?: string};
  if (!response.ok || !result.success || !result.data) throw new Error(result.error || 'Kademe kayıtları alınamadı.');
  return result.data;
}

const inputClass = 'rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal';
const labelClass = 'grid gap-1 text-sm font-medium';

function DirectoryFields({entity, level, directory, row}: {
  entity: Entity;
  level: EducationLevel;
  directory: Directory;
  row?: Row;
}) {
  const grades = educationGrades(level);
  return (
    <>
      {entity !== 'students' && (
        <label className={labelClass}>{entity === 'classes' ? 'Sınıf adı' : entity === 'subjects' ? 'Ders adı' : 'Kaynak adı'}
          <input name="name" defaultValue={row?.name} maxLength={entity === 'classes' ? 100 : 120} required className={inputClass} />
        </label>
      )}
      {entity === 'students' && (
        <>
          {!row && <label className={labelClass}>Öğrenci hesabı
            <select name="userId" required className={inputClass} defaultValue="">
              <option value="" disabled>Hesap seçin</option>
              {directory.studentAccounts.map(account => <option key={account.id} value={account.id}>
                {account.name}{account.email ? ' · ' + account.email : ''}
              </option>)}
            </select>
          </label>}
          <label className={labelClass}>Sınıf
            <select name="classId" className={inputClass} defaultValue={row?.classId ?? ''}>
              <option value="">Sınıf atanmamış</option>
              {directory.classes.map(item => <option key={item.id} value={item.id}>{item.name} · {item.academicYear}</option>)}
            </select>
          </label>
          <label className={labelClass}>Öğrenci numarası
            <input name="studentNumber" defaultValue={row?.studentNumber ?? ''} maxLength={40} className={inputClass} />
          </label>
        </>
      )}
      {entity === 'subjects' && <label className={labelClass}>Ders kodu
        <input name="code" defaultValue={row?.code} maxLength={40} required className={inputClass} />
      </label>}
      {(entity === 'classes' || entity === 'resources') && <label className={labelClass}>Sınıf seviyesi
        <select name="gradeLevel" defaultValue={row?.gradeLevel ?? grades[0]} className={inputClass}>
          {grades.map(grade => <option key={grade} value={grade}>{grade}. sınıf</option>)}
        </select>
      </label>}
      {entity === 'classes' && <label className={labelClass}>Eğitim yılı
        <input name="academicYear" defaultValue={row?.academicYear} pattern="[0-9]{4}-[0-9]{4}" placeholder="2026-2027"
          required className={inputClass} />
      </label>}
      {entity === 'resources' && (
        <>
          <label className={labelClass}>Ders
            <select name="subjectId" defaultValue={row?.subjectId ?? ''} required className={inputClass}>
              <option value="" disabled>Ders seçin</option>
              {directory.subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className={labelClass}>Yayınevi
            <input name="publisher" defaultValue={row?.publisher ?? ''} maxLength={120} required className={inputClass} />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={labelClass}>Toplam sayfa
              <input name="totalPages" type="number" min="1" defaultValue={row?.totalPages ?? ''} required className={inputClass} />
            </label>
            <label className={labelClass}>İlk sayfa
              <input name="startPage" type="number" min="1" defaultValue={row?.startPage ?? 1} required className={inputClass} />
            </label>
            <label className={labelClass}>Son sayfa
              <input name="endPage" type="number" min="1" defaultValue={row?.endPage ?? row?.totalPages ?? ''} required className={inputClass} />
            </label>
          </div>
        </>
      )}
    </>
  );
}

export function EducationDirectoryView({level}: {level: EducationLevel}) {
  const [entity, setEntity] = useState<Entity>('classes');
  const [directory, setDirectory] = useState<Directory>();
  const [reload, setReload] = useState(0);
  const [editor, setEditor] = useState<Row | 'new'>();
  const [archive, setArchive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const row = editor === 'new' ? undefined : editor;
  const section = sections.find(entry => entry.id === entity)!;

  useEffect(() => {
    const controller = new AbortController();
    request<Directory>(level, 'education-level-directory', {}, controller.signal).then(
      result => {
        if (controller.signal.aborted) return;
        if (result.educationLevel === level) setDirectory(result);
        else setError('Kademe değişti. Paneli yeniden açın.');
      },
      reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Kayıtlar alınamadı.'); },
    );
    return () => controller.abort();
  }, [level, reload]);

  async function commit(archiving: boolean, fields?: FormData) {
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    const creatingClass = entity === 'classes' && !row;
    const data = fields ? Object.fromEntries(fields) : {};
    try {
      if (creatingClass) {
        await request(level, 'education-level-class-create', {data: {...data, gradeLevel: Number(data.gradeLevel)}});
      } else {
        await request(level, archiving ? 'education-level-directory-archive' : 'education-level-directory-save', {
          entity, id: row?.id ?? null, data,
        });
      }
      setNotice(archiving ? 'Kayıt arşivlendi.' : 'Kayıt kaydedildi.');
      setDirectory(undefined);
      setEditor(undefined);
      setArchive(false);
      setReload(value => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Kayıt işlemi tamamlanamadı.');
    } finally {
      setSaving(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void commit(false, new FormData(event.currentTarget));
  }

  function openEditor(value?: Row | 'new') {
    setEditor(value);
    setArchive(false);
    setError('');
    setNotice('');
  }

  function detail(item: Row) {
    if (!directory) return '';
    if (entity === 'classes') return `${item.gradeLevel}. sınıf · ${item.academicYear}`;
    if (entity === 'students') return [item.studentNumber, directory.classes.find(c => c.id === item.classId)?.name].filter(Boolean).join(' · ');
    if (entity === 'subjects') return item.code;
    return [directory.subjects.find(subject => subject.id === item.subjectId)?.name, item.publisher, `${item.gradeLevel}. sınıf`].filter(Boolean).join(' · ');
  }

  const needsAccount = entity === 'students' && !directory?.studentAccounts.length;
  const needsSubject = entity === 'resources' && !directory?.subjects.length;
  return (
    <section className="space-y-4">
      <nav aria-label="Kademe kayıt türleri" className="flex flex-wrap gap-2">
        {sections.map(item => <button key={item.id} type="button" aria-pressed={entity === item.id} disabled={saving}
          onClick={() => { setEntity(item.id); openEditor(); }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold aria-pressed:border-blue-800 aria-pressed:bg-blue-800 aria-pressed:text-white">
          {item.title}
        </button>)}
      </nav>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="text-sm font-semibold text-emerald-800">{notice}</p>}
      {!directory && (error
        ? <button type="button" onClick={() => { setError(''); setReload(value => value + 1); }}
          className="tarhan-button tarhan-button-secondary">Tekrar dene</button>
        : <p role="status" className="text-sm text-slate-600">Kayıtlar yükleniyor…</p>)}
      {directory && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-3">
            <button type="button" disabled={saving || needsAccount || needsSubject} onClick={() => openEditor('new')}
              className="tarhan-button tarhan-button-primary">{section.singular} ekle</button>
            {needsAccount && <p className="text-sm text-slate-600">Profil eklemek için önce bir öğrenci hesabına bu kademenin yetkisini verin.</p>}
            {needsSubject && <p className="text-sm text-slate-600">Kaynak eklemek için önce bu kademede bir ders oluşturun.</p>}
            {directory[entity].length ? (
              <ul className="max-h-[34rem] divide-y divide-slate-200 overflow-auto rounded-xl border border-slate-200 bg-white">
                {directory[entity].map(item => <li key={item.id}>
                  <button type="button" onClick={() => openEditor(item)} aria-pressed={row?.id === item.id} disabled={saving}
                    className="block w-full px-4 py-3 text-left hover:bg-slate-50 aria-pressed:bg-blue-50">
                    <span className="block font-semibold">{item.name}</span>
                    <span className="block text-sm text-slate-600">{detail(item)}</span>
                  </button>
                </li>)}
              </ul>
            ) : <p className="text-sm text-slate-600">Bu kademede aktif kayıt bulunamadı.</p>}
          </div>
          {editor && (
            <form key={row?.id ?? 'new'} onSubmit={save}
              className="self-start space-y-4 rounded-xl border border-slate-200 bg-white p-5">
              <fieldset disabled={saving} className="space-y-3">
                <legend className="mb-2 text-lg font-semibold">{row?.name ?? `${section.singular} ekle`}</legend>
                <DirectoryFields entity={entity} row={row} directory={directory} level={level} />
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={saving || archive} className="tarhan-button tarhan-button-primary">
                  {saving ? 'İşleniyor…' : 'Kaydet'}
                </button>
                {row && !archive && <button type="button" disabled={saving} onClick={() => setArchive(true)}
                  className="tarhan-button tarhan-button-secondary">Arşivle</button>}
                {archive && (
                  <button type="button" disabled={saving} onClick={() => void commit(true)}
                    className="tarhan-button tarhan-button-secondary">Arşivlemeyi onayla</button>
                )}
                <button type="button" disabled={saving} onClick={() => archive ? setArchive(false) : openEditor()}
                  className="tarhan-button tarhan-button-secondary">Vazgeç</button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
