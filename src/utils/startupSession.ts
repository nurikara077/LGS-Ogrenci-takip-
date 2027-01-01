import {listenSessionChanges} from './sessionScope';

function requestSession(signal?: AbortSignal) {
  return fetch('/api/auth', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({action: 'restore-session'}),
  });
}

// Bridge the entry script and the first provider mount only. Never reuse a
// response across mounts, account changes or a page restored from bfcache.
let startup: {response: Promise<Response>; dispose: (abort: boolean) => void} | undefined;

export function cancelStartupSession() {
  startup?.dispose(true);
}

export function startSessionCheck(target: Window) {
  if (startup) return;
  const controller = new AbortController();
  const stop = listenSessionChanges(target, cancelStartupSession);
  target.addEventListener('pagehide', cancelStartupSession);
  const response = requestSession(controller.signal);
  // Importing App can take longer than a failed request. Keep the rejection
  // for the provider's existing error handler without an unhandled rejection.
  void response.catch(() => {});
  startup = {response, dispose(abort) {
    startup = undefined;
    stop();
    target.removeEventListener('pagehide', cancelStartupSession);
    if (abort) controller.abort();
  }};
}

export function restoreSessionResponse() {
  const first = startup;
  if (!first) return requestSession();
  first.dispose(false);
  return first.response;
}
