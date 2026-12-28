"use client";

import { useCallback, useEffect, useState } from "react";
import { linksEndSoon, loadPage, mergeRefresh, reloadPages, whileVisible } from "@/lib/list-refresh";
import {
  SAVED_LOOKS_FEED_MAX_PAGE_SIZE,
  SAVED_LOOKS_FEED_PAGE_SIZE,
  type SavedLookFeedItem,
  type SavedLookFeedPage,
} from "@/lib/saved-looks-feed";
import {
  isSavedLooksFeedFresh,
  mergeSavedLooks,
  parseSavedLooksFeedCache,
  savedLooksFeedCacheKey,
  serializeSavedLooksFeedCache,
  SAVED_LOOKS_FEED_CACHE_VERSION,
  type SavedLooksFeedCacheRecord,
} from "@/lib/saved-looks-feed-cache";

const FEED_PATH = "/api/looks";
const LEGACY_LOOKS_PREFIX = "thelook_looks:";

type SavedLooksFeedState = SavedLooksFeedCacheRecord & {
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hydrated: boolean;
};

const EMPTY_STATE: SavedLooksFeedState = {
  version: SAVED_LOOKS_FEED_CACHE_VERSION,
  looks: [],
  nextOffset: 0,
  hasMore: true,
  updatedAt: 0,
  loading: false,
  loadingMore: false,
  error: null,
  hydrated: false,
};

const states = new Map<string, SavedLooksFeedState>();
const listeners = new Map<string, Set<() => void>>();
/** One request per person at a time: a refresh and the next page would overwrite each other. */
const requests = new Map<string, { more: boolean; done: Promise<void> }>();

/** A look carries no sign of being saved, so a new one gets a minute to reach the server. */
const isSaved = (look: SavedLookFeedItem) => Date.now() - look.createdAt > 60_000;

function getState(userId: string): SavedLooksFeedState {
  return states.get(userId) ?? EMPTY_STATE;
}

function emit(userId: string): void {
  listeners.get(userId)?.forEach((listener) => listener());
}

function persist(userId: string, state: SavedLooksFeedState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(savedLooksFeedCacheKey(userId), serializeSavedLooksFeedCache(state));
  } catch {
    // Persistence is best-effort; the shared in-memory cache still serves this tab.
  }
}

function setState(userId: string, update: (current: SavedLooksFeedState) => SavedLooksFeedState, shouldPersist = false): void {
  const next = update(getState(userId));
  states.set(userId, next);
  if (shouldPersist) persist(userId, next);
  emit(userId);
}

function hydrate(userId: string): SavedLooksFeedState {
  const current = states.get(userId);
  if (current?.hydrated || typeof window === "undefined") return current ?? EMPTY_STATE;

  let cached: SavedLooksFeedCacheRecord | null = null;
  try {
    cached = parseSavedLooksFeedCache(window.localStorage.getItem(savedLooksFeedCacheKey(userId)));
    if (!cached) {
      const legacy = JSON.parse(window.localStorage.getItem(`${LEGACY_LOOKS_PREFIX}${userId}`) ?? "[]") as SavedLookFeedItem[];
      if (Array.isArray(legacy) && legacy.length) {
        cached = { version: SAVED_LOOKS_FEED_CACHE_VERSION, looks: legacy, nextOffset: 0, hasMore: true, updatedAt: 0 };
      }
    }
  } catch {
    cached = null;
  }

  const next: SavedLooksFeedState = { ...EMPTY_STATE, ...(cached ?? {}), hydrated: true };
  states.set(userId, next);
  emit(userId);
  return next;
}

async function requestPage(userId: string, more = false, force = false): Promise<void> {
  const running = requests.get(userId);
  if (running) {
    await running.done;
    // Everyone who asked for the same thing meanwhile shares the answer.
    return running.more === more ? undefined : requestPage(userId, more, force);
  }

  const current = hydrate(userId);
  if (!more && !force && isSavedLooksFeedFresh(current)) return;
  const offset = more ? current.nextOffset : 0;
  if (offset === null || (more && !current.hasMore)) return;

  setState(userId, (state) => ({
    ...state,
    loading: !more && state.looks.length === 0,
    loadingMore: more,
    error: null,
  }));

  const done = (async () => {
    try {
      const pages = more
        ? [await loadPage<SavedLookFeedPage>(FEED_PATH, offset, SAVED_LOOKS_FEED_PAGE_SIZE)]
        : await reloadPages<SavedLookFeedPage>(FEED_PATH, current.looks.length, SAVED_LOOKS_FEED_PAGE_SIZE, SAVED_LOOKS_FEED_MAX_PAGE_SIZE);
      const received = pages.flatMap((page) => page.looks);
      const last = pages[pages.length - 1]!;
      setState(userId, (state) => {
        const { waiting, stored } = mergeRefresh(current.looks, state.looks, received, isSaved);
        return {
          ...state,
          looks: more ? mergeSavedLooks(state.looks, received) : [...waiting, ...stored],
          nextOffset: last.nextOffset,
          hasMore: last.hasMore,
          updatedAt: more ? state.updatedAt : Date.now(), // The oldest links decide.
          loading: false,
          loadingMore: false,
          error: null,
        };
      }, true);
    } catch (error) {
      setState(userId, (state) => ({
        ...state,
        loading: false,
        loadingMore: false,
        nextOffset: state.looks.length ? state.nextOffset : null,
        hasMore: state.looks.length ? state.hasMore : false,
        error: error instanceof Error ? error.message : String(error),
      }));
    } finally {
      requests.delete(userId);
    }
  })();

  requests.set(userId, { more, done });
  return done;
}

/** Asks for new links before the old ones end, and again for a list that failed to load. */
function renew(userId: string): void {
  const { looks, updatedAt, error } = getState(userId);
  if (error !== null || linksEndSoon(looks.length, updatedAt)) void requestPage(userId, false, true);
}

export function updateSavedLooksFeed(userId: string, updater: (looks: SavedLookFeedItem[]) => SavedLookFeedItem[]): void {
  hydrate(userId);
  setState(userId, (state) => ({ ...state, looks: updater(state.looks) }), true);
}

export function invalidateSavedLooksFeed(userId: string): void {
  hydrate(userId);
  setState(userId, (state) => ({ ...state, updatedAt: 0 }), true);
}

export function useSavedLooksFeed(userId: string | null | undefined) {
  const [state, setSnapshot] = useState<SavedLooksFeedState>(() => userId ? getState(userId) : EMPTY_STATE);

  useEffect(() => {
    let active = true;
    if (!userId) {
      queueMicrotask(() => { if (active) setSnapshot(EMPTY_STATE); });
      return () => { active = false; };
    }
    const subscription = () => setSnapshot(getState(userId));
    hydrate(userId);
    let userListeners = listeners.get(userId);
    if (!userListeners) {
      userListeners = new Set();
      listeners.set(userId, userListeners);
    }
    userListeners.add(subscription);
    queueMicrotask(() => { if (active) subscription(); });
    void requestPage(userId);
    const stopRenewing = whileVisible(() => renew(userId));
    return () => {
      active = false;
      stopRenewing();
      userListeners?.delete(subscription);
      if (userListeners?.size === 0) listeners.delete(userId);
    };
  }, [userId]);

  const loadMore = useCallback(async () => {
    // On a list that never loaded, the next page is the first one.
    if (userId) await requestPage(userId, hydrate(userId).nextOffset !== 0);
  }, [userId]);

  const refresh = useCallback(async () => {
    if (userId) await requestPage(userId, false, true);
  }, [userId]);

  const mutate = useCallback((updater: (looks: SavedLookFeedItem[]) => SavedLookFeedItem[]) => {
    if (userId) updateSavedLooksFeed(userId, updater);
  }, [userId]);

  return { ...state, loadMore, refresh, mutate };
}
