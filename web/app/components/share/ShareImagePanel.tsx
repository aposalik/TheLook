"use client";
/* eslint-disable @next/next/no-img-element -- the preview is a blob made in this browser */

import { useEffect, useState } from "react";
import { Download, ImageIcon, Share2 } from "lucide-react";
import type { ShareCardDesign, ShareCardFormat } from "@/lib/share-card";
import { loadShareCardAssets, releaseShareCardAssets, renderShareCard, type ShareCardAssets } from "@/lib/share-card-render";
import type { SavedLook } from "../Lookbook";
import { PRIMARY, SECONDARY, Segmented } from "./controls";

const DESIGNS: Array<{ value: ShareCardDesign; label: string }> = [
  { value: "cover", label: "Cover" },
  { value: "minimal", label: "Minimal" },
  { value: "breakdown", label: "Breakdown" },
];
const FORMATS: Array<{ value: ShareCardFormat; label: string; hint: string }> = [
  { value: "story", label: "Story", hint: "Stories, TikTok" },
  { value: "post", label: "Post", hint: "Feed, 4:5" },
];
const TITLE_MAX = 60;

type Assets = { state: "loading" } | { state: "failed" } | { state: "ready"; value: ShareCardAssets };
type Card = { key: string; url: string; file: File };

export default function ShareImagePanel({ look }: { look: SavedLook }) {
  const [assets, setAssets] = useState<Assets>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [design, setDesign] = useState<ShareCardDesign>("cover");
  const [format, setFormat] = useState<ShareCardFormat>("story");
  const [title, setTitle] = useState((look.stylistTitle ?? "").slice(0, TITLE_MAX));
  const [card, setCard] = useState<Card | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { image, items, origin } = look;
  const key = JSON.stringify([design, format, title]);

  useEffect(() => {
    if (!image) return;
    let active = true;
    let loaded: ShareCardAssets | null = null;
    loadShareCardAssets({ image, photo: origin !== "manual", pieces: items }).then(
      (value) => {
        if (!active) { releaseShareCardAssets(value); return; }
        loaded = value;
        setAssets({ state: "ready", value });
      },
      () => { if (active) setAssets({ state: "failed" }); },
    );
    return () => {
      active = false;
      if (loaded) releaseShareCardAssets(loaded);
    };
  }, [image, items, origin, attempt]);

  // The file is made ahead of the tap: phones only open their share menu directly from one.
  useEffect(() => {
    if (assets.state !== "ready") return;
    let active = true;
    const timer = window.setTimeout(() => {
      renderShareCard(assets.value, { title, design, format }).then(
        (blob) => {
          if (!active) return;
          const file = new File([blob], `thelook-outfit-${format}.jpg`, { type: blob.type });
          setCard({ key, file, url: URL.createObjectURL(blob) });
        },
        () => { if (active) setAssets({ state: "failed" }); },
      );
    }, 120);
    return () => { active = false; window.clearTimeout(timer); };
  }, [assets, title, design, format, key]);

  useEffect(() => () => { if (card) URL.revokeObjectURL(card.url); }, [card]);

  // A card that no longer matches the choices stays visible, but can't be sent.
  const ready = card?.key === key ? card : null;
  const canShare = Boolean(card && typeof navigator.canShare === "function" && navigator.canShare({ files: [card.file] }));

  async function share() {
    if (!ready) return;
    setNotice(null);
    try {
      await navigator.share({ files: [ready.file] });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setNotice("Your browser couldn't open its share menu. Download the image and add it to your post instead.");
    }
  }

  if (!image) return <p className="text-sm leading-6 text-[#6F6861]">This outfit has no picture yet. Open it in Studio, save it again, then share it.</p>;
  if (assets.state === "failed") {
    return (
      <div className="space-y-4">
        <p role="alert" className="text-sm leading-6 text-rose-700">The image couldn&apos;t be made. Check your connection and try again. If it keeps failing, reload the page.</p>
        <button type="button" onClick={() => { setAssets({ state: "loading" }); setAttempt((count) => count + 1); }} className={SECONDARY}>Try again</button>
      </div>
    );
  }

  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:gap-7">
      <div className="grid h-[42vh] place-items-center rounded-2xl bg-[#EDE8DF] p-3 sm:h-[min(64vh,560px)] sm:p-4">
        {card
          ? <img src={card.url} alt={`Preview of your ${format === "story" ? "story" : "post"} image`} className="max-h-full min-h-0 max-w-full rounded-md object-contain shadow-lg" />
          : <p role="status" className="text-sm text-[#6F6861]">Making your image…</p>}
      </div>

      <div className="space-y-5">
        <Segmented legend="Design" options={items.length ? DESIGNS : DESIGNS.filter(({ value }) => value !== "breakdown")} value={design} onChange={setDesign} />
        <Segmented legend="Size" options={FORMATS} value={format} onChange={setFormat} />
        <label className="block text-xs font-semibold text-[#5F4C34]">
          Title on the image
          <input value={title} maxLength={TITLE_MAX} placeholder="No title" onChange={(event) => setTitle(event.target.value)} className="mt-2 w-full rounded-xl border border-[#E8E3DB] bg-white px-3 py-2.5 text-base font-normal text-[#1A1A1A] outline-none focus:border-[#C4A882] sm:text-sm" />
        </label>

        <p className="flex gap-2.5 rounded-2xl bg-[#F7F5F0] p-4 text-xs leading-5 text-[#6F6861]">
          <ImageIcon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#5F4C34]" />
          <span>{origin === "manual" ? "This image" : "This image shows your try-on photo. It"} is made on this device and goes only where you send it. TheLook can&apos;t remove it once you post it.</span>
        </p>

        {/* Pinned on phones, where the preview pushes the buttons below the fold. */}
        <div className="sticky -bottom-5 -mx-5 -mb-5 space-y-2 border-t border-[#E8E3DB] bg-white px-5 py-3 sm:static sm:m-0 sm:border-0 sm:p-0">
          {notice && <p role="status" className="rounded-xl border border-[#D9C6A8] bg-[#FBF8F1] px-3 py-2.5 text-sm leading-5 text-[#5F4C34]">{notice}</p>}
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            {canShare && <button type="button" onClick={() => void share()} disabled={!ready} className={PRIMARY}><Share2 aria-hidden="true" className="h-4 w-4" />Share</button>}
            {ready
              ? <a href={ready.url} download={ready.file.name} className={canShare ? SECONDARY : PRIMARY}><Download aria-hidden="true" className="h-4 w-4" />Download</a>
              : <button type="button" disabled className={canShare ? SECONDARY : PRIMARY}><Download aria-hidden="true" className="h-4 w-4" />Download</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
