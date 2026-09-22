import type {DataStoreScope} from '../repositories/interfaces/IRepository';

export function sessionScopeKey(scope?: DataStoreScope): string {
  return scope ? JSON.stringify([scope.organizationId || 'kurum-1', scope.role, scope.userId]) : '';
}
export function assertSnapshotScope(response: unknown, expected: DataStoreScope): void {
  const actual = (response as {data?: {scope?: DataStoreScope}})?.data?.scope;
  if (!actual || sessionScopeKey(actual) !== sessionScopeKey(expected)) {
    throw new Error('Snapshot oturum kapsamı uyuşmuyor.');
  }
}
export class SessionGeneration {
  private generation = 0;
  next(): number { return ++this.generation; }
  current(value: number): boolean { return this.generation === value; }
}

export const SESSION_CHANGE_KEY = 'ogrenci_takip_state_v3_sessionChange';
export function listenSessionChanges(target: Window, restore: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_CHANGE_KEY || event.key === null) restore();
  };
  target.addEventListener('storage', onStorage);
  return () => target.removeEventListener('storage', onStorage);
}
