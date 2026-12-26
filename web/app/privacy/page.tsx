import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy · TheLook",
  description: "How TheLook protects your wardrobe, avatar photos, and account data.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1A1A1A]">
      <header className="border-b border-[#E8E3DB] bg-[#F7F5F0]/95">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-8">
          <Link href="/" aria-label="TheLook Home">
            <Image
              src="/brand/thelook-logo-light.png"
              alt="TheLook"
              width={108}
              height={44}
              className="h-10 w-auto object-contain"
            />
          </Link>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <Link href="/" className="text-[#6F6964] transition hover:text-[#1A1A1A]">
              ← Back to Home
            </Link>
            <Link
              href="/app"
              className="rounded-xl bg-[#1A1A1A] px-3.5 py-2 text-white transition hover:bg-black"
            >
              Open App
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-8 sm:py-20">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8D714F]">Privacy Policy</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Private by Architecture</h1>
        <p className="mt-2 text-xs text-[#8A8480]">Last updated: December 2026</p>

        <div className="mt-10 space-y-8 rounded-3xl border border-[#E8E3DB] bg-white p-7 text-sm leading-7 text-[#4E4842] sm:p-10">
          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">1. User-Owned Data &amp; Private Storage</h2>
            <p className="mt-2">
              Every garment upload, avatar photo, Outfit Studio canvas document, and virtual try-on render is scoped to
              a single user ID in Supabase PostgreSQL and private Supabase Storage buckets enforced by Row-Level
              Security (RLS). Images in your account are delivered only through short-lived signed URLs; no visitor can
              browse or access another user&apos;s wardrobe or photos. The only outfits other people can see are the
              ones you choose to share, as described in section 5.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">2. How AI &amp; Try-On Providers Process Images</h2>
            <p className="mt-2">
              Garment background removal runs client-side in your browser before upload. Garment cutouts and structured
              outfit candidates may be analyzed via Google Gemini APIs to extract garment semantics or provide bounded
              stylist critiques. Your full-body avatar photo is sent server-side to Perfect Corp YouCam Cloth-v4 solely
              when you trigger <strong>Show On Me</strong> to generate a virtual try-on image. Provider API keys never
              leave the server.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">3. Guest Sessions vs. Permanent Accounts</h2>
            <p className="mt-2">
              Anonymous Guest sessions and verified accounts (Google OAuth or verified email) intentionally use separate
              identities and never merge data. Abandoned anonymous guest sessions and their associated files are
              periodically purged during scheduled retention cleanup.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">4. Quota Protection Without Raw IP Storage</h2>
            <p className="mt-2">
              To protect daily virtual try-on budgets against automated abuse without tracking network identities, we
              never store raw IP addresses in usage tables—only a one-way server-keyed HMAC-SHA256 hash. Location
              weather context is optional, requested only when enabled in Workspace Settings, and used solely to fetch
              local weather conditions from Open-Meteo. If you add a location to a calendar entry, we store it with that
              entry and send it to Open-Meteo, our weather provider, to get the forecast.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">5. Links &amp; Boards You Choose to Share</h2>
            <p className="mt-2">
              Outfits are private until you share them. If you create a link for a Manual Outfit, anyone who has that
              link can see a frozen copy of it: the outfit image, its title, and each garment&apos;s name, category and
              colour. They cannot see your name, your photos or the rest of your wardrobe. You can set an expiry or stop
              sharing at any time, and the link then stops working. To limit abuse, we count visits to shared links per
              minute using the same one-way hash of the visitor&apos;s IP address.
            </p>
            <p className="mt-2">
              If you invite people to a board, its members can see frozen copies of the outfits added to it, the
              comments, and your display name. They can never see your wardrobe.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">6. Deletion &amp; Contact</h2>
            <p className="mt-2">
              You can delete individual garments, avatars, Studio drafts, and saved looks directly inside the app at any
              time. For full account removal or privacy inquiries, contact{" "}
              <a href="mailto:support@thelook.app" className="font-semibold text-[#1A1A1A] underline">
                support@thelook.app
              </a>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
