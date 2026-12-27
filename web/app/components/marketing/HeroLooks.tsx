"use client";

import Image from "next/image";
import { useState } from "react";

const LOOKS = [
  {
    label: "Layered",
    photo: "/showcase/layered-vest.jpg",
    alt: "Man by a lake wearing a brown knit vest over a striped rugby shirt, with grey corduroy trousers",
    pieces: [
      { name: "Striped rugby shirt", image: "/cutouts/top_sweater-navy.webp" },
      { name: "Brown knit vest", image: "/cutouts/top_vest-brown.webp" },
      { name: "Grey corduroys", image: "/showcase/corduroy-gray.png" },
    ],
  },
  {
    label: "Smart",
    photo: "/showcase/striped-shirt.jpg",
    alt: "The same man wearing a cream striped polo with brown trousers",
    pieces: [
      { name: "Cream striped polo", image: "/showcase/polo-cream.png" },
      { name: "Brown trousers", image: "/cutouts/bottom_trousers-brown.webp" },
    ],
  },
  {
    label: "Relaxed",
    photo: "/showcase/rugby-polo.jpg",
    alt: "The same man wearing the striped rugby shirt with brown trousers",
    pieces: [
      { name: "Striped rugby shirt", image: "/cutouts/top_sweater-navy.webp" },
      { name: "Brown trousers", image: "/cutouts/bottom_trousers-brown.webp" },
    ],
  },
];

export default function HeroLooks() {
  const [active, setActive] = useState(0);

  return (
    <div className="rounded-3xl bg-[#EC835E] p-4 sm:p-7">
      <div className="flex h-[25rem] gap-3 sm:h-[32rem] sm:gap-6">
        {/* Every photo stays mounted, so switching fades between them without a gap. */}
        <div className="relative flex-[1.7] overflow-hidden rounded-b-2xl rounded-t-full bg-[#D9D4C8]">
          {LOOKS.map((look, index) => (
            <Image
              key={look.label}
              src={look.photo}
              alt={index === active ? look.alt : ""}
              fill
              sizes="(min-width: 1024px) 520px, 80vw"
              loading="eager"
              fetchPriority={index === 0 ? "high" : "low"}
              className={`origin-[52%_100%] scale-[1.3] object-cover object-[62%_100%] transition-opacity duration-500 motion-reduce:transition-none ${index === active ? "opacity-100" : "opacity-0"}`}
            />
          ))}
        </div>

        <ul aria-label="Clothes in this outfit" className="flex flex-1 flex-col gap-3 sm:gap-4">
          {LOOKS[active].pieces.map((piece) => (
            <li key={piece.name} className="flex min-h-0 flex-1 flex-col rounded-2xl bg-white p-3">
              <div className="relative min-h-0 flex-1">
                <Image src={piece.image} alt="" fill sizes="180px" className="object-contain" />
              </div>
              <p className="mt-2 text-center text-xs font-medium leading-4 sm:text-sm">{piece.name}</p>
            </li>
          ))}
        </ul>
      </div>

      <div role="group" aria-label="Choose an outfit" className="mt-4 grid grid-cols-3 gap-2 sm:mt-6">
        {LOOKS.map((look, index) => (
          <button
            key={look.label}
            type="button"
            aria-pressed={index === active}
            onClick={() => setActive(index)}
            className={`rounded-xl px-3 py-3 text-sm font-semibold transition ${index === active ? "bg-[#1A1A1A] text-white" : "bg-white/25 text-[#1A1A1A] hover:bg-white/45"}`}
          >
            {look.label}
          </button>
        ))}
      </div>
    </div>
  );
}
