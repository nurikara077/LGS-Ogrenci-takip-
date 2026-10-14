import {describe, expect, it} from 'vitest';
import {selectResourceSubjectId} from '../components/teacher/ResourcesView';
import {buildResourceCreatePayload, resolveSubjectsForUi} from '../context/AppContext';

const subjects = [
  {id: 'subject-din', name: 'Din Kültürü'},
  {id: 'subject-fen', name: 'Fen Bilimleri'},
  {id: 'subject-ingilizce', name: 'İngilizce'},
  {id: 'subject-matematik', name: 'Matematik'},
  {id: 'subject-sosyal', name: 'Sosyal Bilgiler'},
  {id: 'subject-turkce', name: 'Türkçe'},
];

describe('resource subject selection', () => {
  it.each(subjects)('$name keeps the Supabase subject ID in the create selection', (subject) => {
    const selectedSubjectId = selectResourceSubjectId(subjects, subject.id);
    expect(selectedSubjectId).toBe(subject.id);
    expect(buildResourceCreatePayload({
      subjectId: selectedSubjectId,
      title: 'Book',
      publisher: 'Publisher',
      totalPages: 120,
      startPage: 1,
      endPage: 120,
    }).subjectId).toBe(subject.id);
  });

  it('does not keep a legacy subject selection when canonical subjects are loaded', () => {
    expect(selectResourceSubjectId(subjects, 'sub-mat')).toBe('subject-matematik');
  });

  it('does not hydrate legacy cached subjects into the resource form', () => {
    expect(resolveSubjectsForUi([
      {id: 'sub-mat', name: 'Matematik', code: 'MAT', colorHex: '#2563EB', isCustom: false},
    ])).toEqual(expect.arrayContaining([
      expect.objectContaining({id: 'subject-matematik', name: 'Matematik'}),
    ]));
  });
});
