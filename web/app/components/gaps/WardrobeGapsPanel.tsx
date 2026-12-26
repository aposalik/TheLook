"use client";
/* eslint-disable @next/next/no-img-element -- private signed previews use runtime URLs */

import { useEffect, useState } from "react";
import { AlertTriangle, Footprints, Layers, Loader2, Shirt, Sparkles, type LucideIcon } from "lucide-react";
import type { EssentialRole, GapsResponse } from "@/lib/wardrobe-gaps";
import PanelFrame from "../PanelFrame";

type Suggestion = Extract<GapsResponse, { status: "ranked" }>["suggestions"][number];
type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; gaps: GapsResponse };

const ESSENTIALS: Record<EssentialRole, { label: string; hint: string; Icon: LucideIcon }> = {
  top: { label: "A top", hint: "A tee, shirt or sweater", Icon: Shirt },
  bottom: { label: "Bottoms", hint: "Jeans, trousers, a skirt or shorts", Icon: Layers },
  shoes: { label: "Shoes", hint: "Any pair you wear often", Icon: Footprints },
};

export default function WardrobeGapsPanel({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/wardrobe/gaps", { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        if (!response.ok) {
          setState({ status: "error", message: response.status === 401 ? "Your session has expired. Sign in again to see your gaps." : "We could not analyse your wardrobe just now." });
          return;
        }
        const gaps = await response.json() as GapsResponse;
        setState({ status: "ready", gaps });
      } catch {
        if (!controller.signal.aborted) setState({ status: "error", message: "We could not reach the server. Check your connection." });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }

  return (
    <PanelFrame title="Wardrobe gaps" description="The types of garment that would open up the most new outfits with what you already own." onClose={onClose}>
      {state.status === "loading" && (
        <p role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-[#8A8480]">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Trying combinations with your wardrobe…
        </p>
      )}
      {state.status === "error" && (
        <div role="alert" className="flex flex-col items-center gap-3 py-16 text-center">
          <AlertTriangle aria-hidden="true" className="h-5 w-5 text-[#C4A882]" />
          <p className="text-sm">{state.message}</p>
          <button type="button" onClick={retry} className="rounded-xl border border-[#D9C6A8] px-4 py-2 text-xs font-semibold text-[#5F4C34] hover:border-[#B99B70]">Try again</button>
        </div>
      )}
      {state.status === "ready" && <Gaps gaps={state.gaps} />}
    </PanelFrame>
  );
}

function Gaps({ gaps }: { gaps: GapsResponse }) {
  if (gaps.status === "essentials") {
    return (
      <div className="mx-auto max-w-lg py-4">
        <h3 className="text-sm font-semibold">Start with the basics</h3>
        <p className="mt-1 text-sm text-[#5F4C34]">No single garment would complete an outfit yet. Add what you already own from this list, then come back for ranked suggestions.</p>
        <ul className="mt-4 space-y-2">
          {gaps.missing.map((role) => {
            const { label, hint, Icon } = ESSENTIALS[role];
            return (
              <li key={role} className="flex items-center gap-3 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] px-4 py-3">
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[#C4A882]" />
                <span className="text-sm font-semibold">{label}</span>
                <span className="ml-auto text-right text-xs text-[#8A8480]">{hint}</span>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  if (!gaps.suggestions.length) {
    return (
      <div className="mx-auto max-w-md py-14 text-center">
        <h3 className="text-sm font-semibold">No strong suggestion right now</h3>
        <p className="mt-1 text-sm text-[#5F4C34]">Of the common garment types we check, none would add a strong new outfit without closely repeating something you own.</p>
      </div>
    );
  }

  return (
    <>
      <ol className="space-y-4">
        {gaps.suggestions.map((suggestion, index) => <SuggestionCard key={suggestion.id} suggestion={suggestion} rank={index + 1} />)}
      </ol>
      <p className="mt-5 text-xs leading-relaxed text-[#8A8480]">
        How this works: we add one imaginary garment at a time to {gaps.truncated ? "your most recent 2,000 garments" : "your wardrobe"} and count the complete outfits, shoes included, that suit one season, break none of our style rules and score well as a match.
        The order also favours pieces unlike those you own, and brand-new outfits over extra layers. Each count is for adding that piece alone. These are garment types, not products.
      </p>
    </>
  );
}

function SuggestionCard({ suggestion, rank }: { suggestion: Suggestion; rank: number }) {
  const { label, colors, newOutfits, estimated, reasons, examples } = suggestion;
  return (
    <li className="rounded-2xl border border-[#E8E3DB] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold"><span className="mr-1.5 text-[#8A8480]">{rank}.</span>{label}</h3>
          <ul aria-label="Suggested colours" className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
            {colors.map((color) => (
              <li key={color.name} className="flex items-center gap-1.5 text-xs text-[#5F4C34]">
                <span aria-hidden="true" className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: color.hex }} />{color.name}
              </li>
            ))}
          </ul>
        </div>
        <p className="shrink-0 text-right">
          {estimated && <span className="block text-[10px] text-[#8A8480]">at least</span>}
          <span className="block text-xl font-semibold leading-none">{newOutfits.toLocaleString()}</span>
          <span className="mt-1 block text-[10px] text-[#8A8480]">new {newOutfits === 1 ? "outfit" : "outfits"}</span>
        </p>
      </div>
      <ul className="mt-3 space-y-1 text-xs text-[#5F4C34]">
        {reasons.map((reason) => <li key={reason}>{reason}</li>)}
      </ul>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {examples.map((example, index) => (
          <ul key={index} aria-label={`Example outfit ${index + 1}`} className="flex gap-2 rounded-xl bg-[#F7F5F0] p-2">
            {example.map(({ role, owned }) => (
              <li key={role} className="min-w-0 max-w-24 flex-1">
                {owned ? <OwnedTile title={owned.title} image={owned.image} /> : <SuggestedTile label={label} />}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </li>
  );
}

function OwnedTile({ title, image }: { title: string; image: string | null }) {
  return (
    <>
      <div className="grid aspect-[3/4] place-items-center overflow-hidden rounded-lg border border-[#E8E3DB] bg-white">
        {image ? <img src={image} alt="" className="h-full w-full object-contain p-1" /> : <Shirt aria-hidden="true" className="h-4 w-4 text-[#C4A882]" />}
      </div>
      <p title={title} className="mt-1 truncate text-[10px] text-[#8A8480]">{title}</p>
    </>
  );
}

function SuggestedTile({ label }: { label: string }) {
  return (
    <>
      <div className="grid aspect-[3/4] place-items-center rounded-lg border border-dashed border-[#C4A882] p-1 text-center">
        <span className="flex flex-col items-center gap-1 text-[10px] font-semibold leading-tight text-[#5F4C34]">
          <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-[#C4A882]" />Not owned
        </span>
      </div>
      <p title={label} className="mt-1 truncate text-[10px] font-semibold text-[#5F4C34]">{label}</p>
    </>
  );
}
