"use client";

import { useCallback, useEffect, useState } from "react";
import { AVATAR_FEED_MAX_PAGE_SIZE, AVATAR_FEED_PAGE_SIZE, type AvatarFeedItem, type AvatarFeedPage } from "@/lib/avatar-feed";
import {
  avatarFeedCacheKey,
  isAvatarFeedFresh,
  mergeAvatarFeedItems,
  parseAvatarFeedCache,
  serializeAvatarFeedCache,
  AVATAR_FEED_CACHE_VERSION,
  type AvatarFeedCacheRecord,
} from "@/lib/avatar-feed-cache";
import { linksEndSoon, loadPage, mergeRefresh, reloadPages, whileVisible } from "@/lib/list-refresh";

const FEED_PATH = "/api/avatar/feed";
const LEGACY_AVATAR_PREFIX = "thelook_avatars:";

type AvatarFeedState = AvatarFeedCacheRecord & {
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hydrated: boolean;
};

const EMPTY_STATE: AvatarFeedState = {
  version: AVATAR_FEED_CACHE_VERSION,
  items: [],
  nextOffset: 0,
  hasMore: true,
  updatedAt: 0,
  loading: false,
  loadingMore: false,
  error: null,
  hydrated: false,
};

const states = new Map<string, AvatarFeedState>();
const listeners = new Map<string, Set<() => void>>();
/** One request per person at a time: a refresh and the next page would overwrite each other. */
const requests = new Map<string, { more: boolean; done: Promise<void> }>();

/** The server knows a photo once it is uploaded. */
const isSaved = (item: AvatarFeedItem) => !item.url.startsWith("data:image/");

function getState(userId: string): AvatarFeedState {
  return states.get(userId) ?? EMPTY_STATE;
}

function emit(userId: string): void {
  listeners.get(userId)?.forEach((listener) => listener());
}

function persist(userId: string, state: AvatarFeedState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(avatarFeedCacheKey(userId), serializeAvatarFeedCache(state));
    // Keep the established key current for compatibility with older clients.
    window.localStorage.setItem(`${LEGACY_AVATAR_PREFIX}${userId}`, JSON.stringify(state.items));
  } catch {
    // Persistence is an optimization; memory cache remains authoritative for this tab.
  }
}

function setState(userId: string, update: (current: AvatarFeedState) => AvatarFeedState, shouldPersist = false): void {
  const next = update(getState(userId));
  states.set(userId, next);
  if (shouldPersist) persist(userId, next);
  emit(userId);
}

function hydrate(userId: string): AvatarFeedState {
  const current = states.get(userId);
  if (current?.hydrated || typeof window === "undefined") return current ?? EMPTY_STATE;

  let cached: AvatarFeedCacheRecord | null = null;
  try {
    cached = parseAvatarFeedCache(window.localStorage.getItem(avatarFeedCacheKey(userId)));
    if (!cached) {
      const legacy = JSON.parse(window.localStorage.getItem(`${LEGACY_AVATAR_PREFIX}${userId}`) ?? "[]") as AvatarFeedItem[];
      if (Array.isArray(legacy) && legacy.length) {
        cached = {
          version: AVATAR_FEED_CACHE_VERSION,
          items: legacy,
          nextOffset: 0,
          hasMore: true,
          updatedAt: 0,
        };
      }
    }
  } catch {
    cached = null;
  }

  const next: AvatarFeedState = { ...EMPTY_STATE, ...(cached ?? {}), hydrated: true };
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
  if (!more && !force && isAvatarFeedFresh(current)) return;
  const offset = more ? current.nextOffset : 0;
  if (offset === null || (more && !current.hasMore)) return;

  setState(userId, (state) => ({
    ...state,
    loading: !more && state.items.length === 0,
    loadingMore: more,
    error: null,
  }));

  const done = (async () => {
    try {
      const pages = more
        ? [await loadPage<AvatarFeedPage>(FEED_PATH, offset, AVATAR_FEED_PAGE_SIZE)]
        : await reloadPages<AvatarFeedPage>(FEED_PATH, current.items.length, AVATAR_FEED_PAGE_SIZE, AVATAR_FEED_MAX_PAGE_SIZE);
      const received = pages.flatMap((page) => page.items);
      const last = pages[pages.length - 1]!;
      setState(userId, (state) => {
        const { waiting, stored } = mergeRefresh(current.items, state.items, received, isSaved);
        return {
          ...state,
          items: more ? mergeAvatarFeedItems(state.items, received) : [...stored, ...waiting],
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
        nextOffset: state.items.length ? state.nextOffset : null,
        hasMore: state.items.length ? state.hasMore : false,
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
  const { items, updatedAt, error } = getState(userId);
  if (error !== null || linksEndSoon(items.length, updatedAt)) void requestPage(userId, false, true);
}

export function peekAvatarFeed(userId: string): AvatarFeedItem[] {
  return hydrate(userId).items;
}

export function updateAvatarFeed(userId: string, updater: (items: AvatarFeedItem[]) => AvatarFeedItem[]): void {
  hydrate(userId);
  setState(userId, (state) => ({ ...state, items: updater(state.items) }), true);
}

export function invalidateAvatarFeed(userId: string): void {
  hydrate(userId);
  setState(userId, (state) => ({ ...state, updatedAt: 0 }), true);
}

export function useAvatarFeed(userId: string | null | undefined, remote = true) {
  const [state, setSnapshot] = useState<AvatarFeedState>(() => userId ? getState(userId) : EMPTY_STATE);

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
    if (remote) void requestPage(userId);
    const stopRenewing = remote ? whileVisible(() => renew(userId)) : undefined;
    return () => {
      active = false;
      stopRenewing?.();
      userListeners?.delete(subscription);
      if (userListeners?.size === 0) listeners.delete(userId);
    };
  }, [remote, userId]);

  const loadMore = useCallback(async () => {
    // On a list that never loaded, the next page is the first one.
    if (userId && remote) await requestPage(userId, hydrate(userId).nextOffset !== 0);
  }, [remote, userId]);

  const refresh = useCallback(async () => {
    if (userId && remote) await requestPage(userId, false, true);
  }, [remote, userId]);

  const mutate = useCallback((updater: (items: AvatarFeedItem[]) => AvatarFeedItem[]) => {
    if (userId) updateAvatarFeed(userId, updater);
  }, [userId]);

  return { ...state, loadMore, refresh, mutate };
}
