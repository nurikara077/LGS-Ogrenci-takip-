import {useEffect, useRef, useState} from 'react';
import type {User} from '../types';
import type {EducationLevel, EducationLevelSelection} from '../utils/educationLevel';

export const educationLevelPortalEnabled =
  (import.meta as ImportMeta & {env?: Record<string, string | undefined>}).env?.VITE_EDUCATION_LEVEL_PILOT === 'true';

type SelectionStatus =
  | {kind: 'loading'}
  | {kind: 'error'; message: string}
  | {kind: 'ready'; selection: EducationLevelSelection};

async function requestSelection(level?: EducationLevel, signal?: AbortSignal): Promise<EducationLevelSelection> {
  const response = await fetch('/api/auth', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(level
      ? {action: 'education-level-select', educationLevel: level}
      : {action: 'education-level-status'}),
    signal,
  });
  const result = await response.json() as {success?: boolean; data?: EducationLevelSelection; error?: string};
  if (!response.ok || !result.success || !result.data) {
    throw new Error(result.error || 'Kademe yetkileri doğrulanamadı.');
  }
  return result.data;
}

export function useEducationLevelPortal(session?: User) {
  const [check, setCheck] = useState(0);
  const [result, setResult] = useState<{session: User; check: number; status: SelectionStatus}>();
  const [failure, setFailure] = useState<{session: User; message: string}>();
  const [pendingSession, setPendingSession] = useState<User>();
  const pendingSelection = useRef<AbortController | undefined>(undefined);
  const selecting = session !== undefined && pendingSession === session;
  const selectionError = failure?.session === session ? failure?.message ?? '' : '';
  const status: SelectionStatus = result && result.session === session && result.check === check
    ? result.status
    : {kind: 'loading'};

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    requestSelection(undefined, controller.signal).then(
      selection => {
        if (!controller.signal.aborted) setResult({session, check, status: {kind: 'ready', selection}});
      },
      () => {
        if (!controller.signal.aborted) {
          setResult({session, check, status: {kind: 'error', message: 'Kademe yetkileri doğrulanamadı.'}});
        }
      },
    );
    return () => {
      controller.abort();
      pendingSelection.current?.abort();
      pendingSelection.current = undefined;
    };
  }, [session, check]);

  async function select(level: EducationLevel) {
    if (!session || status.kind !== 'ready' || !status.selection.levels.includes(level) || pendingSelection.current) return;
    const controller = new AbortController();
    pendingSelection.current = controller;
    setPendingSession(session);
    setFailure(undefined);
    try {
      const selection = await requestSelection(level, controller.signal);
      if (!controller.signal.aborted) setResult({session, check, status: {kind: 'ready', selection}});
    } catch (error) {
      if (!controller.signal.aborted) {
        setFailure({session, message: error instanceof Error ? error.message : 'Kademe değiştirilemedi.'});
      }
    } finally {
      if (pendingSelection.current === controller) {
        pendingSelection.current = undefined;
        setPendingSession(undefined);
      }
    }
  }

  return {status, selecting, selectionError, select, retry: () => setCheck(value => value + 1)};
}
