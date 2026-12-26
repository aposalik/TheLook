"use client";
/* eslint-disable @next/next/no-img-element -- membership-checked images must not go through the shared optimizer cache */

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { BOARD_LIMITS, canDeleteComment, canRemoveLook, type BoardComment, type BoardDetail, type BoardLook } from "@/lib/boards";
import { boardRequest, ConfirmButton, ErrorNote, fieldClass, labelClass, LoadState, primaryButton, useAction, useBoardData } from "./shared";

const formatTime = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function BoardOutfit({ board, look, nameOf, onRemoved }: { board: BoardDetail; look: BoardLook; nameOf: (userId: string) => string; onRemoved: () => void }) {
  const path = `/${board.id}/looks/${look.id}`;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div>
        <img src={`/api/boards${path}/image`} alt={look.snapshot.title} className="aspect-[4/5] w-full rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] object-contain" />
      </div>
      <div className="min-w-0">
        <h3 className="break-words text-lg font-semibold">{look.snapshot.title}</h3>
        <p className="mt-0.5 break-words text-xs text-[#8A8480]">Added by {nameOf(look.addedBy)}, {formatTime(look.createdAt)}</p>
        <ul className="mt-4 divide-y divide-[#E8E3DB] rounded-xl border border-[#E8E3DB]">
          {look.snapshot.items.map((item, index) => (
            <li key={index} className="flex items-center gap-3 px-3 py-2.5">
              <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border border-[#E8E3DB]" style={{ backgroundColor: item.color ?? "transparent" }} />
              <span className="min-w-0 flex-1 truncate text-sm">{item.title}</span>
              <span className="max-w-28 truncate text-xs text-[#8A8480]">{item.category}</span>
            </li>
          ))}
        </ul>
        {canRemoveLook(board.role, look.addedBy === board.userId) && (
          <div className="mt-3">
            <ConfirmButton label="Remove outfit" icon={<Trash2 aria-hidden="true" className="h-3.5 w-3.5" />} question="Remove this outfit and its comments from the board for everyone? The original in Looks is not affected." confirmLabel="Remove outfit" onConfirm={async () => { await boardRequest(path, "DELETE"); onRemoved(); }} />
          </div>
        )}
        <Comments board={board} path={`${path}/comments`} nameOf={nameOf} />
      </div>
    </div>
  );
}

function Comments({ board, path, nameOf }: { board: BoardDetail; path: string; nameOf: (userId: string) => string }) {
  const { data, error, reload } = useBoardData<{ comments: BoardComment[] }>(path);
  const [body, setBody] = useState("");
  const posting = useAction();

  return (
    <section className="mt-6" aria-label="Comments">
      <h4 className="text-sm font-semibold">Comments</h4>
      {!data ? <LoadState error={error} onRetry={reload} /> : data.comments.length === 0 ? <p className="mt-2 text-sm text-[#8A8480]">No comments yet.</p> : (
        <ul className="mt-3 space-y-3">
          {data.comments.map((comment) => (
            <li key={comment.id} className="rounded-xl bg-[#F7F5F0] p-3">
              <p className="break-words text-xs"><strong className="font-semibold">{nameOf(comment.authorId)}</strong> <span className="text-[#8A8480]">{formatTime(comment.createdAt)}</span></p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{comment.body}</p>
              {canDeleteComment(board.role, comment.authorId === board.userId) && (
                <div className="mt-2"><ConfirmButton label="Delete comment" question="Delete this comment for everyone?" confirmLabel="Delete" onConfirm={async () => { await boardRequest(`${path}/${comment.id}`, "DELETE"); reload(); }} /></div>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(event) => { event.preventDefault(); void posting.run(async () => { await boardRequest(path, "POST", { body }); setBody(""); reload(); }); }} className="mt-4">
        <label className={labelClass}>Add a comment
          <textarea required rows={3} maxLength={BOARD_LIMITS.comment} value={body} onChange={(event) => setBody(event.target.value)} className={fieldClass} />
        </label>
        <p className="mt-1 text-[11px] text-[#8A8480]">Everyone on this board can read it.</p>
        <button type="submit" disabled={posting.busy || !body.trim()} className={`${primaryButton} mt-2`}>{posting.busy ? "Posting…" : "Post comment"}</button>
        <ErrorNote>{posting.error}</ErrorNote>
      </form>
    </section>
  );
}
