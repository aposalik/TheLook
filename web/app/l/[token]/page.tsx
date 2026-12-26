/* eslint-disable @next/next/no-img-element -- the image route must be hit directly so revocation is immediate */
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isShareToken } from "@/lib/look-share";
import { findLiveShare, withinShareRateLimit } from "@/lib/look-share-server";
import SharedFrame, { SharedNotice } from "./SharedFrame";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shared outfit · TheLook",
  description: "A read-only outfit shared from TheLook.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SharedLookPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isShareToken(token)) notFound();
  // A page cannot set a 429 status, so this notice is a 200. It is decided before
  // the lookup and therefore says nothing about whether the link exists.
  if (!await withinShareRateLimit(await headers())) {
    return <SharedNotice title="Too many visits just now">Please wait a minute, then reload this page.</SharedNotice>;
  }
  const share = await findLiveShare(token);
  if (!share) notFound();
  const { title, items } = share.snapshot;

  return (
    <SharedFrame>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:items-center md:gap-10">
        <div className="overflow-hidden rounded-3xl border border-[#E8E3DB] bg-white">
          <img src={`/l/${token}/image`} alt={title} className="mx-auto block max-h-[75vh] w-full object-contain" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8D714F]">Shared outfit</p>
          <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          {items.length > 0 && (
            <ul className="mt-6 divide-y divide-[#E8E3DB] rounded-2xl border border-[#E8E3DB] bg-white">
              {items.map((item, index) => (
                <li key={index} className="flex items-center gap-3 px-4 py-3">
                  {item.color && <span role="img" aria-label={`Colour ${item.color}`} title={item.color} className="h-5 w-5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: item.color }} />}
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium">{item.title}</span>
                    <span className="block text-xs capitalize text-[#8A8480]">{item.category}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </SharedFrame>
  );
}
