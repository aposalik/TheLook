"use client";

import Image from "next/image";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useRef } from "react";

const LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

export default function SiteHeader() {
  const menuRef = useRef<HTMLElement>(null);

  return (
    <header className="sticky top-0 z-50 border-b border-[#E8E3DB] bg-[#F7F5F0]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:h-20 sm:px-8">
        <Link href="/" className="-ml-4 shrink-0 rounded-lg sm:-ml-5">
          <Image src="/brand/thelook-logo-light.png" alt="TheLook home" width={656} height={390} sizes="100px" loading="eager" className="h-12 w-auto sm:h-16" />
        </Link>

        <nav aria-label="Main" className="hidden gap-8 text-[15px] text-[#5F5954] lg:flex">
          {LINKS.map((link) => <a key={link.href} href={link.href} className="py-2 transition hover:text-[#1A1A1A]">{link.label}</a>)}
        </nav>

        <div className="flex items-center gap-2 text-[15px] font-medium">
          <Link href="/app?auth=signin" className="hidden rounded-xl px-4 py-2.5 transition hover:bg-[#EDE7DC] sm:block">Sign in</Link>
          <Link href="/app?auth=create" className="rounded-xl bg-[#1A1A1A] px-4 py-2.5 text-white transition hover:bg-black">Create account</Link>
          <button type="button" popoverTarget="site-menu" aria-label="Open menu" className="grid h-11 w-11 place-items-center rounded-xl transition hover:bg-[#EDE7DC] lg:hidden">
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      </div>

      <nav
        ref={menuRef}
        id="site-menu"
        popover="auto"
        aria-label="Menu"
        className="fixed inset-x-0 bottom-auto top-0 m-0 w-full max-w-none border-b border-[#E8E3DB] bg-[#F7F5F0] px-5 pb-6 pt-2 text-[#1A1A1A] shadow-xl shadow-black/10 backdrop:bg-black/30 sm:px-8 lg:hidden"
      >
        <div className="flex h-14 items-center justify-end">
          <button type="button" popoverTarget="site-menu" popoverTargetAction="hide" aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-xl transition hover:bg-[#EDE7DC]">
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        {/* In-page links do not reload, so the menu has to be closed by hand. */}
        <ul onClick={() => menuRef.current?.hidePopover()} className="divide-y divide-[#E8E3DB] text-lg">
          {[...LINKS, { href: "/app?auth=signin", label: "Sign in" }].map((link) => (
            <li key={link.href}><a href={link.href} className="block py-3.5">{link.label}</a></li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
