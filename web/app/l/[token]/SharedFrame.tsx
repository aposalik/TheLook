import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export default function SharedFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5F0] text-[#1A1A1A]">
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-8 sm:px-8 sm:py-12">{children}</main>
      <footer className="border-t border-[#E8E3DB] px-4 py-5 text-center">
        <Link href="/" prefetch={false} className="inline-flex items-center gap-2 text-xs text-[#6F6964] transition hover:text-[#1A1A1A]">
          Made with <Image src="/brand/thelook-logo-light.png" alt="TheLook" width={108} height={44} className="h-6 w-auto object-contain" />
        </Link>
      </footer>
    </div>
  );
}

export function SharedNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SharedFrame>
      <div className="mx-auto max-w-md rounded-3xl border border-[#E8E3DB] bg-white p-8 text-center">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-[#6F6964]">{children}</p>
      </div>
    </SharedFrame>
  );
}
