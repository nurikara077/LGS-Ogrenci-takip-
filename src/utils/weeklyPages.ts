export const WEEK_PAGE_SIZE = 500;

export function weekPageSize(total: number, page: number) {
  const offset = page * WEEK_PAGE_SIZE;
  if (!Number.isSafeInteger(page) || page < 0 || page > 2147483647 || (page && offset >= total)) {
    throw new Error('Invalid week page');
  }
  return Math.min(WEEK_PAGE_SIZE, total - offset);
}

// Only publish a complete week. A concurrent change must not leave a partial plan.
export async function loadWeek<T extends {id: string}, P extends {taskCount: number; tasks: T[]}>(
  read: (page: number) => Promise<P>, signal: AbortSignal,
): Promise<P> {
  const tasks: T[] = [];
  const seen = new Set<string>();
  let first: P | undefined;
  for (let page = 0; ; page++) {
    signal.throwIfAborted();
    const part = await read(page);
    signal.throwIfAborted();
    first ??= part;
    if (part.taskCount !== first.taskCount || part.tasks.length !== weekPageSize(first.taskCount, page)) {
      throw new Error('Week changed');
    }
    for (const task of part.tasks) {
      if (seen.has(task.id)) throw new Error('Duplicate task');
      seen.add(task.id);
      tasks.push(task);
    }
    if (tasks.length === first.taskCount) return {...first, tasks};
  }
}
