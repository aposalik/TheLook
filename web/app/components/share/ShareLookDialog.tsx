"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Eye, EyeOff, Link2, Lock, RefreshCw } from "lucide-react";
import type { ShareExpiry, ShareStatus } from "@/lib/look-share";
import PanelFrame from "../PanelFrame";
import type { SavedLook } from "../Lookbook";

const EXPIRIES: Array<{ value: ShareExpiry; label: string }> = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "never", label: "No expiry" },
];

const PRIMARY = "inline-flex items-center justify-center gap-2 rounded-xl bg-[#1A1A1A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-50";
const SECONDARY = "inline-flex items-center justify-center gap-2 rounded-xl border border-[#D9D2C7] bg-white px-4 py-2.5 text-sm font-semibold text-[#3F3932] transition hover:bg-[#F7F5F0] disabled:opacity-50";

type ShareResponse = { share?: ShareStatus | null; path?: string; error?: string };
type Loaded = { state: "loading" } | { state: "ready"; share: ShareStatus | null } | { state: "guest" | "failed"; message?: string };

const formatDate = (value: string) => new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

async function fetchShare(endpoint: string): Promise<Loaded> {
  try {
    const response = await fetch(endpoint, { cache: "no-store" });
    const body = await response.json().catch(() => ({})) as ShareResponse;
    if (response.ok) return { state: "ready", share: body.share ?? null };
    return { state: response.status === 403 ? "guest" : "failed", message: body.error };
  } catch {
    return { state: "failed" };
  }
}

export default function ShareLookDialog({ look, onClose }: { look: SavedLook; onClose: () => void }) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [share, setShare] = useState<ShareStatus | null>(null);
  // Tied to createdAt so a link that has since been replaced is never offered for copying.
  const [link, setLink] = useState<{ url: string; createdAt: string } | null>(null);
  const [expiry, setExpiry] = useState<ShareExpiry>("30d");
  const [confirming, setConfirming] = useState<"stop" | "replace" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const linkRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const endpoint = `/api/looks/${look.id}/share`;

  const load = useCallback(() => fetchShare(endpoint).then((result) => {
    if (result.state === "ready") setShare(result.share);
    setLoaded(result);
  }), [endpoint]);

  useEffect(() => { void load(); }, [load]);

  async function send(method: "POST" | "PATCH" | "DELETE", payload: object | undefined, success: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    setCopied(false);
    try {
      const response = await fetch(endpoint, {
        method,
        ...(payload && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
      });
      const body = await response.json().catch(() => ({})) as ShareResponse;
      if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status}).`);
      const next = body.share ?? null;
      setShare(next);
      if (body.path && next) setLink({ url: `${window.location.origin}${body.path}`, createdAt: next.createdAt });
      setNotice(success);
    } catch (cause) {
      setError(cause instanceof TypeError ? "Couldn't reach TheLook. Check your connection and try again." : (cause as Error).message);
      // The change may still have landed, so show what the server now holds.
      await load();
    } finally {
      setBusy(false);
      setConfirming(null);
      contentRef.current?.focus();
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      linkRef.current?.select();
      setNotice("Your browser blocked copying. The link is selected, so copy it manually.");
    }
  }

  const createLink = () => send("POST", { expiry }, "Your new link is ready.");
  const cancelConfirm = () => { setConfirming(null); contentRef.current?.focus(); };
  const visibleLink = link && link.createdAt === share?.createdAt ? link.url : null;

  return (
    <PanelFrame title="Share outfit" description={look.stylistTitle ?? "Manual Outfit"} size="sm" onClose={onClose}>
      <div ref={contentRef} tabIndex={-1} aria-busy={busy} className="space-y-5 outline-none">
        {loaded.state === "loading" && <p role="status" className="text-sm text-[#8A8480]">Checking sharing status…</p>}

        {loaded.state === "guest" && (
          <div className="space-y-4">
            <StatusRow icon={Lock} title="Private">{loaded.message ?? "Sharing needs a free account."}</StatusRow>
            <p className="text-sm leading-6 text-[#6F6861]">Guest wardrobes don&apos;t move into an account, so you would recreate this outfit after signing up.</p>
            {/* A full load: the workspace reads ?auth= only when it mounts. */}
            <a href="/app?auth=create" className={`${PRIMARY} w-full`}>Create free account</a>
          </div>
        )}

        {loaded.state === "failed" && (
          <div className="space-y-4">
            <p role="alert" className="text-sm leading-6 text-rose-700">{loaded.message ?? "Couldn't check whether this outfit is shared."}</p>
            <button type="button" onClick={() => { setLoaded({ state: "loading" }); void load(); }} className={SECONDARY}>Try again</button>
          </div>
        )}

        {loaded.state === "ready" && (
          <>
            {!share && <StatusRow icon={Lock} title="Private">Only you can see this outfit until you create a link.</StatusRow>}
            {share && !share.expired && (
              <StatusRow icon={Link2} title="Anyone with the link can view">
                Created {formatDate(share.createdAt)}. {share.expiresAt ? `Expires ${formatDate(share.expiresAt)}.` : "No expiry."}
              </StatusRow>
            )}
            {share?.expired && share.expiresAt && (
              <StatusRow icon={Lock} title="Link expired">It stopped working on {formatDate(share.expiresAt)}. Choosing a new expiry makes the same link work again.</StatusRow>
            )}

            {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm leading-5 text-rose-700">{error}</p>}
            {notice && <p role="status" className="rounded-xl border border-[#D9C6A8] bg-[#FBF8F1] px-3 py-2.5 text-sm leading-5 text-[#5F4C34]">{notice}</p>}

            {!share && (
              <div className="space-y-4">
                <ExpiryChoice value={expiry} onChange={setExpiry} disabled={busy} />
                <button type="button" onClick={() => void createLink()} disabled={busy} className={`${PRIMARY} w-full`}><Link2 aria-hidden="true" className="h-4 w-4" />{busy ? "Creating…" : "Create link"}</button>
              </div>
            )}

            {share && visibleLink && (
              <div>
                <div className="flex gap-2">
                  <input ref={linkRef} readOnly value={visibleLink} aria-label="Share link" onFocus={(event) => event.target.select()} className="min-w-0 flex-1 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] px-3 py-2.5 text-xs" />
                  <button type="button" onClick={() => void copy()} className={`${PRIMARY} shrink-0`}>{copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}<span aria-live="polite">{copied ? "Copied" : "Copy"}</span></button>
                </div>
                <p className="mt-2 text-xs leading-5 text-[#8A8480]">Copy it now. We don&apos;t keep a readable copy, so it can&apos;t be shown again after you close this window.</p>
              </div>
            )}
            {share && !visibleLink && (
              <p className="text-sm leading-6 text-[#6F6861]">We don&apos;t keep a readable copy of the link, so it can&apos;t be shown again. If you no longer have it, create a new one.</p>
            )}

            {share && (
              <div className="space-y-4 border-t border-[#E8E3DB] pt-5">
                <div>
                  <p className="text-xs leading-5 text-[#8A8480]">Viewers see the outfit as it was when you shared it. Later edits stay private until you update the shared version.</p>
                  <button type="button" onClick={() => void send("PATCH", { refresh: true }, "The link now shows the latest saved version.")} disabled={busy} className={`${SECONDARY} mt-2 w-full`}><RefreshCw aria-hidden="true" className="h-4 w-4" />Update shared version</button>
                </div>
                <fieldset disabled={busy}>
                  <legend className="text-xs font-semibold text-[#5F4C34]">Change expiry, counted from today</legend>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {EXPIRIES.map(({ value, label }) => (
                      <button key={value} type="button" onClick={() => void send("PATCH", { expiry: value }, "Expiry updated.")} className="rounded-xl border border-[#E8E3DB] bg-white px-2 py-2 text-xs font-semibold text-[#5F4C34] hover:border-[#C4A882] disabled:opacity-50">{label}</button>
                    ))}
                  </div>
                </fieldset>

                {!confirming && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button type="button" onClick={() => setConfirming("replace")} disabled={busy} className={SECONDARY}>Create new link</button>
                    <button type="button" onClick={() => setConfirming("stop")} disabled={busy} className={`${SECONDARY} !text-rose-700`}>Stop sharing</button>
                  </div>
                )}
                {confirming && (
                  <div role="group" aria-label={confirming === "stop" ? "Confirm stop sharing" : "Confirm new link"} className="space-y-3 rounded-2xl border border-[#E8E3DB] bg-[#F7F5F0] p-4">
                    <p className="text-sm leading-6">{confirming === "stop" ? "Stop sharing this outfit? The link stops working immediately and can't be restored." : "Create a new link? The current link stops working immediately, and the new one shows the latest saved version."}</p>
                    {confirming === "replace" && <ExpiryChoice value={expiry} onChange={setExpiry} disabled={busy} />}
                    <div className="flex flex-wrap justify-end gap-2">
                      <button type="button" autoFocus onClick={cancelConfirm} disabled={busy} className={SECONDARY}>Cancel</button>
                      {confirming === "stop"
                        ? <button type="button" onClick={() => void send("DELETE", undefined, "Sharing stopped. The link no longer works.")} disabled={busy} className={`${PRIMARY} !bg-rose-700 hover:!bg-rose-800`}>{busy ? "Stopping…" : "Stop sharing"}</button>
                        : <button type="button" onClick={() => void createLink()} disabled={busy} className={PRIMARY}>{busy ? "Creating…" : "Replace link"}</button>}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <div className="space-y-2 rounded-2xl bg-[#F7F5F0] p-4 text-xs leading-5 text-[#6F6861]">
          <p className="flex gap-2.5"><Eye aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#5F4C34]" /><span><strong className="text-[#1A1A1A]">Viewers see</strong> the outfit image, its title, and each garment&apos;s name, category and colour.</span></p>
          <p className="flex gap-2.5"><EyeOff aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#5F4C34]" /><span><strong className="text-[#1A1A1A]">Viewers never see</strong> your name, email, photos of you, the rest of your wardrobe, notes, dates or shop links.</span></p>
        </div>
      </div>
    </PanelFrame>
  );
}

function StatusRow({ icon: Icon, title, children }: { icon: typeof Lock; title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F7F5F0] text-[#5F4C34]"><Icon aria-hidden="true" className="h-4 w-4" /></span>
      <div className="min-w-0"><p className="text-sm font-semibold">{title}</p><p className="mt-0.5 text-sm leading-5 text-[#6F6861]">{children}</p></div>
    </div>
  );
}

function ExpiryChoice({ value, onChange, disabled }: { value: ShareExpiry; onChange: (value: ShareExpiry) => void; disabled: boolean }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="text-xs font-semibold text-[#5F4C34]">Link expires after</legend>
      <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-1">
        {EXPIRIES.map((option) => (
          <label key={option.value} className={`cursor-pointer rounded-lg px-2 py-2 text-center text-xs font-semibold transition focus-within:ring-2 focus-within:ring-[#C4A882] ${value === option.value ? "bg-white text-[#1A1A1A] shadow-sm" : "text-[#81786d]"}`}>
            <input type="radio" name="share-expiry" value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="sr-only" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
