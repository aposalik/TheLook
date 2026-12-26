"use client";

import { useState } from "react";
import PanelFrame from "../PanelFrame";
import type { SavedLook } from "../Lookbook";
import ShareImagePanel from "./ShareImagePanel";
import ShareLinkPanel from "./ShareLinkPanel";

type Tab = "image" | "link";
const TABS: Array<{ value: Tab; label: string }> = [{ value: "image", label: "Image" }, { value: "link", label: "Link" }];

export default function ShareLookDialog({ look, onClose }: { look: SavedLook; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("image");
  const [linkOpened, setLinkOpened] = useState(false);
  // A public link would put a photo of the user on our servers for anyone who has it, so only Manual Outfits get one.
  const canLink = look.origin === "manual";

  function select(next: Tab) {
    setTab(next);
    if (next === "link") setLinkOpened(true);
  }

  return (
    <PanelFrame title="Share outfit" description={look.stylistTitle ?? (canLink ? "Manual Outfit" : "Fitting Room Look")} size="md" onClose={onClose}>
      {canLink && (
        <div role="tablist" aria-label="Ways to share" className="mb-5 grid grid-cols-2 rounded-xl border border-[#E8E3DB] bg-[#F7F5F0] p-1">
          {TABS.map(({ value, label }) => (
            <button key={value} type="button" role="tab" id={`share-tab-${value}`} aria-controls={`share-panel-${value}`} aria-selected={tab === value} onClick={() => select(value)} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${tab === value ? "bg-white text-[#1A1A1A] shadow-sm" : "text-[#81786d]"}`}>{label}</button>
          ))}
        </div>
      )}
      <div {...(canLink && { role: "tabpanel", id: "share-panel-image", "aria-labelledby": "share-tab-image" })} hidden={tab !== "image"}><ShareImagePanel look={look} /></div>
      {/* The panel stays mounted because a new link is shown only once. */}
      {canLink && <div role="tabpanel" id="share-panel-link" aria-labelledby="share-tab-link" hidden={tab !== "link"}>{linkOpened && <ShareLinkPanel look={look} />}</div>}
    </PanelFrame>
  );
}
