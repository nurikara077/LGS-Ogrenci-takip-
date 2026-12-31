import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {LocalStorageDailyTaskRepository} from '../repositories/local/LocalStorageDomainRepositories';
import type {DailyTask} from '../types';
import {getClassTaskAssignmentEditLockReason as lock, hasClassStudyRecords} from '../utils/taskAssignmentEditLock';

const task = (id: string): DailyTask => ({
  id, studentId: id, teacherId: 'teacher', subjectId: 'math', taskDate: '2026-12-31',
  taskType: 'QUESTION_TARGET', targetQuestionCount: 12, isCompleted: false,
  status: 'PLANNED', verificationStatus: 'PENDING', createdAt: '2026-12-31T08:00:00Z',
});
describe('195 · sınıf ödevleri', () => {
  let repo: LocalStorageDailyTaskRepository;
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      removeItem: (key: string) => storage.delete(key),
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    repo = new LocalStorageDailyTaskRepository('synthetic195', [task('a'), task('b'), task('other')]);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('edits and soft deletes only the planned group', async () => {
    const ids = ['a','b'];
    expect(lock(repo.rawLoad())).toBeUndefined();
    await repo.batchUpdate(ids.map(id => ({id, updates: {targetQuestionCount: 20}})));
    expect(repo.rawLoad().map(t => t.targetQuestionCount)).toEqual([20,20,12]);
    await repo.batchUpdate(ids.map(id => ({id, updates: {isDeleted: true}})));
    expect(repo.rawLoad().map(t => !!t.isDeleted)).toEqual([true,true,false]);
  });

  it.each([{status:'IN_PROGRESS'}, {isCompleted:true}, {verification_status:'VERIFIED'},
    {verificationStatus:'REJECTED'}, {student_completed_at:'2026-12-31'}, {tests:[{progress:{revision:1}}]}])
  ('blocks a mixed group %j', changed => {
    expect(lock([task('a'), changed])).toBeTruthy();
  });

  it('ignores unrelated and deleted records only', () => {
    const group = [task('a'),task('b')];
    expect(hasClassStudyRecords(group,[{dailyTaskId:'other'},{dailyTaskId:'b',isDeleted:true}])).toBe(false);
    expect(hasClassStudyRecords(group,[{dailyTaskId:'b'}])).toBe(true);
  });

  it('preserves decisions through rejection, resubmission, retry and approval', async () => {
    await repo.update('a',{isCompleted:true,status:'COMPLETED'});
    const approved = await repo.verifyTask('a','one','İlk onay');
    const rejected = await repo.rejectTask('a','two','Eksik çözüm');
    expect(lock([task('b'),rejected])).toBeTruthy();
    const submit = {verificationStatus:'PENDING',isCompleted:true} as const;
    await repo.update('a',submit);
    const pending = await repo.update('a',submit);
    expect(pending.verificationNote).toBeUndefined();
    expect(pending.verifiedBy).toBeUndefined();
    expect(pending.verifiedAt).toBeUndefined();
    await repo.verifyTask('a','three','Son onay');
    const saved = repo.rawLoad()[0];
    expect(saved.verificationStatus).toBe('VERIFIED');
    expect(saved.decisionHistory).toEqual([
      {status:'VERIFIED',by:'one',at:approved.verifiedAt,note:'İlk onay'},
      {status:'REJECTED',by:'two',at:rejected.verifiedAt,note:'Eksik çözüm'},
    ]);
    expect(repo.rawLoad()[1]).toEqual(task('b'));
  });
});
