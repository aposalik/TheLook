import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service · TheLook",
  description: "Terms of use, daily virtual try-on quotas, and account rules for TheLook.",
};

export default function TermsOfServicePage() {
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
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#8D714F]">Terms of Service</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Terms &amp; Fair Usage Policy</h1>
        <p className="mt-2 text-xs text-[#8A8480]">Last updated: December 2026</p>

        <div className="mt-10 space-y-8 rounded-3xl border border-[#E8E3DB] bg-white p-7 text-sm leading-7 text-[#4E4842] sm:p-10">
          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">1. Service Overview</h2>
            <p className="mt-2">
              TheLook provides digital wardrobe management, deterministic and AI-assisted outfit styling, the Outfit
              Studio collage canvas, and AI virtual try-on previews. You need an account to
              use the app. By accessing or using TheLook, you agree to these terms.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">2. Acceptable Content &amp; Ownership</h2>
            <p className="mt-2">
              You retain ownership of the garment photos, personal avatar photos, and outfit compositions you upload or
              create. You confirm that you have permission to upload any photo of a person submitted for virtual try-on,
              and you agree not to upload unlawful, non-consensual, abusive, or infringing imagery.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">3. Daily Quotas &amp; Fair Use</h2>
            <p className="mt-2">
              Wardrobe organization, outfit generation, and Outfit Studio editing are unmetered for normal personal use.
              New AI virtual try-on renders require a verified account and are subject to daily per-user limits (2 new
              uncached renders per UTC day on the Free plan) as well as global platform safety budgets. Automated
              scraping, multi-account quota circumvention, or credential abuse may result in account suspension.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">4. AI Output Disclaimer</h2>
            <p className="mt-2">
              Virtual try-on renders and AI stylist critiques are visual approximations intended for personal styling
              inspiration. Exact garment drape, sizing, texture, and color fidelity may vary from real-world fit.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#1A1A1A]">5. Support &amp; Contact</h2>
            <p className="mt-2">
              Questions regarding these terms, account access, or upcoming Pro plans can be sent to{" "}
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
