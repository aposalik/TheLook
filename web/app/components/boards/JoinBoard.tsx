"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BOARD_LIMITS, INVITE_COOKIE, INVITE_COOKIE_PATH, type InvitePreview } from "@/lib/boards";
import AuthDialog from "../auth/AuthDialog";
import { useAuth } from "../auth/AuthProvider";
import { boardRequest, ErrorNote, fieldClass, labelClass, LoadState, primaryButton, ROLE_ABILITIES, ROLE_LABELS, useAction } from "./shared";

function rememberInvite(token: string, maxAge: number) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${INVITE_COOKIE}=${encodeURIComponent(token)}; Path=${INVITE_COOKIE_PATH}; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

function openBoard(boardId: string) {
  rememberInvite("", 0);
  // The workspace reads these parameters from window.location on first render, so load it fresh.
  window.location.replace(`/app?tool=boards&board=${boardId}`);
}

export default function JoinBoard({ token }: { token: string }) {
  const { user, isGuest } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <main className="grid min-h-screen place-items-center bg-[#F7F5F0] px-4 py-8 text-[#1A1A1A]">
      <section className="w-full max-w-md rounded-3xl border border-[#E8E3DB] bg-white p-6 shadow-xl shadow-black/5 sm:p-8">
        <p className="text-[10px] font-bold uppercase tracking-[.24em] text-[#5F4C34]">Board invitation</p>
        {!user || isGuest ? (
          <>
            <Heading>Sign in to see this invitation</Heading>
            <p className="mt-2 text-sm leading-6 text-[#5F4C34]">Boards need a permanent account, so the owner knows who is on them. You come back to this invitation after signing in.</p>
            <button type="button" onClick={() => { rememberInvite(token, 3600); setAuthOpen(true); }} className={`${primaryButton} mt-5 w-full`}>Sign in or create an account</button>
            <p className="mt-3 text-xs leading-5 text-[#8A8480]">If you confirm your email later or on another device, open the invite link again afterwards.</p>
          </>
        ) : <Invitation key={user.id} token={token} />}
      </section>
      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
    </main>
  );
}

const Heading = ({ children }: { children: ReactNode }) => <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight">{children}</h1>;

function Invitation({ token }: { token: string }) {
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [displayName, setDisplayName] = useState("");
  const { busy, error, run } = useAction();

  useEffect(() => {
    let active = true;
    boardRequest<{ preview: InvitePreview }>("/join/preview", "POST", { token }).then(
      (data) => { if (active) setPreview(data.preview); },
      (cause: Error) => { if (active) setPreviewError(cause.message); },
    );
    return () => { active = false; };
  }, [token, attempt]);

  if (!preview) {
    return (
      <>
        <Heading>You have been invited to a board</Heading>
        <LoadState error={previewError} onRetry={() => { setPreviewError(null); setAttempt(attempt + 1); }} />
      </>
    );
  }

  const { joinedBoardId } = preview;
  if (joinedBoardId) {
    return (
      <>
        <Heading>{preview.boardTitle}</Heading>
        <p className="mt-2 text-sm leading-6 text-[#5F4C34]">You are already on this board.</p>
        <button type="button" onClick={() => openBoard(joinedBoardId)} className={`${primaryButton} mt-5 w-full`}>Open board</button>
      </>
    );
  }

  return (
    <form onSubmit={(event) => { event.preventDefault(); void run(async () => openBoard((await boardRequest<{ boardId: string }>("/join", "POST", { token, displayName })).boardId)); }}>
      <Heading>{preview.boardTitle}</Heading>
      <p className="mt-2 break-words text-sm leading-6 text-[#5F4C34]"><strong className="font-semibold">{preview.inviterName}</strong> invited you as {preview.role === "editor" ? "an" : "a"} {ROLE_LABELS[preview.role].toLowerCase()}. {ROLE_LABELS[preview.role]}s {ROLE_ABILITIES[preview.role]}.</p>
      <label className={`${labelClass} mt-5`}>Your name on this board
        <input autoFocus required maxLength={BOARD_LIMITS.displayName} value={displayName} onChange={(event) => setDisplayName(event.target.value)} className={fieldClass} />
      </label>
      <p className="mt-1.5 text-xs leading-5 text-[#8A8480]">Members see this name, never your email, wardrobe or Looks. Only outfits you add yourself are shared.</p>
      <button type="submit" disabled={busy} className={`${primaryButton} mt-5 w-full`}>{busy ? "Joining…" : "Join board"}</button>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}
