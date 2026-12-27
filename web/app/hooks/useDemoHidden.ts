"use client";

import { useCallback, useSyncExternalStore } from "react";

const DEMO_HIDDEN_KEY = "thelook_demo_hidden";
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Whether the demo collection is hidden. Every view reads the same stored value. */
export function useDemoHidden(): [hidden: boolean, toggle: () => void] {
  const hidden = useSyncExternalStore(subscribe, () => localStorage.getItem(DEMO_HIDDEN_KEY) === "1", () => false);
  const toggle = useCallback(() => {
    localStorage.setItem(DEMO_HIDDEN_KEY, hidden ? "0" : "1");
    listeners.forEach((notify) => notify());
  }, [hidden]);
  return [hidden, toggle];
}
