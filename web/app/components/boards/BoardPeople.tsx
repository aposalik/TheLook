"use client";

import { useState } from "react";
import { Copy, Link2 } from "lucide-react";
import { BOARD_LIMITS, type BoardDetail, type BoardMember, type InviteRole } from "@/lib/boards";
import { boardRequest, ConfirmButton, ErrorNote, fieldClass, labelClass, primaryButton, ROLE_ABILITIES, ROLE_LABELS, secondaryButton, useAction } from "./shared";

const EXPIRY_DAYS = [1, 7, 14];

export default function BoardPeople({ board, onChanged }: { board: BoardDetail; onChanged: () => void }) {
  const isOwner = board.role === "owner";
  return (
    <div className="space-y-6">
      <ul className="divide-y divide-[#E8E3DB] rounded-xl border border-[#E8E3DB]">
        {board.members.map((member) => (
          <li key={member.userId} className="flex flex-wrap items-center gap-2 px-4 py-3">
            <span className="min-w-0 flex-1 break-words text-sm font-medium">{member.displayName}{member.userId === board.userId && <span className="font-normal text-[#8A8480]"> (you)</span>}</span>
            {isOwner && member.role !== "owner" ? <MemberControls boardId={board.id} member={member} onChanged={onChanged} /> : <span className="text-xs text-[#8A8480]">{ROLE_LABELS[member.role]}</span>}
          </li>
        ))}
      </ul>
      {isOwner && <Invites board={board} onChanged={onChanged} />}
    </div>
  );
}

function MemberControls({ boardId, member, onChanged }: { boardId: string; member: BoardMember; onChanged: () => void }) {
  const { busy, error, run } = useAction();
  const path = `/${boardId}/members/${member.userId}`;
  return (
    <>
      <select
        aria-label={`Role for ${member.displayName}`}
        value={member.role}
        disabled={busy}
        onChange={(event) => { const role = event.target.value; void run(async () => { await boardRequest(path, "PATCH", { role }); onChanged(); }); }}
        className="rounded-xl border border-[#E8E3DB] bg-white px-2 py-2 text-xs"
      >
        <option value="editor">Editor</option>
        <option value="viewer">Viewer</option>
      </select>
      <ConfirmButton label="Remove" question={`Remove ${member.displayName}? They lose access straight away. Outfits and comments they added stay until you delete them. Open invite links are switched off too, so they cannot rejoin with one.`} confirmLabel="Remove person" onConfirm={async () => { await boardRequest(path, "DELETE"); onChanged(); }} />
      {error && <div className="w-full"><ErrorNote>{error}</ErrorNote></div>}
    </>
  );
}

function Invites({ board, onChanged }: { board: BoardDetail; onChanged: () => void }) {
  const [role, setRole] = useState<InviteRole>("viewer");
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [maxUses, setMaxUses] = useState(1);
  const [link, setLink] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const { busy, error, run } = useAction();

  async function create() {
    const { token } = await boardRequest<{ token: string }>(`/${board.id}/invites`, "POST", { role, expiresInDays, maxUses });
    setLink(`${window.location.origin}/boards/join/${token}`);
    setCopyStatus("");
    onChanged();
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopyStatus("Copied.");
    } catch {
      setCopyStatus("Could not copy automatically. Select the link and copy it.");
    }
  }

  return (
    <section aria-label="Invites">
      <h4 className="text-sm font-semibold">Invite people</h4>
      <p className="mt-0.5 text-xs leading-5 text-[#8A8480]">Anyone with the link can join until it expires or runs out, so send it privately. {ROLE_LABELS[role]}s {ROLE_ABILITIES[role]}.</p>
      <form onSubmit={(event) => { event.preventDefault(); void run(create); }} className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className={labelClass}>Role
          <select value={role} onChange={(event) => setRole(event.target.value as InviteRole)} className={fieldClass}><option value="viewer">Viewer</option><option value="editor">Editor</option></select>
        </label>
        <label className={labelClass}>Expires after
          <select value={expiresInDays} onChange={(event) => setExpiresInDays(Number(event.target.value))} className={fieldClass}>{EXPIRY_DAYS.map((days) => <option key={days} value={days}>{days} {days === 1 ? "day" : "days"}</option>)}</select>
        </label>
        <label className={labelClass}>People who can use it
          <input type="number" required min={1} max={BOARD_LIMITS.members} step={1} value={maxUses || ""} onChange={(event) => setMaxUses(Number(event.target.value))} className={fieldClass} />
        </label>
        <button type="submit" disabled={busy} className={`${primaryButton} sm:col-span-3 sm:justify-self-start`}><Link2 aria-hidden="true" className="h-3.5 w-3.5" />{busy ? "Creating…" : "Create invite link"}</button>
      </form>
      <ErrorNote>{error}</ErrorNote>
      {link && (
        <div className="mt-3 rounded-xl border border-[#D9C6A8] bg-[#FBF8F1] p-3">
          <label className={labelClass}>Copy this link now. It is not shown again.
            <input readOnly value={link} onFocus={(event) => event.target.select()} className={fieldClass} />
          </label>
          <div className="mt-2 flex items-center gap-2">
            <button type="button" onClick={() => void copy()} className={secondaryButton}><Copy aria-hidden="true" className="h-3.5 w-3.5" />Copy link</button>
            <span role="status" className="text-xs text-[#5F4C34]">{copyStatus}</span>
          </div>
        </div>
      )}
      {board.invites.length > 0 && (
        <>
          <h5 className="mt-5 text-xs font-semibold text-[#5F4C34]">Open invite links</h5>
          <ul className="mt-2 divide-y divide-[#E8E3DB] rounded-xl border border-[#E8E3DB]">
            {board.invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                <span className="min-w-0 flex-1 text-xs leading-5">{ROLE_LABELS[invite.role]}, used {invite.uses} of {invite.maxUses}<span className="block text-[#8A8480]">Expires {new Date(invite.expiresAt).toLocaleDateString(undefined, { dateStyle: "medium" })}</span></span>
                <ConfirmButton label="Switch off" question="Switch off this link? People who already joined stay on the board." confirmLabel="Switch off" onConfirm={async () => { await boardRequest(`/${board.id}/invites/${invite.id}`, "DELETE"); onChanged(); }} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
