"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { linksEndSoon, loadPage, mergeRefresh, reloadPages, whileVisible } from "@/lib/list-refresh";
import type { Item } from "@/lib/recommend";
import { WARDROBE_FEED_MAX_PAGE_SIZE, WARDROBE_FEED_PAGE_SIZE, type WardrobeFeedPage } from "@/lib/wardrobe-feed";
import {
  isWardrobeFeedFresh,
  mergeWardrobeFeedItems,
  parseWardrobeFeedCache,
  serializeWardrobeFeedCache,
  wardrobeFeedCacheKey,
  WARDROBE_FEED_CACHE_VERSION,
  type WardrobeFeedCacheRecord,
} from "@/lib/wardrobe-feed-cache";

const FEED_PATH = "/api/wardrobe/feed";
const LEGACY_WARDROBE_PREFIX = "thelook_wardrobe:";

type WardrobeFeedState = WardrobeFeedCacheRecord & {
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hydrated: boolean;
};

const EMPTY_STATE: WardrobeFeedState = {
  version: WARDROBE_FEED_CACHE_VERSION,
  items: [],
  nextOffset: 0,
  hasMore: true,
  updatedAt: 0,
  loading: false,
  loadingMore: false,
  error: null,
  hydrated: false,
};

const states = new Map<string, WardrobeFeedState>();
const listeners = new Map<string, Set<() => void>>();
/** One request per person at a time: a refresh and the next page would overwrite each other. */
const requests = new Map<string, { more: boolean; done: Promise<void> }>();

/** The server knows a garment once its picture is uploaded. */
const isSaved = (item: Item) => !item.image.startsWith("data:image/");

function getState(userId: string): WardrobeFeedState {
  return states.get(userId) ?? EMPTY_STATE;
}

function emit(userId: string): void {
  listeners.get(userId)?.forEach((listener) => listener());
}

function persist(userId: string, state: WardrobeFeedState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(wardrobeFeedCacheKey(userId), serializeWardrobeFeedCache(state));
  } catch {
    // Persistence is an optimization; memory cache remains authoritative for this tab.
  }
}

function setState(userId: string, update: (current: WardrobeFeedState) => WardrobeFeedState, shouldPersist = false): void {
  const next = update(getState(userId));
  states.set(userId, next);
  if (shouldPersist) persist(userId, next);
  emit(userId);
}

function hydrate(userId: string): WardrobeFeedState {
  const current = states.get(userId);
  if (current?.hydrated || typeof window === "undefined") return current ?? EMPTY_STATE;

  let cached: WardrobeFeedCacheRecord | null = null;
  try {
    cached = parseWardrobeFeedCache(window.localStorage.getItem(wardrobeFeedCacheKey(userId)));
    if (!cached) {
      const legacy = JSON.parse(window.localStorage.getItem(`${LEGACY_WARDROBE_PREFIX}${userId}`) ?? "[]") as Item[];
      if (Array.isArray(legacy) && legacy.length) {
        cached = { version: WARDROBE_FEED_CACHE_VERSION, items: legacy, nextOffset: 0, hasMore: true, updatedAt: 0 };
      }
    }
  } catch {
    cached = null;
  }

  const next: WardrobeFeedState = {
    ...EMPTY_STATE,
    ...(cached ?? {}),
    hydrated: true,
  };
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
  if (!more && !force && isWardrobeFeedFresh(current)) return;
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
        ? [await loadPage<WardrobeFeedPage>(FEED_PATH, offset, WARDROBE_FEED_PAGE_SIZE)]
        : await reloadPages<WardrobeFeedPage>(FEED_PATH, current.items.length, WARDROBE_FEED_PAGE_SIZE, WARDROBE_FEED_MAX_PAGE_SIZE);
      const received = pages.flatMap((page) => page.items);
      const last = pages[pages.length - 1]!;
      setState(userId, (state) => {
        const { waiting, stored } = mergeRefresh(current.items, state.items, received, isSaved);
        return {
          ...state,
          items: more ? mergeWardrobeFeedItems(state.items, received) : [...waiting, ...stored],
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

export function updateWardrobeFeed(userId: string, updater: (items: Item[]) => Item[]): void {
  hydrate(userId);
  setState(userId, (state) => ({ ...state, items: updater(state.items) }), true);
}

export function invalidateWardrobeFeed(userId: string): void {
  hydrate(userId);
  setState(userId, (state) => ({ ...state, updatedAt: 0 }), true);
}

export function useWardrobeFeed(userId: string | null | undefined) {
  const [state, setSnapshot] = useState<WardrobeFeedState>(() => userId ? getState(userId) : EMPTY_STATE);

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

  const mutate = useCallback((updater: (items: Item[]) => Item[]) => {
    if (userId) updateWardrobeFeed(userId, updater);
  }, [userId]);

  /** The garments with links that work, for a picture about to be drawn. Right after coming back, that means waiting for new ones. */
  const freshItems = useCallback(async () => {
    if (!userId) return [];
    const { items, updatedAt } = hydrate(userId);
    if (linksEndSoon(items.length, updatedAt)) await requestPage(userId, false, true);
    return getState(userId).items;
  }, [userId]);

  return { ...state, loadMore, refresh, mutate, freshItems };
}

/**
 * Loads further pages until the list has every garment in use. Suggestions and saved outfits can hold
 * older garments than the first page does, and only the list has a link that still works.
 */
export function useGarmentsInList(feed: ReturnType<typeof useWardrobeFeed>, inUse: Item[], active = true): void {
  const { items, hydrated, hasMore, loading, loadingMore, error, loadMore } = feed;
  const missing = useMemo(() => {
    const listed = new Set(items.map((item) => item.id));
    return inUse.some((item) => item.source === "user" && !listed.has(item.id));
  }, [inUse, items]);
  const loadNext = active && missing && hydrated && hasMore && !loading && !loadingMore && !error;

  useEffect(() => {
    if (loadNext) void loadMore();
  }, [loadMore, loadNext]);
}
