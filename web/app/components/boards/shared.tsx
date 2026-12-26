"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import type { BoardRole } from "@/lib/boards";
import AccountPrompt from "../AccountPrompt";

export const primaryButton = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1A1A1A] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButton = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D9C6A8] bg-[#FBF8F1] px-3 py-2 text-xs font-semibold text-[#5F4C34] transition hover:border-[#B99B70] disabled:cursor-not-allowed disabled:opacity-50";
export const dangerButton = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E3DB] bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:border-rose-300 disabled:opacity-50";
export const fieldClass = "mt-1.5 w-full rounded-xl border border-[#E8E3DB] bg-white px-3 py-2.5 text-sm font-normal text-[#1A1A1A] outline-none focus:border-[#C4A882] focus:ring-2 focus:ring-[#C4A882]/20";
export const labelClass = "block text-xs font-semibold text-[#5F4C34]";

export const ROLE_LABELS: Record<BoardRole, string> = { owner: "Owner", editor: "Editor", viewer: "Viewer" };
export const ROLE_ABILITIES = { editor: "can see outfits, comment and add their own outfits", viewer: "can see outfits and comment" };

class BoardRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function boardRequest<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/boards${path}`, {
    method,
    cache: "no-store",
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  }).catch(() => null);
  if (!response) throw new Error("Could not reach TheLook. Check your connection and try again.");
  const payload = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !payload) throw new BoardRequestError(payload?.error ?? "Something went wrong. Please try again.", response.status);
  return payload;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Please try again.");

/** A failed reload drops the old data, so someone removed from a board stops seeing it. */
export function useBoardData<T>(path: string) {
  const [state, setState] = useState<{ data: T | null; error: string | null; status?: number }>({ data: null, error: null });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    boardRequest<T>(path).then(
      (data) => { if (active) setState({ data, error: null }); },
      (error) => { if (active) setState({ data: null, error: messageOf(error), status: error instanceof BoardRequestError ? error.status : undefined }); },
    );
    return () => { active = false; };
  }, [path, version]);

  return { ...state, reload };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-800">{children}</p> : null;
}

/** Pass `status` only inside the workspace: the account prompt links to its `?auth` dialog. */
export function LoadState({ error, status, onRetry }: { error: string | null; status?: number; onRetry: () => void }) {
  if (!error) return <p role="status" className="flex items-center gap-2 py-6 text-sm text-[#8A8480]"><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />Loading…</p>;
  if (status === 401 || status === 403) return <AccountPrompt message={error} status={status} />;
  return <div><ErrorNote>{error}</ErrorNote><button type="button" onClick={onRetry} className={`${secondaryButton} mt-3`}>Try again</button></div>;
}

export function ConfirmButton({ label, icon, question, confirmLabel, onConfirm }: {
  label: string;
  icon?: ReactNode;
  question: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();

  if (!asking) return <button type="button" onClick={() => setAsking(true)} className={dangerButton}>{icon}{label}</button>;
  return (
    <div role="group" aria-label={label} className="w-full rounded-xl border border-rose-200 bg-rose-50/60 p-3">
      <p className="text-xs leading-5 text-[#1A1A1A]">{question}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button type="button" autoFocus disabled={busy} onClick={() => setAsking(false)} className="rounded-xl border border-[#E8E3DB] bg-white px-3 py-2 text-xs font-semibold">Cancel</button>
        <button type="button" disabled={busy} onClick={() => void run(async () => { await onConfirm(); setAsking(false); })} className="rounded-xl bg-rose-700 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50">{busy ? "Please wait…" : confirmLabel}</button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

export function AudienceNotice() {
  return (
    <p className="rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] px-3 py-2.5 text-xs leading-5 text-[#5F4C34]">
      <strong className="font-semibold">Who can see it:</strong> everyone on the board now, and anyone who joins later. They get a frozen copy of the outfit picture with its garment names, categories and colours, never your wardrobe, Looks, email or plans. The copy stays until the owner removes it or you do while you are an editor, even if you leave the board or delete the original.
    </p>
  );
}
