import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {buildTeacherUserMigrationPreview, compareTeacherUserDependencies, compareTeachers} from '../../api/_lib/compareTeachers';
import {issueSession} from '../../api/_lib/session';

const {sheetsHandler, readShadowTeachers, readShadowUsers} = vi.hoisted(() => ({
  sheetsHandler: vi.fn(),
  readShadowTeachers: vi.fn(),
  readShadowUsers: vi.fn(),
}));
vi.mock('../../api/sheets.js', () => ({default: sheetsHandler}));
vi.mock('../../api/_lib/supabaseTeachersRepository.js', () => ({readShadowTeachers}));
vi.mock('../../api/_lib/supabaseUsersRepository.js', () => ({readShadowUsers}));
import handler from '../../api/compare-teachers';

describe('teacher comparison', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('AUTH_SESSION_SECRET', 'test-only-teachers-secret');
    readShadowUsers.mockResolvedValue([]);
  });
  afterEach(() => vi.unstubAllEnvs());

  it('compares scoped teacher fields and excludes known demo teachers from mismatches', async () => {
    sheetsHandler.mockImplementation(async (_req, response) => {
      const entity = _req.body.entity;
      response.status(200).json({
        success: true,
        data: entity === 'Ogretmenler'
          ? [
            {id: 'tp-real', organizationId: 'kurum-1', userId: 'user-real', branchSubjectId: 'sub-mat', branch: 'Matematik'},
            {id: 'tp-1789851850383', organizationId: 'kurum-1', userId: 'user-demo', branchSubjectId: 'sub-fen'},
            {id: 'tp-other', organizationId: 'other', userId: 'user-other', branchSubjectId: 'sub-other'},
          ]
          : [{id: 'user-real', organizationId: 'kurum-1', email: 'real@example.com', fullName: 'Real Teacher', role: 'TEACHER'}],
      });
    });
    readShadowTeachers.mockResolvedValue([
      {id: 'tp-real', userId: 'user-real', branchSubjectId: 'sub-mat'},
    ]);
    readShadowUsers.mockResolvedValue([]);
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
      userDependencies: {
        teacherUserCount: 1,
        sheetsUsersFound: 1,
        sheetsMissingUserIds: [],
        supabaseUsersFound: 0,
        supabaseMissingUserIds: ['user-real'],
        mismatched: [],
        matches: false,
      },
      migrationPreview: {
        records: [{
          id: 'user-real',
          email: 'real@example.com',
          displayName: 'Real Teacher',
          role: 'TEACHER',
          organizationId: 'kurum-1',
          migrationReady: true,
          issues: [],
        }],
        readyCount: 1,
        problemCount: 0,
        duplicateIds: [],
        duplicateEmails: [],
        existingSupabaseIds: [],
      },
    }));
  });

  it('requires authentication before reading Sheets', async () => {
    sheetsHandler.mockImplementation(async (_req, response) => {
      response.status(401).json({success: false, error: 'Authenticated session required.'});
    });
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };

    await handler({method: 'GET'}, response);

    expect(response.status).toHaveBeenCalledWith(401);
    expect(sheetsHandler).toHaveBeenCalledTimes(1);
    expect(readShadowUsers).not.toHaveBeenCalled();
    expect(readShadowTeachers).not.toHaveBeenCalled();
  });

  it('stops after the first guarded Sheets request blocks a forced-password-change user', async () => {
    sheetsHandler.mockImplementation(async (_req, response) => {
      response.status(403).json({
        success: false,
        error: 'Password change required.',
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
    });
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn(),
    };
    let cookie = '';
    issueSession({setHeader: (_name, value) => {cookie = value.split(';')[0];}}, {id: 'first-login-user'});

    await handler({method: 'GET', headers: {cookie}}, response);

    expect(sheetsHandler).toHaveBeenCalledTimes(1);
    expect(sheetsHandler).toHaveBeenCalledWith(expect.objectContaining({
      method: 'POST',
      body: {action: 'list', entity: 'Ogretmenler'},
    }), expect.any(Object));
    expect(readShadowUsers).not.toHaveBeenCalled();
    expect(readShadowTeachers).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(403);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      error: 'Password change required.',
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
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

  it('excludes known demo teachers from user dependency checks', () => {
    expect(compareTeacherUserDependencies(
      [
        {id: 'tp-1789851850383', userId: 'demo-user', branchSubjectId: 'sub-demo'},
        {id: 'tp-real', userId: 'user-real', branchSubjectId: 'sub-real'},
      ],
      [],
      [],
    )).toEqual({
      teacherUserCount: 1,
      sheetsUsersFound: 0,
      sheetsMissingUserIds: ['user-real'],
      supabaseUsersFound: 0,
      supabaseMissingUserIds: ['user-real'],
      mismatched: [],
      matches: false,
    });

  });

  it('builds a migration preview only for real teachers', () => {
    expect(buildTeacherUserMigrationPreview(
      [
        {id: 'tp-1789851850383', userId: 'demo-user', branchSubjectId: 'sub-demo'},
        {id: 'tp-real', userId: 'user-real', branchSubjectId: 'sub-real'},
      ],
      [{
        id: 'user-real',
        email: 'real@example.com',
        displayName: 'Real Teacher',
        role: 'TEACHER',
        organizationId: 'kurum-1',
      }],
      [],
    )).toEqual({
      records: [{
        id: 'user-real',
        email: 'real@example.com',
        displayName: 'Real Teacher',
        role: 'TEACHER',
        organizationId: 'kurum-1',
        migrationReady: true,
        issues: [],
      }],
      readyCount: 1,
      problemCount: 0,
      duplicateIds: [],
      duplicateEmails: [],
      existingSupabaseIds: [],
    });
  });
});
