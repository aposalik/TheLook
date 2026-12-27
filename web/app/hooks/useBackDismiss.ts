"use client";

import { useEffect, useRef } from "react";

/**
 * Lets the browser's Back button (or the Android back gesture) close an overlay.
 *
 * Each open overlay owns one history entry, tagged with a token. All overlays share this
 * module's single `popstate` listener, because `history.back()` is asynchronous: two overlays
 * closing together would otherwise race each other.
 */
type Overlay = { token: string; pushed: boolean; dismiss: () => void };

const overlays: Overlay[] = [];
let counter = 0;
let unwinding = false;
let scheduled = false;

const currentToken = () => (window.history.state as { sheet?: string } | null)?.sheet;

function sync() {
  scheduled = false;
  if (unwinding) return;
  const token = currentToken();
  if (token && !overlays.some((overlay) => overlay.token === token)) {
    // The overlay behind this entry is gone, so the entry would be a dead Back press.
    unwinding = true;
    window.history.back();
    return;
  }
  for (const overlay of overlays) {
    if (overlay.pushed) continue;
    overlay.pushed = true;
    // Keep Next's own state: the router reloads the page on an entry it does not recognise.
    window.history.pushState({ ...window.history.state, sheet: overlay.token }, "");
  }
}

/** Deferred, so StrictMode's mount/unmount/mount does not touch the history. */
function scheduleSync() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(sync, 0);
}

function onPopState() {
  if (unwinding) {
    unwinding = false;
  } else {
    const index = overlays.findIndex((overlay) => overlay.token === currentToken());
    overlays.slice(index + 1).filter((overlay) => overlay.pushed).forEach((overlay) => overlay.dismiss());
  }
  scheduleSync();
}

export function useBackDismiss(open: boolean, onDismiss: () => void) {
  const dismissRef = useRef(onDismiss);
  useEffect(() => { dismissRef.current = onDismiss; });

  useEffect(() => {
    if (!open) return;
    const overlay: Overlay = {
      token: `${Date.now()}-${++counter}`,
      pushed: false,
      dismiss: () => dismissRef.current(),
    };
    // Registering the same function again is a no-op; it stays on to skip entries left behind.
    window.addEventListener("popstate", onPopState);
    overlays.push(overlay);
    scheduleSync();
    return () => {
      overlays.splice(overlays.indexOf(overlay), 1);
      scheduleSync();
    };
  }, [open]);
}
