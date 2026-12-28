/** Links to a person's own pictures are signed for an hour. Lists ask for new ones ten minutes before that. */
const RENEW_AFTER_MS = 50 * 60 * 1000;
const CHECK_EVERY_MS = 60 * 1000;
/** A connection that goes quiet reports no error, and one that hangs would block every later refresh. */
const PAGE_LIMIT_MS = 30_000;

export function linksEndSoon(count: number, updatedAt: number, now = Date.now()): boolean {
  return count > 0 && now - updatedAt >= RENEW_AFTER_MS;
}

/** Runs `check` when the page comes back into view and every minute while it stays there. */
export function whileVisible(check: () => void): () => void {
  const run = () => { if (document.visibilityState === "visible") check(); };
  const timer = window.setInterval(run, CHECK_EVERY_MS);
  document.addEventListener("visibilitychange", run);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", run);
  };
}

export async function loadPage<Page>(path: string, offset: number, limit: number): Promise<Page> {
  const response = await fetch(`${path}?offset=${offset}&limit=${limit}`, {
    credentials: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout(PAGE_LIMIT_MS),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error ?? `The list failed to load (${response.status}).`);
  }
  return await response.json() as Page;
}

/** Loads a list from the start, as far as it was loaded before: links on pages left out would end. */
export async function reloadPages<Page>(path: string, count: number, pageSize: number, maxPageSize: number): Promise<Page[]> {
  const limit = Math.min(maxPageSize, Math.max(pageSize, count));
  const offsets = [0];
  while (offsets.length * limit < count) offsets.push(offsets.length * limit);
  return Promise.all(offsets.map((offset) => loadPage<Page>(path, offset, limit)));
}

/**
 * The server's answer, without undoing what happened on this device while it was on its way.
 * `waiting` holds what the server does not have yet, and `isSaved` tells whether it should have an entry.
 */
export function mergeRefresh<T extends { id: string }>(
  before: T[],
  now: T[],
  received: T[],
  isSaved: (entry: T) => boolean,
): { waiting: T[]; stored: T[] } {
  const earlier = new Map(before.map((entry) => [entry.id, entry]));
  const current = new Map(now.map((entry) => [entry.id, entry]));
  const answer = new Map(received.map((entry) => [entry.id, entry]));

  const waiting = now.filter((entry) => {
    const old = earlier.get(entry.id);
    return !answer.has(entry.id) && !(old && isSaved(old));
  });
  const stored = [...answer.values()].flatMap((entry) => {
    const old = earlier.get(entry.id);
    const mine = current.get(entry.id);
    if (old && !mine) return []; // Removed here meanwhile.
    const changed = old && mine
      ? Object.fromEntries(Object.entries(mine).filter(([key, value]) => value !== old[key as keyof T]))
      : {};
    return [{ ...mine, ...entry, ...changed }];
  });
  return { waiting, stored };
}
