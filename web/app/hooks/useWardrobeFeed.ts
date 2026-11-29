"use client";

import { useCallback, useEffect, useState } from "react";
import type { Item } from "@/lib/recommend";
import type { WardrobeFeedPage } from "@/lib/wardrobe-feed";
import {
  isWardrobeFeedFresh,
  mergeWardrobeFeedItems,
  parseWardrobeFeedCache,
  serializeWardrobeFeedCache,
  wardrobeFeedCacheKey,
  WARDROBE_FEED_CACHE_VERSION,
  type WardrobeFeedCacheRecord,
} from "@/lib/wardrobe-feed-cache";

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
const requests = new Map<string, Promise<void>>();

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

async function requestPage(userId: string, offset: number, force = false): Promise<void> {
  const requestKey = `${userId}:${offset}`;
  const existingRequest = requests.get(requestKey);
  if (existingRequest) return existingRequest;

  const current = hydrate(userId);
  if (offset === 0 && !force && isWardrobeFeedFresh(current)) return;
  if (offset > 0 && !current.hasMore) return;

  setState(userId, (state) => ({
    ...state,
    loading: offset === 0 && state.items.length === 0,
    loadingMore: offset > 0,
    error: null,
  }));

  const promise = (async () => {
    try {
      const response = await fetch(`/api/wardrobe/feed?offset=${offset}&limit=36`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? `Wardrobe feed failed (${response.status}).`);
      }
      const page = await response.json() as WardrobeFeedPage;
      setState(userId, (state) => {
        const localOnly = offset === 0
          ? state.items.filter((item) => item.image.startsWith("data:image/") && !page.items.some((serverItem) => serverItem.id === item.id))
          : [];
        const cachedTail = offset === 0 && page.hasMore
          ? state.items.filter((item) => !item.image.startsWith("data:image/")).slice(page.items.length)
          : [];
        const items = offset === 0
          ? mergeWardrobeFeedItems(localOnly, [...page.items, ...cachedTail])
          : mergeWardrobeFeedItems(state.items, page.items);
        return {
          ...state,
          items,
          nextOffset: page.nextOffset,
          hasMore: page.hasMore,
          updatedAt: Date.now(),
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
      requests.delete(requestKey);
    }
  })();

  requests.set(requestKey, promise);
  return promise;
}

export function peekWardrobeFeed(userId: string): Item[] {
  return hydrate(userId).items;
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
    void requestPage(userId, 0);
    return () => {
      active = false;
      userListeners?.delete(subscription);
      if (userListeners?.size === 0) listeners.delete(userId);
    };
  }, [userId]);

  const loadMore = useCallback(async () => {
    if (!userId) return;
    const current = hydrate(userId);
    if (current.nextOffset !== null) await requestPage(userId, current.nextOffset);
  }, [userId]);

  const refresh = useCallback(async () => {
    if (userId) await requestPage(userId, 0, true);
  }, [userId]);

  const mutate = useCallback((updater: (items: Item[]) => Item[]) => {
    if (userId) updateWardrobeFeed(userId, updater);
  }, [userId]);

  return { ...state, loadMore, refresh, mutate };
}
