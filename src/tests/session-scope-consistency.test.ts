import {afterEach, describe, expect, it, vi} from 'vitest';
import {SessionGeneration, sessionScopeKey, listenSessionChanges, SESSION_CHANGE_KEY} from '../utils/sessionScope';
import {SupabaseDataStore} from '../repositories/supabase/SupabaseDataStore';
import type {DataStoreScope} from '../repositories/interfaces/IRepository';
import {clearStoredSession, preventSilentCredentialReuse, readStoredSupabaseSnapshot, storeSupabaseSnapshot, readStoredScopedSnapshot, storeScopedSnapshot} from '../context/AppContext';
import type {LocalStorageDataStore} from '../repositories/local/LocalStorageDataStore';
import auth from '../../api/auth';
import {issueSession, sessionUserId} from '../../api/_lib/session';
import * as supabaseAuthRepository from '../../api/_lib/supabaseAuthRepository';

const alice: DataStoreScope = {userId: 'alice', role: 'STUDENT', organizationId: 'kurum-1'};
const bob: DataStoreScope = {...alice, userId: 'bob'};
const shared = {organizations: [], users: [], studentProfiles: [], teacherProfiles: [], teacherClassRelations: [], classes: [], subjects: [], resources: [], resourceTopics: [], studentResources: []};
const scoped = {classResourceAssignments: [], teacherStudentRelations: [], teacherResources: [], studentCompletedPages: [], weeklyPlans: [], dailyTasks: [], studyRecords: [], notifications: [], auditLogs: []};
const reply = (scope: DataStoreScope) => new Response(JSON.stringify({success: true, data: {...scoped, scope}}));
afterEach(() => {vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs();});
function storage() {
  const items = new Map<string,string>();
  vi.stubGlobal('localStorage', {getItem: (key: string) => items.get(key) ?? null, setItem: (key: string,value: string) => items.set(key,value), removeItem: (key: string) => items.delete(key), key: (index: number) => [...items.keys()][index], get length(){return items.size;}});
  return items;
}
describe('verified session snapshot boundaries', () => {
  it('synchronizes session changes from other tabs without reacting to cache writes', () => {
    const target = new EventTarget();
    const restore = vi.fn();
    const unsubscribe = listenSessionChanges(target as unknown as Window, restore);
    const change = (key: string | null) => {
      const event = new Event('storage');
      Object.defineProperty(event, 'key', {value: key});
      target.dispatchEvent(event);
    };
    change('ogrenci_takip_state_v3_supabaseSnapshot_v1');
    expect(restore).not.toHaveBeenCalled();
    change(SESSION_CHANGE_KEY); change(null);
    expect(restore).toHaveBeenCalledTimes(2);
    unsubscribe(); change(SESSION_CHANGE_KEY);
    expect(restore).toHaveBeenCalledTimes(2);
  });
  it('rejects a shared snapshot for a different verified session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({data: {...shared, scope: bob}}))));
    await expect(new SupabaseDataStore({} as LocalStorageDataStore).getInitialSnapshot(alice)).rejects.toThrow('kapsam');
  });
  it('session restore never reissues a cookie that could undo concurrent logout', async () => {
    vi.stubEnv('AUTH_SESSION_SECRET', 'session-test-secret');
    let cookie = '';
    await issueSession({setHeader: (_name, value) => {cookie = value;}}, {id: 'alice'});
    const findUser = vi.spyOn(supabaseAuthRepository, 'findAuthUserById').mockResolvedValue({
      id: 'alice', email: 'alice@example.test', displayName: 'Alice',
      role: 'STUDENT', organizationId: 'kurum-1', isActive: true,
    });
    const findPasswordFlag = vi.spyOn(supabaseAuthRepository, 'findMustChangePasswordByUserId').mockResolvedValue(false);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = {setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis()};
    await auth({method: 'POST', headers: {cookie}, body: {action: 'restore-session'}}, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(findUser).toHaveBeenCalledWith('alice');
    expect(findPasswordFlag).toHaveBeenCalledWith('alice');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.setHeader.mock.calls.some(([name]) => name === 'Set-Cookie')).toBe(false);
  });
  it('hydrates a matching cache synchronously, never another user or tenant, and ignores legacy shared cache', () => {
    const items = storage();
    items.set('ogrenci_takip_state_v3_supabaseSnapshot_v1', JSON.stringify({...shared, version: 1, savedAt: new Date().toISOString()}));
    expect(readStoredSupabaseSnapshot()).toBeUndefined();
    storeSupabaseSnapshot(shared, sessionScopeKey(alice));
    storeScopedSnapshot(scoped, sessionScopeKey(alice));
    expect(readStoredSupabaseSnapshot(sessionScopeKey(alice))?.studentProfiles).toEqual([]);
    expect(readStoredScopedSnapshot(sessionScopeKey(alice))?.dailyTasks).toEqual([]);
    expect(readStoredSupabaseSnapshot(sessionScopeKey(bob))).toBeUndefined();
    expect(readStoredScopedSnapshot(sessionScopeKey(bob))).toBeUndefined();
    expect(readStoredScopedSnapshot(sessionScopeKey({...alice, organizationId: 'kurum-2'}))).toBeUndefined();
  });
  it.each([bob, {...alice, organizationId: 'kurum-2'}, {...alice, role: 'TEACHER' as const}])('rejects wrong server scope without caching it', async wrong => {
    const fetcher = vi.fn().mockResolvedValueOnce(reply(wrong)).mockResolvedValueOnce(reply(alice));
    vi.stubGlobal('fetch', fetcher);
    const store = new SupabaseDataStore({} as LocalStorageDataStore);
    await expect(store.getScopedSnapshot(alice)).rejects.toThrow('kapsam');
    await expect(store.getScopedSnapshot(alice)).resolves.toMatchObject({dailyTasks: []});
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('rejects a missing scope', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({data: scoped}))));
    await expect(new SupabaseDataStore({} as LocalStorageDataStore).getScopedSnapshot(alice)).rejects.toThrow('kapsam');
  });
  it('does not cache a response completing after session change, including A to B to A', async () => {
    let finish!: (response: Response) => void;
    const fetcher = vi.fn().mockImplementationOnce(() => new Promise<Response>(resolve => {finish = resolve;})).mockResolvedValueOnce(reply(alice));
    vi.stubGlobal('fetch', fetcher);
    const store = new SupabaseDataStore({} as LocalStorageDataStore);
    const old = store.getScopedSnapshot(alice);
    store.resetSessionCaches(); store.resetSessionCaches();
    finish(reply(alice));
    await expect(old).rejects.toThrow('Session changed');
    await store.getScopedSnapshot(alice);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('invalidates asynchronous session work on every transition', () => {
    const session = new SessionGeneration();
    const old = session.next(); const next = session.next();
    expect(session.current(old)).toBe(false); expect(session.current(next)).toBe(true);
  });
  it('logout expires only the app HttpOnly session cookie', async () => {
    vi.stubEnv('AUTH_SESSION_SECRET','session-test-secret');
    let cookie = '';
    const setHeader = vi.fn((name: string,value: string) => {if(name === 'Set-Cookie') cookie=value;});
    const res = {setHeader, status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis()};
    await issueSession(res, {id: 'alice'});
    const previousCookie = cookie;
    await expect(sessionUserId({headers: {cookie}})).resolves.toBe('alice');
    await auth({method: 'POST', headers: {cookie}, body: {action: 'logout'}}, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(cookie).toContain('Max-Age=0'); expect(cookie).toContain('HttpOnly');
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(setHeader.mock.calls.some(([name]) => name.toLowerCase() === 'clear-site-data')).toBe(false);
    await expect(sessionUserId({headers: {cookie: previousCookie}})).resolves.toBeUndefined();
    await expect(sessionUserId({headers: {cookie}})).resolves.toBeUndefined();
  });

  it('clears the stored user session and every account navigation trace', () => {
    const localItems = storage();
    localItems.set('unrelated', 'keep');
    localItems.set('ogrenci_takip_state_v3_isAuthenticated', 'true');
    localItems.set('ogrenci_takip_state_v3_currentUserId', 'alice');
    localItems.set('ogrenci_takip_state_v3_sessionUser', JSON.stringify({id: 'alice'}));
    const sessionItems = new Map([
      ['lgs-navigation:alice', '{}'],
      ['lgs-navigation:bob', '{}'],
      ['unrelated', 'keep'],
    ]);
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => sessionItems.get(key) ?? null,
      setItem: (key: string, value: string) => sessionItems.set(key, value),
      removeItem: (key: string) => sessionItems.delete(key),
      key: (index: number) => [...sessionItems.keys()][index] ?? null,
      get length() { return sessionItems.size; },
    });

    clearStoredSession();

    expect(localItems.has('ogrenci_takip_state_v3_isAuthenticated')).toBe(false);
    expect(localItems.has('ogrenci_takip_state_v3_currentUserId')).toBe(false);
    expect(localItems.has('ogrenci_takip_state_v3_sessionUser')).toBe(false);
    expect(localItems.get('unrelated')).toBe('keep');
    expect(sessionItems.has('lgs-navigation:alice')).toBe(false);
    expect(sessionItems.has('lgs-navigation:bob')).toBe(false);
    expect(sessionItems.get('unrelated')).toBe('keep');
  });

  it('prevents saved credentials from being reused silently after logout', async () => {
    const preventSilentAccess = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {credentials: {preventSilentAccess}});

    await preventSilentCredentialReuse();

    expect(preventSilentAccess).toHaveBeenCalledTimes(1);
  });
});
