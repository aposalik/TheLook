"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  CloudSun,
  Compass,
  DollarSign,
  LayoutGrid,
  Layers,
  Lock,
  Mail,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shirt,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";

type ShowcaseLook = {
  id: string;
  title: string;
  shortLabel: string;
  archetype: string;
  weather: string;
  formula: string;
  cohesion: number;
  renderSrc: string;
  verdict: string;
  grammarNote: string;
  accentCardTitle: string;
  accentCardSub: string;
  scores: {
    palette: number;
    layering: number;
    formality: number;
    silhouette: number;
  };
  pieces: Array<{
    id: string;
    role: "Base" | "Mid" | "Outer" | "Bottom" | "Accessory";
    title: string;
    image: string;
    detail: string;
  }>;
};

const SHOWCASE_LOOKS: ShowcaseLook[] = [
  {
    id: "layered-preppy",
    title: "Layered Autumn Preppy",
    shortLabel: "Autumn Preppy",
    archetype: "Smart Layered",
    weather: "14°C · Crisp & Dry",
    formula: "3-Layer · Base + Mid",
    cohesion: 97,
    renderSrc: "/showcase/layered-vest.jpg",
    verdict:
      "Espresso knit vest frames the striped rugby collar cleanly while charcoal trousers balance warm and cool neutrals.",
    grammarNote:
      "Physical grammar verified: V-neck mid-layer frames structured polo collar with zero sleeve-bulk clash.",
    accentCardTitle: "STYLE YOUR CLOSET",
    accentCardSub: "3 PIECES · 97% MATCH",
    scores: { palette: 96, layering: 99, formality: 94, silhouette: 96 },
    pieces: [
      {
        id: "top_sweater-navy",
        role: "Base",
        title: "Striped Rugby Polo",
        image: "/cutouts/top_sweater-navy.png",
        detail: "Collared · Regular fit",
      },
      {
        id: "top_vest-brown",
        role: "Mid",
        title: "Espresso V-Neck Vest",
        image: "/cutouts/top_vest-brown.png",
        detail: "Frames collar · Warm knit",
      },
      {
        id: "bottom_corduroy-gray",
        role: "Bottom",
        title: "Charcoal Pleated Trousers",
        image: "/cutouts/bottom_corduroy-gray.png",
        detail: "Neutral anchor · Formality 3",
      },
    ],
  },
  {
    id: "warm-smart-casual",
    title: "Warm Smart-Casual",
    shortLabel: "Smart Casual",
    archetype: "Elevated Minimal",
    weather: "22°C · Mild Sun",
    formula: "2-Piece · Breathable",
    cohesion: 94,
    renderSrc: "/showcase/striped-shirt.jpg",
    verdict:
      "Cream vertical stripes elongate the torso against rich espresso trousers for an effortless dinner-or-office look.",
    grammarNote:
      "Physical grammar verified: Single breathable upper layer matched to 22°C thermal comfort window.",
    accentCardTitle: "EFFORTLESS MINIMAL",
    accentCardSub: "3 PIECES · 94% MATCH",
    scores: { palette: 95, layering: 94, formality: 93, silhouette: 95 },
    pieces: [
      {
        id: "top_polo-cream",
        role: "Base",
        title: "Cream Striped Knit Polo",
        image: "/cutouts/top_polo-cream.png",
        detail: "Light knit · Warm neutral",
      },
      {
        id: "bottom_trousers-brown",
        role: "Bottom",
        title: "Espresso Wide Trousers",
        image: "/cutouts/bottom_trousers-brown.png",
        detail: "Tailored drape · Formality 3",
      },
      {
        id: "accessory_sunglasses-brown",
        role: "Accessory",
        title: "Tortoise Sunglasses",
        image: "/cutouts/accessory_sunglasses-brown.png",
        detail: "Warm accent · Daytime",
      },
    ],
  },
  {
    id: "weekend-rugger",
    title: "Relaxed Weekend Rugger",
    shortLabel: "Weekend Rugger",
    archetype: "Relaxed Editorial",
    weather: "17°C · Breezy",
    formula: "Heavy Base · Relaxed",
    cohesion: 92,
    renderSrc: "/showcase/rugby-polo.jpg",
    verdict:
      "Bold navy-and-cream rugby stripes bring graphic contrast while deep brown trousers keep the proportions grounded.",
    grammarNote:
      "Physical grammar verified: Heavyweight long-sleeve base stands alone cleanly without redundant outer bulk.",
    accentCardTitle: "WEEKEND READY",
    accentCardSub: "2 PIECES · 92% MATCH",
    scores: { palette: 92, layering: 93, formality: 89, silhouette: 94 },
    pieces: [
      {
        id: "top_sweater-navy-solo",
        role: "Base",
        title: "Navy-Cream Rugby Sweater",
        image: "/cutouts/top_sweater-navy.png",
        detail: "Heavyweight cotton · Relaxed",
      },
      {
        id: "bottom_trousers-brown-solo",
        role: "Bottom",
        title: "Espresso Wide Trousers",
        image: "/cutouts/bottom_trousers-brown.png",
        detail: "Relaxed straight · Warm tone",
      },
    ],
  },
];

type StudioTemplateId = "flat-lay" | "editorial" | "packing";

const STUDIO_LAYOUTS: Record<
  StudioTemplateId,
  {
    label: string;
    occasion: string;
    date: string;
    note: string;
    cards: Array<{
      title: string;
      role: string;
      image: string;
      className: string;
    }>;
  }
> = {
  "flat-lay": {
    label: "Flat Lay",
    occasion: "Client Coffee & Studio Review",
    date: "Thu · Oct 29",
    note: "Pack cardigan in tote for 13°C evening walk back.",
    cards: [
      {
        title: "Oxford Shirt Blue",
        role: "Base",
        image: "/cutouts/top_shirt-blue.png",
        className: "left-[14%] top-[8%] w-[38%] -rotate-3",
      },
      {
        title: "Cardigan Brown",
        role: "Outer",
        image: "/cutouts/outerwear_cardigan-brown.png",
        className: "right-[10%] top-[10%] w-[40%] rotate-3",
      },
      {
        title: "Trousers Brown",
        role: "Bottom",
        image: "/cutouts/bottom_trousers-brown.png",
        className: "left-[22%] bottom-[8%] w-[42%] -rotate-1",
      },
      {
        title: "Sneakers Red",
        role: "Shoe",
        image: "/cutouts/shoe_sneakers-red.png",
        className: "right-[9%] bottom-[11%] w-[26%] rotate-6",
      },
    ],
  },
  editorial: {
    label: "Editorial",
    occasion: "Gallery Opening",
    date: "Sat · Nov 02",
    note: "Canvas z-order stays independent from physical Base/Mid/Outer wearing roles.",
    cards: [
      {
        title: "Cream Knit Polo",
        role: "Base",
        image: "/cutouts/top_polo-cream.png",
        className: "left-[8%] top-[10%] w-[42%] -rotate-6",
      },
      {
        title: "V-Neck Knit Vest",
        role: "Mid",
        image: "/cutouts/top_vest-brown.png",
        className: "right-[10%] top-[16%] w-[36%] rotate-6",
      },
      {
        title: "Charcoal Corduroy",
        role: "Bottom",
        image: "/cutouts/bottom_corduroy-gray.png",
        className: "left-[18%] bottom-[8%] w-[40%] rotate-2",
      },
      {
        title: "Tortoise Shades",
        role: "Accessory",
        image: "/cutouts/accessory_sunglasses-brown.png",
        className: "right-[12%] bottom-[16%] w-[26%] -rotate-6",
      },
    ],
  },
  packing: {
    label: "Packing Grid",
    occasion: "2-Day Carry-On Capsule",
    date: "Fri – Sun",
    note: "5 core pieces → 4 weather-checked interchangeable outfits.",
    cards: [
      {
        title: "Oxford Shirt",
        role: "Base",
        image: "/cutouts/top_shirt-blue.png",
        className: "left-[10%] top-[9%] w-[34%] rotate-0",
      },
      {
        title: "Rugby Sweater",
        role: "Mid",
        image: "/cutouts/top_sweater-navy.png",
        className: "right-[10%] top-[9%] w-[34%] rotate-0",
      },
      {
        title: "Lightblue Denim",
        role: "Bottom",
        image: "/cutouts/bottom_jeans-lightblue.png",
        className: "left-[10%] bottom-[10%] w-[34%] rotate-0",
      },
      {
        title: "Structured Bag",
        role: "Accessory",
        image: "/cutouts/accessory_bag-blue.png",
        className: "right-[12%] bottom-[12%] w-[30%] rotate-0",
      },
    ],
  },
};

const FAQS = [
  {
    question: "How are my photos and wardrobe items stored? Are they private?",
    answer:
      "Every avatar photo, garment cutout, Studio document, and virtual try-on render lives in private Supabase Storage buckets protected by strict PostgreSQL Row-Level Security (RLS) tied to your user ID. Other users cannot view or list your files. The only exception is what you choose to share: a link or board shows a frozen copy of that outfit, never your wardrobe. Your full-body photo is sent server-side to the try-on renderer only when you explicitly click Show On Me, and raw IPs are never stored (only one-way HMAC-SHA256 hashes).",
  },
  {
    question: "What happens when I hit my daily virtual try-on limit?",
    answer:
      "Your wardrobe never locks up. Garment uploads, automatic background removal, outfit generation, Style Assistant chat, Outfit Studio canvas editing, 1600×2000 WebP exports, and re-viewing any previously rendered look stay 100% unlimited. Your 2 new render slots reset automatically at 00:00 UTC—and any failed render is refunded automatically.",
  },
  {
    question: "If I start as a Guest, will my uploads transfer when I create an account?",
    answer:
      "No—by privacy design, anonymous Guest sessions and permanent Verified accounts use strictly separate user IDs and do not merge data. Guest mode is ideal for an instant test drive with our curated capsule, while signing in free upfront ensures every garment you upload syncs permanently across devices.",
  },
  {
    question: "Does TheLook work on mobile phones and tablets?",
    answer:
      "Yes. Both the Fitting Room and Outfit Studio are fully responsive on mobile browsers. Snap garments directly from your camera, swipe through the touch-friendly wardrobe dock, arrange pieces on the 4:5 artboard, and preview full-body try-ons without installing a native app.",
  },
  {
    question: "Why does TheLook reject certain layered combinations automatically?",
    answer:
      "Generic AI tools often stack bulky hoodies under slim knitwear or pair gym shorts with tailored blazers. TheLook checks real physical layering grammar first—collar framing, sleeve bulk, fabric weight, formality, and live weather. Want to experiment creatively anyway? Outfit Studio lets you compose and save any combination freely.",
  },
  {
    question: "When will the Pro plan launch?",
    answer:
      "Pro Stylist ($12/mo planned, with 25 new virtual try-on renders per UTC day and a priority queue) is in final rollout prep. You don't need it to share or plan: share links, boards, the outfit calendar, and replacement and wardrobe gap suggestions are already in Free Verified at $0. Choose Join Waitlist to hear when Pro launches.",
  },
];

export default function LandingPage() {
  const [activeLookIndex, setActiveLookIndex] = useState(0);
  const [previewTab, setPreviewTab] = useState<"fitting" | "studio">("fitting");
  const [studioTemplate, setStudioTemplate] = useState<StudioTemplateId>("flat-lay");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [waitlistRequested, setWaitlistRequested] = useState(false);

  const activeLook = SHOWCASE_LOOKS[activeLookIndex];
  const activeStudio = STUDIO_LAYOUTS[studioTemplate];

  const cycleLook = () => setActiveLookIndex((idx) => (idx + 1) % SHOWCASE_LOOKS.length);

  // Circular ring math for the hero cohesion gauge
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - activeLook.cohesion / 100);

  return (
    <div className="min-h-screen bg-[#EC835E] p-2 sm:p-5 lg:p-7 text-[#161922] selection:bg-[#DCFCE7] selection:text-[#161922]">
      {/* Framed Crisp White Editorial Canvas (inspired by the reference composition) */}
      <div className="mx-auto max-w-[1380px] overflow-hidden rounded-[28px] bg-white shadow-[0_30px_90px_rgba(30,18,12,0.18)] sm:rounded-[36px]">
        {/* Top Minimal Header */}
        <header className="sticky top-0 z-50 border-b border-[#F1F2F4] bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-10">
            <div className="flex items-center gap-3.5">
              <Link
                href="/app"
                aria-label="Open Workspace"
                className="grid h-9 w-9 place-items-center rounded-xl text-[#161922] transition hover:bg-[#F5F6F8]"
              >
                <LayoutGrid aria-hidden="true" className="h-5 w-5" />
              </Link>
              <Link href="/" className="flex items-center gap-2.5" aria-label="TheLook Home">
                <span className="relative flex items-center" aria-hidden="true">
                  <span className="h-6 w-6 rounded-full bg-[#EC835E]/35" />
                  <span className="-ml-3 h-6 w-6 rounded-full border-2 border-[#EC835E] bg-white" />
                </span>
                <span className="text-lg font-extrabold tracking-tight text-[#161922]">TheLook</span>
              </Link>
            </div>

            <nav aria-label="Primary" className="hidden items-center gap-7 text-sm font-medium text-[#6B7280] lg:flex">
              <a
                href="#hero"
                className="relative py-1 font-semibold text-[#161922] after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-5 after:rounded-full after:bg-[#EC835E]"
              >
                Home
              </a>
              <a href="#why" className="transition hover:text-[#161922]">Why TheLook</a>
              <a href="#preview" className="transition hover:text-[#161922]">Features</a>
              <a href="#how-it-works" className="transition hover:text-[#161922]">How It Works</a>
              <a href="#daily-limits" className="transition hover:text-[#161922]">Daily Limits</a>
              <a href="#pricing" className="transition hover:text-[#161922]">Plans</a>
              <a href="#faq" className="transition hover:text-[#161922]">FAQ</a>
            </nav>

            <div className="flex items-center gap-2.5">
              <div className="hidden items-center gap-1 rounded-full bg-[#F5F6FA] p-1 sm:flex">
                <Link
                  href="/app"
                  className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#6B7280] transition hover:text-[#161922]"
                >
                  Fit
                </Link>
                <Link
                  href="/studio"
                  className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#6D28D9] shadow-xs transition hover:bg-[#FAF5FF]"
                >
                  Studio
                </Link>
              </div>

              <Link
                href="/app?auth=signin"
                className="rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-bold text-[#161922] transition hover:border-[#161922]"
              >
                Log In
              </Link>
            </div>
          </div>
        </header>

        <main>
          {/* ============================================================== */}
          {/* 1. SCULPTURAL 3-COLUMN HERO (Exact rhythm of user's reference) */}
          {/* ============================================================== */}
          <section id="hero" className="relative overflow-hidden px-5 pb-12 pt-8 sm:px-10 sm:pb-16 sm:pt-12">
            <div className="mx-auto max-w-6xl">
              <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-6">
                {/* LEFT COLUMN: Bold Headline + Green Accent Word + Dual CTA */}
                <div className="relative z-10 lg:col-span-4">
                  {/* Decorative 4-point sparkle */}
                  <SparkleStar className="mb-3 ml-auto hidden h-7 w-7 text-[#161922] lg:block" />

                  <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-[#161922] sm:text-5xl">
                    Let&apos;s style your{" "}
                    <span className="text-[#52B788]">dream</span> wardrobe.
                  </h1>

                  <p className="mt-5 max-w-sm text-sm leading-7 text-[#6B7280] sm:text-[15px]">
                    Turn the clothes you already own into weather-smart, physically wearable outfits—and preview the
                    full layered look on your own photo in seconds.
                  </p>

                  {/* Dual CTA matching the reference: Solid Black + Partial-Arc Secondary Action */}
                  <div className="mt-8 flex flex-wrap items-center gap-5">
                    <Link
                      href="/app"
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#111318] px-7 py-4 text-sm font-bold text-white shadow-lg shadow-black/15 transition hover:bg-black active:scale-[0.98]"
                    >
                      <span>Try App Free</span>
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Link>

                    <Link
                      href="/studio"
                      className="group inline-flex items-center gap-3 text-left transition"
                    >
                      <span className="relative grid h-12 w-12 place-items-center rounded-full bg-white shadow-sm">
                        <svg
                          viewBox="0 0 48 48"
                          aria-hidden="true"
                          className="absolute inset-0 h-12 w-12 -rotate-45"
                        >
                          <circle
                            cx="24"
                            cy="24"
                            r="21"
                            fill="none"
                            stroke="#F3F4F6"
                            strokeWidth="3"
                          />
                          <circle
                            cx="24"
                            cy="24"
                            r="21"
                            fill="none"
                            stroke="#F59E0B"
                            strokeWidth="3"
                            strokeDasharray="68 132"
                            strokeLinecap="round"
                            className="transition-all duration-300 group-hover:stroke-[#EC835E]"
                          />
                        </svg>
                        <Layers aria-hidden="true" className="relative h-4 w-4 text-[#161922]" />
                      </span>
                      <span className="text-xs font-bold leading-snug text-[#161922] group-hover:text-[#EC835E]">
                        Open Outfit
                        <br />
                        Studio
                      </span>
                    </Link>
                  </div>
                </div>

                {/* CENTER COLUMN: Sculptural Coral Circle + Real Try-On Portrait + Floating Tilted Cards */}
                <div className="relative mx-auto flex w-full max-w-[440px] flex-col items-center lg:col-span-5">
                  <div className="relative flex w-full items-end justify-center pt-4">
                    {/* Warm Terracotta Organic Circle Backdrop */}
                    <div
                      aria-hidden="true"
                      className="absolute right-4 top-6 h-[290px] w-[290px] rounded-full bg-[#EC835E] sm:h-[330px] sm:w-[330px]"
                    />

                    {/* Floating Sparkles */}
                    <SparkleStar className="absolute right-8 top-0 h-5 w-5 text-[#161922]" />
                    <SparkleStar className="absolute right-14 top-20 z-20 h-6 w-6 text-[#161922]" />
                    <SparkleStar className="absolute right-5 top-40 z-20 h-3.5 w-3.5 text-[#161922]" />

                    {/* Main Try-On Portrait Card */}
                    <div className="relative z-10 h-[360px] w-[255px] overflow-hidden rounded-t-[120px] rounded-b-2xl border-[5px] border-white bg-[#F4EFE6] shadow-2xl sm:h-[395px] sm:w-[275px]">
                      <Image
                        src={activeLook.renderSrc}
                        alt={`${activeLook.title} virtual try-on preview`}
                        fill
                        priority
                        sizes="(max-width: 640px) 255px, 275px"
                        className="object-cover object-top transition duration-300"
                      />
                      <div className="absolute inset-x-3 top-3 flex justify-center">
                        <span className="rounded-full bg-black/70 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-md">
                          YouCam Cloth-v4 Live
                        </span>
                      </div>
                    </div>

                    {/* Back Tilted Electric Violet Card */}
                    <div
                      aria-hidden="true"
                      className="absolute bottom-4 right-1 z-10 h-40 w-32 rotate-[12deg] rounded-2xl bg-[#7C3AED] shadow-xl sm:right-2 sm:h-44 sm:w-36"
                    />

                    {/* Front Tilted Bright Editorial Yellow Card with Real Cutout */}
                    <button
                      type="button"
                      onClick={cycleLook}
                      title="Click to shuffle featured outfit"
                      className="group absolute bottom-2 right-4 z-20 flex h-44 w-36 -rotate-[6deg] flex-col justify-between rounded-2xl bg-[#F4F01B] p-3.5 text-left text-[#161922] shadow-2xl transition hover:-translate-y-1 hover:-rotate-[3deg] sm:right-6 sm:h-48 sm:w-40"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black uppercase tracking-[0.12em]">
                          {activeLook.accentCardTitle}
                        </span>
                        <span className="h-2.5 w-2.5 rounded-full bg-[#161922]" />
                      </div>
                      <div className="relative mx-auto h-20 w-20">
                        <Image
                          src={activeLook.pieces[0].image}
                          alt={activeLook.pieces[0].title}
                          fill
                          sizes="80px"
                          className="object-contain drop-shadow-sm transition duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div>
                        <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#161922]">
                          {activeLook.accentCardSub}
                        </p>
                        <p className="mt-0.5 text-[9px] font-semibold text-[#161922]/70">Tap to shuffle ↻</p>
                      </div>
                    </button>
                  </div>

                  {/* Crisp Ground Baseline Bar (Signature detail from reference) */}
                  <div className="relative z-20 mt-0 h-[4px] w-[92%] rounded-full bg-[#161922]" />
                </div>

                {/* RIGHT COLUMN: "Look Info ⌄" Live Spec Sidebar (Exact match to reference!) */}
                <div className="lg:col-span-3 lg:pl-4">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={cycleLook}
                      className="inline-flex items-center gap-1.5 text-2xl font-extrabold tracking-tight text-[#161922] transition hover:text-[#EC835E]"
                    >
                      <span>Look Info</span>
                      <ChevronDown aria-hidden="true" className="h-5 w-5 text-[#EC835E]" />
                    </button>
                    <span className="rounded-full bg-[#F5F6FA] px-2.5 py-1 text-[10px] font-bold text-[#6B7280]">
                      {activeLookIndex + 1} / {SHOWCASE_LOOKS.length}
                    </span>
                  </div>

                  <div className="mt-6 space-y-5">
                    <InfoSpecRow
                      icon={<Calendar aria-hidden="true" className="h-4 w-4 text-[#10B981]" />}
                      bg="bg-[#ECFDF5]"
                      label="Weather"
                      value={activeLook.weather}
                    />
                    <InfoSpecRow
                      icon={<Clock aria-hidden="true" className="h-4 w-4 text-[#3B82F6]" />}
                      bg="bg-[#EFF6FF]"
                      label="Layering"
                      value={activeLook.formula}
                    />
                    <InfoSpecRow
                      icon={<Users aria-hidden="true" className="h-4 w-4 text-[#8B5CF6]" />}
                      bg="bg-[#F5F3FF]"
                      label="Daily AI Quota"
                      value="2 Free / UTC Day"
                    />
                    <InfoSpecRow
                      icon={<DollarSign aria-hidden="true" className="h-4 w-4 text-[#F59E0B]" />}
                      bg="bg-[#FFFBEB]"
                      label="Verified Plan"
                      value="$0 Free Forever"
                    />
                  </div>
                </div>
              </div>

              {/* HERO BOTTOM STRIP: Cutout Stack + Key Stat + Hand-Drawn Arrow + Circular Cohesion Ring */}
              <div className="mt-12 grid items-center gap-8 border-t border-[#F3F4F6] pt-8 sm:grid-cols-3">
                {/* Left: Active Pieces Stack (mirrors "Participants" avatar row) */}
                <div>
                  <p className="text-xs font-bold text-[#161922]">Active Pieces ({activeLook.shortLabel})</p>
                  <div className="mt-3 flex items-center">
                    <div className="flex -space-x-2.5">
                      {activeLook.pieces.map((piece) => (
                        <div
                          key={piece.id}
                          title={`${piece.role}: ${piece.title}`}
                          className="relative h-11 w-11 overflow-hidden rounded-full border-2 border-white bg-[#F7F5F0] shadow-sm"
                        >
                          <Image
                            src={piece.image}
                            alt={piece.title}
                            fill
                            sizes="44px"
                            className="object-contain p-1"
                          />
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={cycleLook}
                      aria-label="Shuffle next sample outfit"
                      title="Shuffle next sample outfit"
                      className="ml-1.5 grid h-11 w-11 place-items-center rounded-full bg-[#111344] text-white shadow-md transition hover:scale-105 hover:bg-[#EC835E]"
                    >
                      <Plus aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Center: Stat + Playful Curved Arrow */}
                <div className="flex items-center justify-start gap-6 sm:justify-center">
                  <div className="text-left sm:text-center">
                    <p className="text-2xl font-extrabold tracking-tight text-[#161922]">2 / day</p>
                    <p className="mt-0.5 text-xs font-medium text-[#9CA3AF]">Free AI try-ons · Unlimited styling</p>
                  </div>
                  <svg
                    viewBox="0 0 64 40"
                    fill="none"
                    aria-hidden="true"
                    className="hidden h-9 w-14 text-[#161922] sm:block"
                  >
                    <path
                      d="M4 34 C16 26, 20 12, 34 12 C44 12, 46 22, 38 24 C30 26, 32 10, 56 8"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M50 3 L57 8 L51 14"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                {/* Right: Circular Progress Gauge (mirrors "28 Times traveled" ring) */}
                <div className="flex items-center sm:justify-end">
                  <div className="relative grid h-24 w-24 place-items-center">
                    <svg viewBox="0 0 92 92" aria-hidden="true" className="h-24 w-24 -rotate-90">
                      <circle cx="46" cy="46" r={ringRadius} fill="none" stroke="#EEF0F4" strokeWidth="7" />
                      <circle
                        cx="46"
                        cy="46"
                        r={ringRadius}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="7"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        className="transition-all duration-500"
                      />
                    </svg>
                    <div className="absolute text-center">
                      <p className="text-lg font-extrabold leading-none text-[#161922]">{activeLook.cohesion}%</p>
                      <p className="mt-1 text-[9px] font-semibold text-[#6B7280]">Outfit match</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* 2. WHY YOU NEED IT (Trafft Problem -> Benefit Contrast)        */}
          {/* ============================================================== */}
          <section id="why" className="border-t border-[#F1F2F4] bg-[#FAFAFC] px-5 py-16 sm:px-10 sm:py-20">
            <div className="mx-auto max-w-6xl">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#059669]">
                    Why TheLook
                  </span>
                  <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#161922] sm:text-4xl">
                    A full closet shouldn&apos;t feel like having{" "}
                    <span className="text-[#EC835E]">nothing to wear</span>.
                  </h2>
                </div>
                <p className="max-w-md text-sm leading-6 text-[#6B7280]">
                  Most people re-wear 20% of their clothes because picturing layered proportions, weather shifts, and
                  real fit in your head is hard.
                </p>
              </div>

              <div className="mt-10 grid gap-6 md:grid-cols-3">
                {[
                  {
                    icon: Shirt,
                    badgeBg: "bg-[#ECFDF5] text-[#059669]",
                    title: "Your real clothes, not shopping ads",
                    body: "Snap garments once—client-side background removal creates crisp cutouts so you unlock dozens of new looks from what you already own.",
                  },
                  {
                    icon: SlidersHorizontal,
                    badgeBg: "bg-[#EFF6FF] text-[#2563EB]",
                    title: "Physical layering grammar first",
                    body: "Unlike generic AI apps that stack bulky hoodies under slim knitwear, our deterministic grammar verifies collar framing, bulk, formality, and live weather.",
                  },
                  {
                    icon: Wand2,
                    badgeBg: "bg-[#FFF7ED] text-[#EA580C]",
                    title: "Proof on your own silhouette",
                    body: "Upload one reusable full-body photo and preview multi-garment outfits rendered directly on you via YouCam Cloth-v4 before getting dressed.",
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.title}
                      className="rounded-3xl border border-[#ECEEF2] bg-white p-7 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${card.badgeBg}`}>
                        <Icon aria-hidden="true" className="h-5 w-5" />
                      </div>
                      <h3 className="mt-5 text-lg font-bold text-[#161922]">{card.title}</h3>
                      <p className="mt-2.5 text-sm leading-6 text-[#6B7280]">{card.body}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* 3. WHAT IT DOES — INTERACTIVE PRODUCT SHOWCASE                 */}
          {/* ============================================================== */}
          <section id="preview" className="border-t border-[#F1F2F4] bg-white px-5 py-16 sm:px-10 sm:py-20">
            <div className="mx-auto max-w-6xl">
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
                <div className="max-w-xl">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-bold text-[#6D28D9]">
                    What It Does
                  </span>
                  <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#161922] sm:text-4xl">
                    Two connected workspaces. One smart wardrobe.
                  </h2>
                </div>

                {/* Mode Switcher */}
                <div
                  role="tablist"
                  aria-label="Workspace preview switcher"
                  className="inline-flex rounded-2xl bg-[#F5F6FA] p-1.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === "fitting"}
                    onClick={() => setPreviewTab("fitting")}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                      previewTab === "fitting"
                        ? "bg-[#111318] text-white shadow-sm"
                        : "text-[#6B7280] hover:text-[#161922]"
                    }`}
                  >
                    Fitting Room + Try-On
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === "studio"}
                    onClick={() => setPreviewTab("studio")}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                      previewTab === "studio"
                        ? "bg-[#111318] text-white shadow-sm"
                        : "text-[#6B7280] hover:text-[#161922]"
                    }`}
                  >
                    Outfit Studio 4:5 Canvas
                  </button>
                </div>
              </div>

              {/* Interactive Stage */}
              <div className="mt-10 overflow-hidden rounded-[28px] border border-[#ECEEF2] bg-[#FAFAFC] p-5 sm:p-8">
                {previewTab === "fitting" ? (
                  <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
                    {/* Look Picker */}
                    <div className="space-y-3 lg:col-span-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                        Select a generated outfit
                      </p>
                      {SHOWCASE_LOOKS.map((look, idx) => {
                        const selected = idx === activeLookIndex;
                        return (
                          <button
                            key={look.id}
                            type="button"
                            onClick={() => setActiveLookIndex(idx)}
                            className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition ${
                              selected
                                ? "border-[#111318] bg-[#111318] text-white shadow-md"
                                : "border-[#ECEEF2] bg-white text-[#161922] hover:border-[#EC835E]"
                            }`}
                          >
                            <div>
                              <p className="text-sm font-bold">{look.title}</p>
                              <p className={`mt-0.5 text-xs ${selected ? "text-white/70" : "text-[#6B7280]"}`}>
                                {look.weather} · {look.formula}
                              </p>
                            </div>
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                                selected ? "bg-[#52B788] text-[#111318]" : "bg-[#F5F6FA] text-[#161922]"
                              }`}
                            >
                              {look.cohesion}%
                            </span>
                          </button>
                        );
                      })}

                      <div className="rounded-2xl border border-[#ECEEF2] bg-white p-4">
                        <p className="text-xs font-bold text-[#161922]">Physical Grammar Verdict</p>
                        <p className="mt-1.5 text-xs leading-5 text-[#6B7280]">{activeLook.grammarNote}</p>
                      </div>
                    </div>

                    {/* Real Render */}
                    <div className="lg:col-span-4">
                      <div className="relative mx-auto aspect-[3/4] max-w-xs overflow-hidden rounded-3xl border-4 border-white bg-[#111318] shadow-xl">
                        <Image
                          src={activeLook.renderSrc}
                          alt={activeLook.title}
                          fill
                          sizes="320px"
                          className="object-cover"
                        />
                        <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-black/75 p-3.5 text-white backdrop-blur-md">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#F4F01B]">
                            {activeLook.archetype}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-white/90">{activeLook.verdict}</p>
                        </div>
                      </div>
                    </div>

                    {/* Explainable Metrics + Pieces */}
                    <div className="space-y-4 lg:col-span-4">
                      <div className="rounded-2xl border border-[#ECEEF2] bg-white p-5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">Explainable Scores</p>
                        <div className="mt-4 space-y-3">
                          {(
                            [
                              ["Palette Harmony", activeLook.scores.palette, "bg-[#52B788]"],
                              ["Physical Layering", activeLook.scores.layering, "bg-[#EC835E]"],
                              ["Silhouette Balance", activeLook.scores.silhouette, "bg-[#8B5CF6]"],
                              ["Occasion Formality", activeLook.scores.formality, "bg-[#3B82F6]"],
                            ] as const
                          ).map(([label, score, barColor]) => (
                            <div key={label}>
                              <div className="flex justify-between text-xs font-semibold">
                                <span className="text-[#4B5563]">{label}</span>
                                <span className="font-mono text-[#161922]">{score}%</span>
                              </div>
                              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F3F4F6]">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                                  style={{ width: `${score}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <Link
                        href="/app"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#111318] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-black"
                      >
                        <span>Open Fitting Room</span>
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
                    {/* Studio Controls */}
                    <div className="space-y-4 lg:col-span-5">
                      <span className="inline-flex rounded-full bg-[#FFF7ED] px-3 py-1 text-xs font-bold text-[#EA580C]">
                        Outfit Studio Editor
                      </span>
                      <h3 className="text-2xl font-extrabold tracking-tight text-[#161922]">
                        Drag, snap, and plan looks on a 4:5 artboard
                      </h3>
                      <p className="text-sm leading-6 text-[#6B7280]">
                        Arrange pieces freely with 100-step undo/redo and clean 1600×2000 WebP exports. Visual stacking
                        order stays separate from physical wearing roles (Base, Mid, Outer, Bottom), so Gemini and
                        grammar checks always stay accurate.
                      </p>

                      <div className="flex flex-wrap gap-2">
                        {(Object.keys(STUDIO_LAYOUTS) as StudioTemplateId[]).map((id) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setStudioTemplate(id)}
                            className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                              studioTemplate === id
                                ? "border-[#111318] bg-[#111318] text-white"
                                : "border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#EC835E]"
                            }`}
                          >
                            {STUDIO_LAYOUTS[id].label}
                          </button>
                        ))}
                      </div>

                      <div className="rounded-2xl border border-[#ECEEF2] bg-white p-4 text-xs">
                        <div className="flex items-center justify-between font-bold text-[#161922]">
                          <span>{activeStudio.occasion}</span>
                          <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[#059669]">
                            {activeStudio.date}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[#6B7280]">{activeStudio.note}</p>
                      </div>

                      <Link
                        href="/studio"
                        className="inline-flex items-center gap-2 rounded-2xl bg-[#111318] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-black"
                      >
                        <span>Launch Outfit Studio</span>
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                    </div>

                    {/* Studio 4:5 Artboard Visual */}
                    <div className="lg:col-span-7">
                      <div className="relative mx-auto aspect-[4/3] max-w-lg overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white p-4 shadow-lg">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-4 rounded-2xl border border-dashed border-[#D1D5DB]"
                        />
                        {activeStudio.cards.map((card) => (
                          <div
                            key={card.title}
                            className={`absolute rounded-2xl border border-[#ECEEF2] bg-white p-2.5 shadow-md transition-all duration-300 ${card.className}`}
                          >
                            <div className="relative aspect-square w-full">
                              <Image
                                src={card.image}
                                alt={card.title}
                                fill
                                sizes="140px"
                                className="object-contain p-1"
                              />
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-1">
                              <span className="truncate text-[10px] font-bold text-[#161922]">{card.title}</span>
                              <span className="rounded bg-[#F5F3FF] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#6D28D9]">
                                {card.role}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Compact 6-Feature Pills Grid */}
              <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    icon: Sparkles,
                    color: "bg-[#ECFDF5] text-[#059669]",
                    title: "Browser Background Removal",
                    desc: "Instant cutouts + AI category, color, fit, and formality tagging.",
                  },
                  {
                    icon: CloudSun,
                    color: "bg-[#EFF6FF] text-[#2563EB]",
                    title: "Live Open-Meteo Weather",
                    desc: "Adjusts layering formulas automatically for your local forecast.",
                  },
                  {
                    icon: Layers,
                    color: "bg-[#F5F3FF] text-[#6D28D9]",
                    title: "4:5 Studio & Templates",
                    desc: "Flat-lay, editorial, and packing boards with 1600×2000 WebP export.",
                  },
                  {
                    icon: Wand2,
                    color: "bg-[#FFF7ED] text-[#EA580C]",
                    title: "3-Layer Virtual Try-On",
                    desc: "Upper collage + lower chaining on your photo via YouCam Cloth-v4.",
                  },
                  {
                    icon: Compass,
                    color: "bg-[#FEF2F2] text-[#DC2626]",
                    title: "Gemini Vision Stylist Critic",
                    desc: "Structured critique & swap suggestions with deterministic fallback.",
                  },
                  {
                    icon: RefreshCw,
                    color: "bg-[#FFFBEB] text-[#D97706]",
                    title: "Durable Taste Learning",
                    desc: "“Wear this”, “Not my style”, and item locks personalize future picks.",
                  },
                ].map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div key={feat.title} className="flex items-start gap-3.5 rounded-2xl border border-[#F1F2F4] p-4">
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${feat.color}`}>
                        <Icon aria-hidden="true" className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#161922]">{feat.title}</h3>
                        <p className="mt-1 text-xs leading-5 text-[#6B7280]">{feat.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* 4. HOW IT WORKS (4-Step Visual Flow)                           */}
          {/* ============================================================== */}
          <section id="how-it-works" className="border-t border-[#F1F2F4] bg-[#FAFAFC] px-5 py-16 sm:px-10 sm:py-20">
            <div className="mx-auto max-w-6xl">
              <div className="mx-auto max-w-2xl text-center">
                <span className="inline-flex rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#2563EB]">
                  How It Works
                </span>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#161922] sm:text-4xl">
                  From closet photo to proven outfit in 4 simple steps.
                </h2>
              </div>

              <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    num: "01",
                    pill: "bg-[#ECFDF5] text-[#059669]",
                    title: "Add Clothes or Try Capsule",
                    body: "Explore instantly with 13 curated capsule pieces, or snap your own clothes with automatic cutout removal.",
                  },
                  {
                    num: "02",
                    pill: "bg-[#EFF6FF] text-[#2563EB]",
                    title: "Generate or Compose",
                    body: "Tap Generate Outfit for 3 weather-checked looks, or drag pieces freely on the Outfit Studio artboard.",
                  },
                  {
                    num: "03",
                    pill: "bg-[#FFF7ED] text-[#EA580C]",
                    title: "Tap “Show On Me”",
                    body: "Upload one reusable full-body photo. Only new, uncached renders use a daily try-on slot.",
                  },
                  {
                    num: "04",
                    pill: "bg-[#F5F3FF] text-[#6D28D9]",
                    title: "Save, Plan & Personalize",
                    body: "Save looks with occasion dates, export WebP boards, and train your taste graph with one-tap feedback.",
                  },
                ].map((step) => (
                  <div
                    key={step.num}
                    className="rounded-3xl border border-[#ECEEF2] bg-white p-6 shadow-xs"
                  >
                    <span className={`inline-flex rounded-xl px-3 py-1 font-mono text-xs font-extrabold ${step.pill}`}>
                      STEP {step.num}
                    </span>
                    <h3 className="mt-4 text-base font-bold text-[#161922]">{step.title}</h3>
                    <p className="mt-2 text-xs leading-6 text-[#6B7280]">{step.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* 5. DAILY USAGE LIMITS (Transparent Quota Breakdown)            */}
          {/* ============================================================== */}
          <section id="daily-limits" className="border-t border-[#F1F2F4] bg-white px-5 py-16 sm:px-10 sm:py-20">
            <div className="mx-auto max-w-6xl">
              <div className="max-w-2xl">
                <span className="inline-flex rounded-full bg-[#FFFBEB] px-3 py-1 text-xs font-bold text-[#D97706]">
                  Transparent Daily Limits
                </span>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#161922] sm:text-4xl">
                  Unlimited daily styling. Quotas apply only to new AI photo renders.
                </h2>
                <p className="mt-3 text-sm leading-6 text-[#6B7280]">
                  Real generative apparel try-on runs dedicated GPU passes per new outfit. Everything else in your
                  wardrobe and Outfit Studio stays unlimited and free.
                </p>
              </div>

              <div className="mt-10 grid gap-6 lg:grid-cols-12">
                {/* Always Unlimited */}
                <div className="rounded-3xl border border-[#D1FAE5] bg-[#F2FDF7] p-7 lg:col-span-6">
                  <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#059669] shadow-2xs">
                    <Check aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Always Unlimited · 0 Daily Quota Used</span>
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold text-[#161922]">Organize, style &amp; export freely</h3>
                  <ul className="mt-5 space-y-3 text-sm text-[#374151]">
                    {[
                      "Garment uploads & browser background removal",
                      "Weather-aware outfit recommendations & Style Assistant chat",
                      "Outfit Studio 4:5 canvas editing, templates & WebP exports",
                      "Re-viewing cached try-on renders (SHA-256 deduplicated)",
                      "Automatic quota refund if an AI render ever fails",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Metered Daily Try-On Quota */}
                <div className="rounded-3xl border border-[#FDE68A] bg-[#FFFDF5] p-7 lg:col-span-6">
                  <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#D97706] shadow-2xs">
                    <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Resets Daily at 00:00 UTC</span>
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold text-[#161922]">
                    New, uncached &ldquo;Show On Me&rdquo; renders
                  </h3>

                  <div className="mt-5 space-y-3">
                    {[
                      {
                        label: "Guest Session (Anonymous)",
                        quota: "0 / day",
                        note: "Instant closet & Studio access; verified sign-in protects GPU credits from bots.",
                      },
                      {
                        label: "Free Verified Account (Google or Email)",
                        quota: "2 / UTC day",
                        note: "2 brand-new virtual try-ons daily + unlimited cached re-views & failure refunds.",
                      },
                      {
                        label: "Pro Stylist (Coming Soon)",
                        quota: "25 / UTC day",
                        note: "Built for heavy stylists, seasonal overhauls, and multi-look batch sessions.",
                      },
                    ].map((row) => (
                      <div key={row.label} className="rounded-2xl border border-[#F3E8C8] bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#161922]">{row.label}</span>
                          <span className="rounded-lg bg-[#111318] px-2.5 py-1 font-mono text-xs font-bold text-white">
                            {row.quota}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#6B7280]">{row.note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* 6. PRICING / PLANS TABLE (Guest vs Free Verified vs Pro)       */}
          {/* ============================================================== */}
          <section id="pricing" className="border-t border-[#F1F2F4] bg-[#FAFAFC] px-5 py-16 sm:px-10 sm:py-20">
            <div className="mx-auto max-w-6xl">
              <div className="mx-auto max-w-2xl text-center">
                <span className="inline-flex rounded-full bg-[#FFF7ED] px-3 py-1 text-xs font-bold text-[#EA580C]">
                  Plans &amp; Pricing
                </span>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#161922] sm:text-4xl">
                  Start free in seconds. Upgrade only when you need more renders.
                </h2>
              </div>

              <div className="mt-12 grid gap-6 lg:grid-cols-3 lg:items-stretch">
                {/* Guest */}
                <div className="flex flex-col justify-between rounded-3xl border border-[#ECEEF2] bg-white p-7">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-extrabold text-[#161922]">Guest Session</h3>
                      <span className="rounded-full bg-[#F3F4F6] px-3 py-1 text-[11px] font-bold text-[#6B7280]">
                        No Sign-Up
                      </span>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold">$0</span>
                      <span className="text-xs font-medium text-[#6B7280]">/ instant test drive</span>
                    </div>
                    <ul className="mt-6 space-y-3 border-t border-[#F1F2F4] pt-6 text-sm text-[#4B5563]">
                      <PlanRow included text="13-piece curated capsule + guest uploads" />
                      <PlanRow included text="Unlimited outfit generation & weather rules" />
                      <PlanRow included text="Outfit Studio canvas + local drafts & WebP" />
                      <PlanRow included={false} text="0 live AI virtual try-on renders / day" />
                      <PlanRow included={false} text="Isolated session (no merge on sign-up)" />
                    </ul>
                  </div>
                  <Link
                    href="/app"
                    className="mt-8 inline-flex w-full items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC] px-5 py-3.5 text-sm font-bold text-[#161922] transition hover:border-[#111318]"
                  >
                    Try Instantly as Guest
                  </Link>
                </div>

                {/* Free Verified */}
                <div className="relative flex flex-col justify-between rounded-3xl border-2 border-[#111318] bg-white p-7 shadow-xl shadow-black/[0.06]">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-extrabold text-[#161922]">Free Verified</h3>
                      <span className="rounded-full bg-[#52B788] px-3 py-1 text-[11px] font-extrabold text-[#111318]">
                        Recommended
                      </span>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold">$0</span>
                      <span className="text-xs font-medium text-[#6B7280]">/ free forever</span>
                    </div>
                    <ul className="mt-6 space-y-3 border-t border-[#F1F2F4] pt-6 text-sm text-[#4B5563]">
                      <PlanRow included bold text="2 new AI virtual try-on renders / UTC day" />
                      <PlanRow included text="Unlimited cached try-on views & auto-refunds" />
                      <PlanRow included text="Permanent private wardrobe & avatar storage" />
                      <PlanRow included text="Cross-device Outfit Studio sync & Lookbook" />
                      <PlanRow included text="Gemini Vision critic & durable taste learning" />
                      <PlanRow included text="Read-only outfit share links & invite-only boards" />
                      <PlanRow included text="Outfit calendar, replacement & wardrobe gap suggestions" />
                    </ul>
                  </div>
                  <Link
                    href="/app?auth=create"
                    className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#111318] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-black"
                  >
                    <span>Create Free Account</span>
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </div>

                {/* Pro Stylist (Coming Soon) */}
                <div className="flex flex-col justify-between rounded-3xl border border-[#F5D0C5] bg-[#FFF8F5] p-7">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-extrabold text-[#161922]">Pro Stylist</h3>
                      <span className="rounded-full bg-[#EC835E] px-3 py-1 text-[11px] font-extrabold text-white">
                        Coming Soon
                      </span>
                    </div>
                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold">$12</span>
                      <span className="text-xs font-medium text-[#6B7280]">/ month (planned)</span>
                    </div>
                    <ul className="mt-6 space-y-3 border-t border-[#F5DDD5] pt-6 text-sm text-[#4B5563]">
                      <PlanRow included bold text="25 new AI virtual try-on renders / UTC day" />
                      <PlanRow included text="Everything in Free Verified" />
                      <PlanRow included text="Priority render queue & batch previews" />
                    </ul>
                  </div>
                  {waitlistRequested ? (
                    <div className="mt-8 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-center text-xs font-bold text-[#065F46]">
                      Early-access email opened — or write to{" "}
                      <a href="mailto:support@thelook.app" className="underline">
                        support@thelook.app
                      </a>
                    </div>
                  ) : (
                    <a
                      href="mailto:support@thelook.app?subject=TheLook%20Pro%20Early%20Access&body=Hi%20TheLook%20team%2C%0A%0APlease%20notify%20me%20when%20Pro%20launches."
                      onClick={() => setWaitlistRequested(true)}
                      className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#EC835E] bg-white px-5 py-3.5 text-sm font-bold text-[#161922] transition hover:bg-[#EC835E] hover:text-white"
                    >
                      <Mail aria-hidden="true" className="h-4 w-4" />
                      <span>Coming Soon — Join Waitlist</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* ============================================================== */}
          {/* 7. BUILT FOR PERSONAS + FAQ                                    */}
          {/* ============================================================== */}
          <section className="border-t border-[#F1F2F4] bg-white px-5 py-16 sm:px-10 sm:py-20">
            <div className="mx-auto max-w-6xl">
              <div className="max-w-2xl">
                <span className="inline-flex rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-bold text-[#6D28D9]">
                  Built For
                </span>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#161922] sm:text-4xl">
                  Designed for real everyday wardrobes.
                </h2>
              </div>

              <div className="mt-10 grid gap-6 md:grid-cols-3">
                {[
                  {
                    icon: Layers,
                    badge: "bg-[#ECFDF5] text-[#059669]",
                    role: "Capsule Wardrobe Builders",
                    quote: "“I own 30 quality pieces and want 80+ ways to wear them instead of buying duplicates.”",
                    desc: "Discover overlooked high-cohesion pairings, lock core staples, and track what you actually love wearing.",
                  },
                  {
                    icon: Briefcase,
                    badge: "bg-[#EFF6FF] text-[#2563EB]",
                    role: "Busy Commuters & Professionals",
                    quote: "“I need a 14°C office-ready layered outfit verified on my photo before morning rush.”",
                    desc: "Match local weather with formality rules so shirts, knitwear, and outerwear always feel intentional.",
                  },
                  {
                    icon: Smartphone,
                    badge: "bg-[#FFF7ED] text-[#EA580C]",
                    role: "Visual Planners & Travelers",
                    quote: "“I used to lay outfits out on my bed before every trip. Now I pack in Outfit Studio.”",
                    desc: "Use the Packing Grid template, attach occasion dates and notes, and export crisp 4:5 WebP lookbooks.",
                  },
                ].map((p) => {
                  const Icon = p.icon;
                  return (
                    <div key={p.role} className="rounded-3xl border border-[#ECEEF2] bg-[#FAFAFC] p-7">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${p.badge}`}>
                        <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                        {p.role}
                      </span>
                      <p className="mt-4 text-base font-bold leading-7 text-[#161922]">{p.quote}</p>
                      <p className="mt-2.5 text-xs leading-6 text-[#6B7280]">{p.desc}</p>
                    </div>
                  );
                })}
              </div>

              {/* Privacy Assurance Strip */}
              <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-3xl border border-[#ECEEF2] bg-[#FAFAFC] p-6 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#111318] text-[#52B788]">
                    <ShieldCheck aria-hidden="true" className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#161922]">Private by Architecture</h3>
                    <p className="mt-0.5 text-xs leading-5 text-[#6B7280]">
                      Owner-scoped Supabase Row-Level Security, short-lived signed URLs, zero public feed, and
                      server-only AI keys.
                    </p>
                  </div>
                </div>
                <Link
                  href="/privacy"
                  className="shrink-0 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs font-bold text-[#161922] transition hover:border-[#111318]"
                >
                  Privacy Policy →
                </Link>
              </div>
            </div>
          </section>

          {/* FAQ Accordion */}
          <section id="faq" className="border-t border-[#F1F2F4] bg-[#FAFAFC] px-5 py-16 sm:px-10 sm:py-20">
            <div className="mx-auto max-w-3xl">
              <div className="text-center">
                <span className="inline-flex rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#059669]">
                  FAQ
                </span>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#161922] sm:text-4xl">
                  Quick answers before you start.
                </h2>
              </div>

              <div className="mt-10 space-y-3">
                {FAQS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div
                      key={item.question}
                      className="overflow-hidden rounded-2xl border border-[#ECEEF2] bg-white"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-sm font-bold text-[#161922] sm:text-base"
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          aria-hidden="true"
                          className={`h-4 w-4 shrink-0 text-[#9CA3AF] transition-transform duration-200 ${
                            isOpen ? "rotate-180 text-[#EC835E]" : ""
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="border-t border-[#F3F4F6] px-6 pb-5 pt-4 text-sm leading-6 text-[#6B7280]">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Final CTA Banner */}
          <section className="border-t border-[#F1F2F4] bg-white px-5 py-14 sm:px-10 sm:py-16">
            <div className="mx-auto max-w-5xl rounded-[28px] bg-[#111318] px-6 py-12 text-center text-white sm:px-14">
              <h2 className="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">
                Build your first <span className="text-[#52B788]">weather-smart</span> outfit in 60 seconds.
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-white/75">
                Jump in as a Guest right now, or create a free verified account for 2 daily virtual try-on renders and
                permanent cloud sync.
              </p>
              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/app"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#EC835E] px-7 py-4 text-sm font-extrabold text-white transition hover:bg-[#e1744d] sm:w-auto"
                >
                  <span>Open Fitting Room Free</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <Link
                  href="/app?auth=create"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-7 py-4 text-sm font-bold text-white transition hover:bg-white/10 sm:w-auto"
                >
                  <Lock aria-hidden="true" className="h-4 w-4 text-[#F4F01B]" />
                  <span>Create Verified Account</span>
                </Link>
              </div>
            </div>
          </section>
        </main>

        {/* Footer Essentials */}
        <footer className="border-t border-[#F1F2F4] bg-[#FAFAFC] px-5 py-12 text-xs text-[#6B7280] sm:px-10">
          <div className="mx-auto max-w-6xl">
            <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-2">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex items-center" aria-hidden="true">
                    <span className="h-6 w-6 rounded-full bg-[#EC835E]/35" />
                    <span className="-ml-3 h-6 w-6 rounded-full border-2 border-[#EC835E] bg-white" />
                  </span>
                  <span className="text-base font-extrabold text-[#161922]">TheLook</span>
                </div>
                <p className="mt-3 max-w-sm leading-6">
                  Personal wardrobe intelligence, 4:5 Outfit Studio canvas, and photorealistic multi-layer virtual try-on
                  for everyday dressing.
                </p>
              </div>

              <div>
                <p className="font-extrabold uppercase tracking-wider text-[#161922]">App</p>
                <ul className="mt-3 space-y-2.5">
                  <li>
                    <Link href="/app" className="transition hover:text-[#161922]">
                      Fitting Room
                    </Link>
                  </li>
                  <li>
                    <Link href="/studio" className="transition hover:text-[#161922]">
                      Outfit Studio
                    </Link>
                  </li>
                  <li>
                    <Link href="/app?auth=signin" className="transition hover:text-[#161922]">
                      App Login
                    </Link>
                  </li>
                  <li>
                    <Link href="/app?auth=create" className="transition hover:text-[#161922]">
                      Create Free Account
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <p className="font-extrabold uppercase tracking-wider text-[#161922]">Legal &amp; Support</p>
                <ul className="mt-3 space-y-2.5">
                  <li>
                    <Link href="/privacy" className="transition hover:text-[#161922]">
                      Privacy Policy
                    </Link>
                  </li>
                  <li>
                    <Link href="/terms" className="transition hover:text-[#161922]">
                      Terms of Service
                    </Link>
                  </li>
                  <li>
                    <a href="mailto:support@thelook.app" className="transition hover:text-[#161922]">
                      support@thelook.app
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#ECEEF2] pt-6 text-[#9CA3AF] sm:flex-row sm:items-center">
              <p>© {new Date().getFullYear()} TheLook. All rights reserved.</p>
              <p>Daily virtual try-on quotas reset at 00:00 UTC · Private RLS storage.</p>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

function InfoSpecRow({
  icon,
  bg,
  label,
  value,
}: {
  icon: React.ReactNode;
  bg: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3.5">
      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${bg}`}>{icon}</div>
      <div className="min-w-0">
        <p className="text-xs font-bold text-[#161922]">{label}</p>
        <p className="truncate text-xs font-medium text-[#9CA3AF]">{value}</p>
      </div>
    </div>
  );
}

function PlanRow({
  included,
  bold = false,
  text,
}: {
  included: boolean;
  bold?: boolean;
  text: string;
}) {
  return (
    <li className="flex items-start gap-2.5">
      {included ? (
        <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#52B788]" />
      ) : (
        <Minus aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#D1D5DB]" />
      )}
      <span className={bold ? "font-bold text-[#161922]" : included ? "" : "text-[#9CA3AF]"}>{text}</span>
    </li>
  );
}

function SparkleStar({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 2 C12.8 8.2, 15.8 11.2, 22 12 C15.8 12.8, 12.8 15.8, 12 22 C11.2 15.8, 8.2 12.8, 2 12 C8.2 11.2, 11.2 8.2, 12 2 Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
