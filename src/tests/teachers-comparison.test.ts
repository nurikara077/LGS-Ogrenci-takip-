import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {compareTeachers} from '../../api/_lib/compareTeachers';
import {issueSession} from '../../api/session';

const {sheetsHandler, readShadowTeachers} = vi.hoisted(() => ({
  sheetsHandler: vi.fn(),
  readShadowTeachers: vi.fn(),
}));
vi.mock('../../api/sheets.js', () => ({default: sheetsHandler}));
vi.mock('../../api/_lib/supabaseTeachersRepository.js', () => ({readShadowTeachers}));
import handler from '../../api/compare-teachers';

describe('teacher comparison', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('AUTH_SESSION_SECRET', 'test-only-teachers-secret');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('compares scoped teacher fields and excludes known demo teachers from mismatches', async () => {
    sheetsHandler.mockImplementation(async (_req, response) => {
      response.status(200).json({
        success: true,
        data: [
          {id: 'tp-real', organizationId: 'kurum-1', userId: 'user-real', branchSubjectId: 'sub-mat', branch: 'Matematik'},
          {id: 'tp-1789851850383', organizationId: 'kurum-1', userId: 'user-demo', branchSubjectId: 'sub-fen'},
          {id: 'tp-other', organizationId: 'other', userId: 'user-other', branchSubjectId: 'sub-other'},
        ],
      });
    });
    readShadowTeachers.mockResolvedValue([
      {id: 'tp-real', userId: 'user-real', branchSubjectId: 'sub-mat'},
    ]);
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };

    let cookie = '';
    issueSession({setHeader: (_name, value) => {cookie = value.split(';')[0];}}, {id: 'test-user'});
    await handler({method: 'GET', headers: {cookie}}, response);

    expect(sheetsHandler).toHaveBeenCalledWith(expect.objectContaining({
      method: 'POST',
      body: {action: 'list', entity: 'Ogretmenler'},
    }), expect.any(Object));
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      scope: 'kurum-1',
      sheetsCount: 2,
      supabaseCount: 1,
      onlyInSheets: [],
      knownDemoOnlyInSheets: [{
        id: 'tp-1789851850383',
        userId: 'user-demo',
        branchSubjectId: 'sub-fen',
      }],
      mismatched: [],
      matches: true,
    }));
  });

  it('requires authentication before reading Sheets', async () => {
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };

    await handler({method: 'GET'}, response);

    expect(response.status).toHaveBeenCalledWith(401);
    expect(sheetsHandler).not.toHaveBeenCalled();
  });

  it('reports real field mismatches', () => {
    expect(compareTeachers(
      [{id: 'tp-real', userId: 'user-a', branchSubjectId: 'sub-a'}],
      [{id: 'tp-real', userId: 'user-b', branchSubjectId: 'sub-b'}],
    ).mismatched).toEqual([{
      id: 'tp-real',
      sheets: {userId: 'user-a', branchSubjectId: 'sub-a'},
      supabase: {userId: 'user-b', branchSubjectId: 'sub-b'},
    }]);
  });
});
