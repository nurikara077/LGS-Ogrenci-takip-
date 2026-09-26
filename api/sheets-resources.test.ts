import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const {readResources, sessionUserId} = vi.hoisted(() => ({readResources: vi.fn(), sessionUserId: vi.fn()}));
vi.mock('./_lib/supabaseResourcesRepository.js', () => ({readResources}));
vi.mock('./session.js', () => ({sessionUserId}));
vi.mock('./actorAssertion.js', () => ({createActorAssertion: () => 'assertion'}));
vi.mock('./_lib/classResourceAssignments.js', () => ({listClassResourceAssignments: async () => []}));
vi.mock('./_lib/teacherClassRelations.js', () => ({listAuthorizedTeacherClassRelations: async () => null}));
import handler from './sheets.js';

function response() {
  return {status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), setHeader: vi.fn()};
}
const resources = [{id: 'supabase-resource', title: 'Book'}];
beforeEach(() => {
  vi.clearAllMocks();
  sessionUserId.mockReturnValue('session-user');
  readResources.mockResolvedValue(resources);
  vi.stubGlobal('fetch', vi.fn());
  vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', '');
});
afterEach(() => {vi.unstubAllGlobals(); vi.unstubAllEnvs();});

describe('resources read routing', () => {
  it.each(['list', 'get'])('routes %s without Sheets configuration or requests', async (action) => {
    const res = response();
    await handler({method: 'POST', body: {action, entity: 'Kaynaklar', id: 'supabase-resource'}}, res);
    expect(readResources).toHaveBeenCalledWith('session-user', action === 'get' ? 'supabase-resource' : undefined);
    expect(res.json).toHaveBeenCalledWith({success: true, data: action === 'get' ? resources[0] : resources});
    expect(fetch).not.toHaveBeenCalled();
  });

  it('replaces only resources in the initial snapshot', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test');
    const data = {users: [{id: 'session-user'}], resources: [{id: 'old-sheet-resource'}],
      resourceTopics: [{id: 'topic-unchanged'}], studentResources: [{id: 'assignment-unchanged'}]};
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({success: true, data}), {headers: {'Content-Type': 'application/json'}}));
    const res = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({data: expect.objectContaining({
      resources, resourceTopics: data.resourceTopics, studentResources: data.studentResources,
    })}));
    expect(readResources).toHaveBeenCalledWith('session-user');
  });

  it('does not fall back to Sheets on a resources read error', async () => {
    readResources.mockRejectedValue(new Error('database unavailable'));
    const res = response();
    await handler({method: 'POST', body: {action: 'list', entity: 'Kaynaklar'}}, res);
    expect(res.status).toHaveBeenCalledWith(502);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects the snapshot instead of exposing stale Sheets resources when Supabase fails', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test');
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({success: true, data: {
      users: [{id: 'session-user'}], resources: [{id: 'stale-resource'}],
    }}), {headers: {'Content-Type': 'application/json'}}));
    readResources.mockRejectedValue(new Error('Resources read failed.'));
    const res = response();
    await handler({method: 'POST', body: {action: 'snapshot'}}, res);
    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.json).toHaveBeenCalledWith({success: false, error: 'Resources read failed.'});
  });

  it('keeps resource writes on the existing Sheets path', async () => {
    vi.stubEnv('GOOGLE_SHEETS_API_TOKEN', 'test');
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({success: true, data: {id: 'resource'}}),
      {headers: {'Content-Type': 'application/json'}}));
    const res = response();
    await handler({method: 'POST', body: {action: 'update', entity: 'Kaynaklar', id: 'resource', data: {title: 'Book'}}}, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(fetch).toHaveBeenCalledOnce();
    expect(readResources).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated resource reads', async () => {
    sessionUserId.mockReturnValue(undefined);
    const res = response();
    await handler({method: 'POST', body: {action: 'list', entity: 'Kaynaklar'}}, res);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(readResources).not.toHaveBeenCalled();
  });
});
