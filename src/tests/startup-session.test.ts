import {afterEach, expect, it, vi} from 'vitest';
import {SESSION_CHANGE_KEY} from '../utils/sessionScope';
import {cancelStartupSession, restoreSessionResponse, startSessionCheck} from '../utils/startupSession';

afterEach(() => {
  cancelStartupSession();
  vi.unstubAllGlobals();
});

function setup() {
  const target = new EventTarget() as Window;
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => new Response('{}'));
  vi.stubGlobal('fetch', fetch);
  return {target, fetch};
}

it('hands off a single same-origin check, then requests a fresh response', async () => {
  const {target, fetch} = setup();
  startSessionCheck(target);
  startSessionCheck(target);
  const first = await restoreSessionResponse();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith('/api/auth', expect.objectContaining({
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    body: JSON.stringify({action: 'restore-session'}),
  }));
  target.dispatchEvent(new Event('pagehide'));
  expect(fetch.mock.calls[0][1].signal?.aborted).toBe(false);
  expect(await restoreSessionResponse()).not.toBe(first);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it.each([SESSION_CHANGE_KEY, null, 'pagehide'])('discards an early result after %s', async key => {
  const {target, fetch} = setup();
  startSessionCheck(target);
  const old = await fetch.mock.results[0].value;
  target.dispatchEvent(key === 'pagehide' ? new Event(key) : Object.assign(new Event('storage'), {key}));
  expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
  expect(await restoreSessionResponse()).not.toBe(old);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('keeps unrelated storage writes and passes network errors to the provider', async () => {
  const {target, fetch} = setup();
  fetch.mockRejectedValueOnce(new Error('offline'));
  startSessionCheck(target);
  target.dispatchEvent(Object.assign(new Event('storage'), {key: 'theme'}));
  await expect(restoreSessionResponse()).rejects.toThrow('offline');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect((await restoreSessionResponse()).ok).toBe(true);
});
