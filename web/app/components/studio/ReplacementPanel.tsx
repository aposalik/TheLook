"use client";
/* eslint-disable @next/next/no-img-element -- signed private wardrobe URLs need native image loading */

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { RefreshCw } from "lucide-react";
import type { Item } from "@/lib/recommend";
import type { StudioWearingRole } from "@/lib/studio/document";
import { inferWearingRole, type StudioNode } from "@/lib/studio/editor";
import { rankReplacements, type ReplacementResponse } from "@/lib/studio/replacement";
import PanelFrame from "../PanelFrame";

const ROLE_LABELS: Record<StudioWearingRole, string> = {
  base: "top",
  mid: "middle layer",
  outer: "outer layer",
  bottom: "bottom",
  shoe: "pair of shoes",
  accessory: "accessory",
};

type Outcome = { data: ReplacementResponse } | { error: string };

const nodeRole = (node: StudioNode) => node.wearingRole ?? inferWearingRole(node.item);

async function requestReplacements(payload: string, signal: AbortSignal): Promise<ReplacementResponse> {
  const response = await fetch("/api/studio/replacements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: payload,
    signal,
  });
  const body = await response.json().catch(() => null) as (ReplacementResponse & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(body?.error ?? "Could not find replacements. Try again.");
  return body;
}

export default function ReplacementPanel({ nodes, target, localWardrobe, onPick, onClose }: {
  nodes: StudioNode[];
  target: StudioNode;
  /** Set for guests, whose garments exist only on this device and so cannot be ranked by the server. */
  localWardrobe: Item[] | null;
  onPick: (item: Item) => void;
  onClose: () => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; outcome: Outcome } | null>(null);
  const payload = JSON.stringify({
    targetId: target.id,
    nodes: nodes.map((node) => ({ id: node.id, item: { ...node.item, image: undefined }, role: nodeRole(node) })),
  });
  const requestKey = `${attempt}:${payload}`;
  const isLocal = localWardrobe !== null;

  useEffect(() => {
    if (isLocal) return;
    const controller = new AbortController();
    const finish = (outcome: Outcome) => {
      if (!controller.signal.aborted) setResult({ key: requestKey, outcome });
    };
    requestReplacements(payload, controller.signal)
      .then((data) => finish({ data }))
      .catch((error) => finish({
        error: error instanceof Error && !(error instanceof TypeError) ? error.message : "Could not reach TheLook. Check your connection and try again.",
      }));
    return () => controller.abort();
  }, [isLocal, payload, requestKey]);

  // The Studio and its modal shell listen on window: without this, Delete would remove the garment behind the dialog and
  // Escape would close the whole Studio. PanelFrame listens on document, so it still receives every key. A layout effect
  // registers ahead of PanelFrame's own listener, whose onClose can unmount this one before its turn.
  useLayoutEffect(() => {
    const contain = (event: KeyboardEvent) => event.stopPropagation();
    document.addEventListener("keydown", contain);
    return () => document.removeEventListener("keydown", contain);
  }, []);

  const localData = useMemo<ReplacementResponse | null>(() => localWardrobe && {
    ...rankReplacements(nodes.map((node) => ({ id: node.id, item: node.item, role: nodeRole(node) })), target.id, localWardrobe),
    wardrobeCount: localWardrobe.length,
    truncated: false,
  }, [localWardrobe, nodes, target.id]);
  // Results for an earlier canvas are never shown, so they can never be applied to this one.
  const outcome: Outcome | null = localData ? { data: localData } : result?.key === requestKey ? result.outcome : null;

  const label = target.item.category === "dress" ? "dress" : ROLE_LABELS[nodeRole(target)];

  return createPortal(
    <PanelFrame title="Find a replacement" description={`Swap ${target.item.title} for another ${label} from your wardrobe.`} onClose={onClose}>
      {!outcome ? (
        <div role="status" className="grid place-items-center gap-3 py-16 text-xs text-[#8A8480]">
          <span aria-hidden="true" className="h-6 w-6 animate-spin rounded-full border-2 border-[#C4A882] border-t-transparent" />
          Checking your whole wardrobe…
        </div>
      ) : "error" in outcome ? (
        <div role="alert" className="mx-auto max-w-sm py-12 text-center">
          <p className="text-sm font-semibold">Replacements did not load</p>
          <p className="mt-1 text-xs leading-5 text-[#8A8480]">{outcome.error}</p>
          <button type="button" onClick={() => setAttempt((current) => current + 1)} className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1A1A1A] px-4 text-xs font-semibold text-white">
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />Try again
          </button>
        </div>
      ) : (
        <Results data={outcome.data} label={label} onPick={onPick} />
      )}
    </PanelFrame>,
    document.body,
  );
}

function emptyReason({ wardrobeCount, roleMatches }: ReplacementResponse, label: string): string {
  if (!wardrobeCount) return "You have not added any garments of your own yet. Add some in the Fitting Room and they will be compared here.";
  if (!roleMatches) return `Nothing else in it can be worn as this ${label}, apart from anything already on the canvas.`;
  return roleMatches === 1
    ? `One other ${label} was checked, but it would clash with the rest of this outfit.`
    : `${roleMatches} alternatives were checked, but each would clash with the rest of this outfit.`;
}

function Results({ data, label, onPick }: { data: ReplacementResponse; label: string; onPick: (item: Item) => void }) {
  const { candidates, compatibleCount, commonConflict, truncated, wardrobeCount } = data;
  return (
    <>
      {candidates.length ? (
        <>
          <p role="status" className="text-xs text-[#8A8480]">
            {compatibleCount > candidates.length
              ? `Best ${candidates.length} of ${compatibleCount} garments that work here.`
              : `${candidates.length} ${candidates.length === 1 ? "garment works" : "garments work"} here, best match first.`}
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {candidates.map(({ item, reasons }) => (
              <li key={item.id} className="min-w-0">
                <button type="button" onClick={() => onPick(item)} className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-[#E8E3DB] bg-white text-left transition hover:border-[#C4A882] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C4A882]">
                  <span className="grid aspect-square w-full place-items-center bg-[#F7F5F0] p-3"><img src={item.image} alt="" className="h-full w-full object-contain" /></span>
                  <span className="block w-full p-3">
                    <span className="line-clamp-2 text-xs font-semibold">{item.title}</span>
                    {reasons.map((reason) => <span key={reason} className="mt-1 block text-[11px] leading-4 text-[#5F4C34]">{reason}</span>)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div role="status" className="mx-auto max-w-sm py-12 text-center">
          <p className="text-sm font-semibold">No other garment in your wardrobe works here</p>
          <p className="mt-1 text-xs leading-5 text-[#8A8480]">{emptyReason(data, label)}</p>
          {commonConflict && <p className="mt-3 rounded-xl bg-[#F7F5F0] px-3 py-2 text-xs leading-5 text-[#5F4C34]">Most common issue: {commonConflict}</p>}
        </div>
      )}
      {truncated && <p className="mt-4 text-[11px] text-[#8A8480]">Your wardrobe is very large, so only the newest {wardrobeCount.toLocaleString()} garments were checked.</p>}
    </>
  );
}
