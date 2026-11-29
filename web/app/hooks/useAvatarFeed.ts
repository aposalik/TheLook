"use client";

import { useCallback, useEffect, useState } from "react";
import type { AvatarFeedItem, AvatarFeedPage } from "@/lib/avatar-feed";
import {
  avatarFeedCacheKey,
  isAvatarFeedFresh,
  mergeAvatarFeedItems,
  parseAvatarFeedCache,
  serializeAvatarFeedCache,
  AVATAR_FEED_CACHE_VERSION,
  type AvatarFeedCacheRecord,
} from "@/lib/avatar-feed-cache";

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
const requests = new Map<string, Promise<void>>();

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

async function requestPage(userId: string, offset: number, force = false): Promise<void> {
  const requestKey = `${userId}:${offset}`;
  const existingRequest = requests.get(requestKey);
  if (existingRequest) return existingRequest;

  const current = hydrate(userId);
  if (offset === 0 && !force && isAvatarFeedFresh(current)) return;
  if (offset > 0 && !current.hasMore) return;

  setState(userId, (state) => ({
    ...state,
    loading: offset === 0 && state.items.length === 0,
    loadingMore: offset > 0,
    error: null,
  }));

  const promise = (async () => {
    try {
      const response = await fetch(`/api/avatar/feed?offset=${offset}&limit=24`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? `Avatar feed failed (${response.status}).`);
      }
      const page = await response.json() as AvatarFeedPage;
      setState(userId, (state) => {
        const localOnly = offset === 0
          ? state.items.filter((item) => item.url.startsWith("data:image/") && !page.items.some((serverItem) => serverItem.id === item.id))
          : [];
        const cachedTail = offset === 0 && page.hasMore
          ? state.items.filter((item) => !item.url.startsWith("data:image/")).slice(page.items.length)
          : [];
        const items = offset === 0
          ? mergeAvatarFeedItems(localOnly, [...page.items, ...cachedTail])
          : mergeAvatarFeedItems(state.items, page.items);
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
    if (remote) void requestPage(userId, 0);
    return () => {
      active = false;
      userListeners?.delete(subscription);
      if (userListeners?.size === 0) listeners.delete(userId);
    };
  }, [remote, userId]);

  const loadMore = useCallback(async () => {
    if (!userId || !remote) return;
    const current = hydrate(userId);
    if (current.nextOffset !== null) await requestPage(userId, current.nextOffset);
  }, [remote, userId]);

  const refresh = useCallback(async () => {
    if (userId && remote) await requestPage(userId, 0, true);
  }, [remote, userId]);

  const mutate = useCallback((updater: (items: AvatarFeedItem[]) => AvatarFeedItem[]) => {
    if (userId) updateAvatarFeed(userId, updater);
  }, [userId]);

  return { ...state, loadMore, refresh, mutate };
}
