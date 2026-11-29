"use client";

import { useCallback, useEffect, useState } from "react";
import type { SavedLookFeedItem, SavedLookFeedPage } from "@/lib/saved-looks-feed";
import {
  isSavedLooksFeedFresh,
  mergeSavedLooks,
  parseSavedLooksFeedCache,
  savedLooksFeedCacheKey,
  serializeSavedLooksFeedCache,
  SAVED_LOOKS_FEED_CACHE_VERSION,
  type SavedLooksFeedCacheRecord,
} from "@/lib/saved-looks-feed-cache";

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
const requests = new Map<string, Promise<void>>();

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

async function requestPage(userId: string, offset: number, force = false): Promise<void> {
  const requestKey = `${userId}:${offset}`;
  const existing = requests.get(requestKey);
  if (existing) return existing;

  const current = hydrate(userId);
  if (offset === 0 && !force && isSavedLooksFeedFresh(current)) return;
  if (offset > 0 && !current.hasMore) return;
  setState(userId, (state) => ({
    ...state,
    loading: offset === 0 && state.looks.length === 0,
    loadingMore: offset > 0,
    error: null,
  }));

  const promise = (async () => {
    try {
      const response = await fetch(`/api/looks?offset=${offset}&limit=24`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? `Saved Looks feed failed (${response.status}).`);
      }
      const page = await response.json() as SavedLookFeedPage;
      setState(userId, (state) => {
        const cachedTail = offset === 0 && page.hasMore ? state.looks.slice(page.looks.length) : [];
        return {
          ...state,
          looks: offset === 0
            ? mergeSavedLooks([], [...page.looks, ...cachedTail])
            : mergeSavedLooks(state.looks, page.looks),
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
        nextOffset: state.looks.length ? state.nextOffset : null,
        hasMore: state.looks.length ? state.hasMore : false,
        error: error instanceof Error ? error.message : String(error),
      }));
    } finally {
      requests.delete(requestKey);
    }
  })();
  requests.set(requestKey, promise);
  return promise;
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

  const mutate = useCallback((updater: (looks: SavedLookFeedItem[]) => SavedLookFeedItem[]) => {
    if (userId) updateSavedLooksFeed(userId, updater);
  }, [userId]);

  return { ...state, loadMore, refresh, mutate };
}
