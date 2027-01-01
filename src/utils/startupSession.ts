import {listenSessionChanges} from './sessionScope';

export const SESSION_TIMEOUT_MS = 12_000;

function requestSession() {
  const controller = new AbortController();
  const {signal} = controller;
  const timer = setTimeout(() => controller.abort(), SESSION_TIMEOUT_MS);
  const finish = () => clearTimeout(timer);
  const cancel = () => { finish(); controller.abort(); };
  const response = fetch('/api/auth', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action: 'restore-session'}),
  });
  // Keep the deadline through body consumption, including the early handoff.
  void response.catch(finish);
  return {response, signal, finish, cancel};
}

// Bridge the entry script and the first provider mount only. Never reuse a
// response across mounts, account changes or a page restored from bfcache.
let startup: {check: ReturnType<typeof requestSession>; dispose: (abort: boolean) => void} | undefined;

export function cancelStartupSession() {
  startup?.dispose(true);
}

export function startSessionCheck(target: Window) {
  if (startup) return;
  const stop = listenSessionChanges(target, cancelStartupSession);
  target.addEventListener('pagehide', cancelStartupSession);
  const check = requestSession();
  startup = {check, dispose(abort) {
    startup = undefined;
    stop();
    target.removeEventListener('pagehide', cancelStartupSession);
    if (abort) check.cancel();
  }};
}

export function takeSessionCheck() {
  const first = startup;
  if (!first) return requestSession();
  first.dispose(false);
  return first.check;
}
