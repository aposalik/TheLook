"use client";

import Image from "next/image";
import { useState } from "react";

export type Placement = { x: number; y: number; width: number; height: number; rotation: number };

export type StudioPreviewLayout = {
  id: string;
  name: string;
  aspectRatio: string;
  background: string;
  /** Garment id to position. Garments without one are not part of this layout. */
  placements: Record<string, Placement>;
};

const percent = (value: number) => `${value * 100}%`;

export default function StudioPreview({ garments, layouts }: { garments: { id: string; image: string }[]; layouts: StudioPreviewLayout[] }) {
  const [active, setActive] = useState(0);
  const layout = layouts[active];

  return (
    <div>
      <div className="grid h-[24rem] place-items-center rounded-3xl bg-[#E4DED2] p-5 sm:h-[34rem] sm:p-8">
        <div
          role="img"
          aria-label={`${layout.name} template with ${Object.keys(layout.placements).length} pieces`}
          className="relative h-full max-w-full overflow-hidden rounded-xl shadow-lg shadow-black/10"
          style={{ aspectRatio: layout.aspectRatio, background: layout.background }}
        >
          {/* Garments keep their DOM order in every layout, so shared pieces glide and the rest fade. */}
          {garments.map((garment) => {
            const shown = layout.placements[garment.id];
            const place = shown ?? layouts.find((option) => option.placements[garment.id])?.placements[garment.id];
            if (!place) return null;
            return (
              <div
                key={garment.id}
                className={`absolute transition-all duration-500 ease-out motion-reduce:transition-none ${shown ? "opacity-100" : "scale-90 opacity-0"}`}
                style={{ left: percent(place.x), top: percent(place.y), width: percent(place.width), height: percent(place.height), rotate: `${place.rotation}deg` }}
              >
                <Image src={garment.image} alt="" fill sizes="240px" className="object-contain drop-shadow-[0_10px_12px_rgba(32,26,18,0.14)]" />
              </div>
            );
          })}
        </div>
      </div>

      <div role="group" aria-label="Studio template" className="mt-4 grid grid-cols-3 gap-2">
        {layouts.map((option, index) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={index === active}
            onClick={() => setActive(index)}
            className={`rounded-xl px-2 py-3 text-sm font-semibold transition ${index === active ? "bg-[#1A1A1A] text-white" : "bg-[#EDE7DC] text-[#1A1A1A] hover:bg-[#E4DED2]"}`}
          >
            {option.name}
          </button>
        ))}
      </div>
    </div>
  );
}
