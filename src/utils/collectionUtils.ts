/**
 * Stale-snapshot guard used by the Google Sheets boot revalidation.
 *
 * The boot `getInitialSnapshot` round trip can resolve long after the user
 * started working (Apps Script cold start, 60s server snapshot cache). Without
 * the merge below, the late snapshot REPLACED local state and wiped rows that
 * had already been written to Google Sheets successfully (new resources,
 * teachers, students) — they then disappeared from the UI and, via the
 * localStorage snapshot cache, from the next reload too.
 *
 * Rules:
 *   - rows present in both local and remote keep the LOCAL row (local state
 *     always holds Sheets-verified persisted payloads, the snapshot may be up
 *     to 60s stale);
 *   - remote-only rows are appended (normal revalidation);
 *   - local-only rows are preserved (a late stale snapshot can no longer delete
 *     a successfully created row).
 */
export function mergeRemoteCollectionById<T extends { id: string }>(
  local: T[] | undefined,
  remote: T[] | undefined,
): T[] | undefined {
  if (!remote) return local;
  const localById = new Map((local ?? []).map((item) => [item.id, item]));
  const merged: T[] = remote.map((item) => {
    const localItem = localById.get(item.id);
    localById.delete(item.id);
    return localItem ?? item;
  });
  localById.forEach((item) => merged.push(item));
  return merged;
}

/**
 * Rows the local session created or changed WHILE the boot snapshot request was
 * in flight: exactly the rows a late (`Apps Script` cold start / 60s server
 * snapshot cache) response can no longer know about.
 *
 * Only these rows are allowed to override the remote payload. A row that merely
 * lived in the local cache before the request started is NOT returned, so a row
 * that was deleted from Google Sheets (for example a legacy row that an admin
 * cleans up later) is dropped by the next revalidation instead of being
 * resurrected forever.
 */
export function collectLocalWritesSince<T extends { id: string }>(
  before: T[] | undefined,
  after: T[] | undefined,
): T[] {
  // Without a baseline nothing can be PROVEN to be a local write, so no row is
  // allowed to override the remote payload (a cache row that was deleted from
  // the sheet must not be resurrected).
  if (!before || !after || after.length === 0) return [];
  const beforeById = new Map(before.map((item) => [item.id, item]));
  return after.filter((item) => {
    const previousItem = beforeById.get(item.id);
    return !previousItem || JSON.stringify(previousItem) !== JSON.stringify(item);
  });
}
