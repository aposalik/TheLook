import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Check, ImageDown, Link2, PackageSearch, Plus } from "lucide-react";
import { getCatalog, recommend, type Item } from "@/lib/recommend";
import { addGarment, createEditorState } from "@/lib/studio/editor";
import { applyStudioTemplate, STUDIO_TEMPLATES, type StudioTemplate } from "@/lib/studio/templates";
import HeroLooks from "./HeroLooks";
import SiteHeader from "./SiteHeader";
import StudioPreview, { type StudioPreviewLayout } from "./StudioPreview";

const SUPPORT_EMAIL = "support@thelook.app";

const container = "mx-auto max-w-6xl px-5 sm:px-8";
const sectionTitle = "text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-[2.5rem]";
const bodyText = "text-pretty text-lg leading-8 text-[#5F5954]";
const primaryButton = "inline-flex items-center justify-center rounded-xl bg-[#1A1A1A] px-6 py-3.5 text-base font-medium text-white transition hover:bg-black";

// The outfits and layouts below come from the app's own recommender and Studio templates, so they
// always match what the product really does.
const ANCHOR_ID = "top_polo-cream";

/** Two catalog cutouts have leftovers from their source photo; the showcase copies are clean. */
const SHOWCASE_CUTOUTS: Record<string, string> = {
  [ANCHOR_ID]: "/showcase/polo-cream.png",
  "bottom_corduroy-gray": "/showcase/corduroy-gray.png",
};
const cutout = (item: Item) => SHOWCASE_CUTOUTS[item.id] ?? item.image;

const catalog = new Map(getCatalog().map((item) => [item.id, item]));
const anchor = catalog.get(ANCHOR_ID);

function arrange(items: Item[], template: StudioTemplate["id"]) {
  const state = items.reduce((current, item) => addGarment(current, item), createEditorState());
  return applyStudioTemplate(state, template).present.nodes;
}

/** The packing board keeps room for four rows. Centre whatever is on it so a shorter list doesn't look cut off. */
function centred(nodes: ReturnType<typeof arrange>) {
  const top = Math.min(...nodes.map((node) => node.y));
  const bottom = Math.max(...nodes.map((node) => node.y + node.height));
  return nodes.map((node) => ({ ...node, y: node.y + (1 - top - bottom) / 2 }));
}

const anchorOutfits = recommend([ANCHOR_ID], 3).map((look) => arrange(look.items, "flat-lay"));

const STUDIO_PIECES: Record<StudioTemplate["id"], string[]> = {
  "flat-lay": ["top_sweater-navy", "top_vest-brown", "outerwear_cardigan-brown", "bottom_trousers-brown", "shoe_sneakers-red", "accessory_sunglasses-brown"],
  editorial: ["top_sweater-navy", "bottom_trousers-brown", "shoe_sneakers-red", "accessory_sunglasses-brown"],
  "packing-board": [
    "top_sweater-navy", "top_vest-brown", "outerwear_cardigan-brown", "bottom_trousers-brown", "shoe_sneakers-red", "accessory_sunglasses-brown",
    ANCHOR_ID, "bottom_jeans-lightblue", "accessory_bag-blue",
  ],
};
const studioItems = (template: StudioTemplate["id"]) => STUDIO_PIECES[template].flatMap((id) => catalog.get(id) ?? []);

const studioGarments = studioItems("packing-board").map((item) => ({ id: item.id, image: cutout(item) }));
const studioLayouts: StudioPreviewLayout[] = STUDIO_TEMPLATES.map((template) => ({
  id: template.id,
  name: template.name,
  aspectRatio: template.aspectRatio.replace(":", " / "),
  background: template.background.value,
  placements: Object.fromEntries(centred(arrange(studioItems(template.id), template.id)).map(({ item, x, y, width, height, rotation }) => [item.id, { x, y, width, height, rotation }])),
}));

const PLANNING_TOOLS = [
  { icon: CalendarDays, title: "Outfit calendar", text: "Give a saved outfit a day, a place and a packing list. TheLook warns you when the forecast doesn’t suit it." },
  { icon: ImageDown, title: "Share images", text: "Turn an outfit or a try-on into an image for your story or feed. Choose from three designs, then post it from your phone." },
  { icon: Link2, title: "Share links", text: "Send a read-only page of an outfit you made in Studio. You can switch the link off at any time." },
  { icon: PackageSearch, title: "Wardrobe gaps", text: "See which type of garment would open up the most new outfits with what you already own." },
];

const PLAN_ROWS: { label: string; free: string | true; pro: string | true }[] = [
  { label: "New try-ons a day", free: "2", pro: "25" },
  { label: "Finished try-ons, saved to view again", free: true, pro: true },
  { label: "Outfit suggestions and style chat", free: true, pro: true },
  { label: "Outfit Studio", free: true, pro: true },
  { label: "Calendar, sharing and wardrobe gaps", free: true, pro: true },
];

const PRIVACY_POINTS = [
  { title: "Your account, your clothes", text: "Other users can’t see your wardrobe or photos. They see an outfit only if you share it." },
  { title: "Your photo is sent only when you ask", text: "It goes to our try-on provider, YouCam, when you press Show On Me, and at no other time." },
  { title: "You choose what to share", text: "A link shows a copy of one outfit, never your photo. A share image can include your try-on, and it goes only where you send it." },
];

const FAQS = [
  {
    question: "Do I need an account?",
    answer: "Yes. Your wardrobe, photos and outfits are saved to your account, so they’re there on any device you sign in on. You sign in with Google, and it’s free.",
  },
  {
    question: "What happens when I’ve used my try-ons for the day?",
    answer: "Everything else keeps working. You can still add clothes, get outfit suggestions, use Outfit Studio and look back at finished try-ons. The count resets at 00:00 UTC, and a try-on that fails doesn’t count.",
  },
  {
    question: "How accurate is a try-on?",
    answer: "It’s a preview. It gives you a good idea of how an outfit looks together, but drape, colour and texture can differ from the real clothes, so don’t use it to choose a size.",
  },
  {
    question: "Why does TheLook skip some combinations?",
    answer: "Its suggestions follow layering rules, so it won’t put a bulky piece under a slim one. If you want to try something anyway, you can combine any pieces in Outfit Studio.",
  },
  {
    question: "Does it work on my phone?",
    answer: "Yes, in your phone’s browser. There’s no app to install.",
  },
  {
    question: "When can I get Pro?",
    answer: `There’s no launch date yet. The plan is $12 a month for 25 new try-ons a day. Write to ${SUPPORT_EMAIL} and we’ll tell you when it opens.`,
  },
];

function PlanValue({ value }: { value: string | true }) {
  if (value !== true) return <span className="text-lg font-semibold">{value}</span>;
  return <><Check aria-hidden="true" className="mx-auto h-5 w-5 text-[#A8441F]" /><span className="sr-only">Included</span></>;
}

export default function LandingPage() {
  return (
    <div className="bg-[#F7F5F0] text-[#1A1A1A]">
      <SiteHeader />

      <main>
        <section className={`${container} grid items-center gap-10 pb-20 pt-10 sm:pt-16 lg:grid-cols-[1fr_1.15fr] lg:gap-16 lg:pb-28`}>
          <div>
            <h1 className="text-balance text-[2.6rem] font-semibold leading-[1.06] tracking-[-0.03em] sm:text-6xl">
              See your clothes on you before you get dressed
            </h1>
            <p className={`${bodyText} mt-6 max-w-lg`}>
              Add photos of what you own. TheLook puts outfits together for the weather, then shows them on your own photo.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              <Link href="/app?auth=create" className={primaryButton}>Create free account</Link>
              <a href="#how-it-works" className="py-3 text-center font-medium underline decoration-[#C9BFB0] underline-offset-[6px] transition hover:decoration-[#1A1A1A]">See how it works</a>
            </div>
            <p className="mt-6 text-sm text-[#5F5954]">The free plan includes 2 new try-ons a day.</p>
          </div>
          <HeroLooks />
        </section>

        <section id="how-it-works" className="scroll-mt-16 border-y border-[#E8E3DB] bg-white py-20 sm:scroll-mt-20 lg:py-28">
          <div className={container}>
            <h2 className={sectionTitle}>How it works</h2>
            <ol className="mt-12 grid gap-12 md:grid-cols-3 md:gap-8">
              <li>
                <div className="grid h-72 grid-cols-[1.3fr_1fr] overflow-hidden rounded-2xl border border-[#E8E3DB]">
                  <div className="relative"><Image src="/garments/outerwear_cardigan-brown.jpg" alt="Photo of a brown cardigan" fill sizes="200px" className="object-cover" /></div>
                  <div className="relative bg-[#F7F5F0]"><Image src="/cutouts/outerwear_cardigan-brown.webp" alt="The same cardigan with its background removed" fill sizes="200px" className="object-contain p-3" /></div>
                </div>
                <h3 className="mt-6 text-xl font-semibold">1. Add your clothes</h3>
                <p className="mt-2 leading-7 text-[#5F5954]">Upload photos or paste an image link. The background is removed in your browser and the garment is sorted for you.</p>
              </li>
              <li>
                <div className="grid h-72 grid-cols-3 items-center gap-2 rounded-2xl border border-[#E8E3DB] bg-[#F7F5F0] p-4">
                  <div className="relative h-44 scale-125"><Image src="/cutouts/top_sweater-navy.webp" alt="" fill sizes="180px" className="object-contain" /></div>
                  <div className="relative h-44"><Image src="/cutouts/top_vest-brown.webp" alt="" fill sizes="140px" className="object-contain" /></div>
                  <div className="relative h-44"><Image src="/showcase/corduroy-gray.png" alt="" fill sizes="140px" className="object-contain" /></div>
                </div>
                <h3 className="mt-6 text-xl font-semibold">2. Get outfits</h3>
                <p className="mt-2 leading-7 text-[#5F5954]">TheLook checks layers, colours, formality and the weather, then suggests complete outfits from your wardrobe.</p>
              </li>
              <li>
                <div className="relative h-72 overflow-hidden rounded-2xl">
                  <Image src="/showcase/layered-vest.jpg" alt="Man wearing the rugby shirt, vest and corduroys from the previous step" fill sizes="(min-width: 768px) 360px, 100vw" className="object-cover object-[50%_88%]" />
                </div>
                <h3 className="mt-6 text-xl font-semibold">3. See them on you</h3>
                <p className="mt-2 leading-7 text-[#5F5954]">Add one full-length photo of yourself and press Show On Me. Save the outfits you like.</p>
              </li>
            </ol>
          </div>
        </section>

        <div id="features" className="scroll-mt-16 sm:scroll-mt-20">
          <section className={`${container} pb-16 pt-20 lg:pt-28`}>
            <h2 className={sectionTitle}>Start with one piece you want to wear</h2>
            <p className={`${bodyText} mt-5 max-w-xl`}>
              Pick it, and TheLook builds the rest around it. These are its real suggestions for this cream polo.
            </p>
            <ol className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
              {anchor && (
                <li className="rounded-2xl bg-[#EC835E] p-4 sm:p-5">
                  <p className="font-medium">You pick</p>
                  <div className="relative mt-3 aspect-[4/5]"><Image src={cutout(anchor)} alt={anchor.title} fill sizes="(min-width: 1024px) 240px, 45vw" className="object-contain" /></div>
                </li>
              )}
              {anchorOutfits.map((nodes, index) => (
                <li key={nodes.map((node) => node.item.id).join()} className="rounded-2xl border border-[#E8E3DB] bg-white p-4 sm:p-5">
                  <p className="font-medium">Outfit {index + 1}</p>
                  <div className="relative mt-3 aspect-[4/5] scale-110">
                    {nodes.map(({ item, x, y, width, height, rotation }) => (
                      // The template keeps the bottom fifth free for shoes. These outfits have none, so scale up to use it.
                      <div key={item.id} className="absolute" style={{ left: `${x * 100}%`, top: `${(y - 0.06) * 120}%`, width: `${width * 100}%`, height: `${height * 120}%`, rotate: `${rotation}deg` }}>
                        <Image src={cutout(item)} alt={item.title} fill sizes="140px" className="object-contain" />
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={`${container} grid items-center gap-10 py-16 lg:grid-cols-[1.3fr_1fr] lg:gap-16`}>
            <div className="lg:order-last">
              <h2 className={sectionTitle}>Arrange it yourself in Outfit Studio</h2>
              <p className={`${bodyText} mt-5`}>
                Drag, resize and layer your clothes on a canvas, or start from a template. Save the result as an outfit or export it as an image.
              </p>
            </div>
            <StudioPreview garments={studioGarments} layouts={studioLayouts} />
          </section>

          <section className={`${container} pb-20 pt-16 lg:pb-28`}>
            <h2 className={sectionTitle}>Plan ahead and share</h2>
            <ul className="mt-10 grid gap-10 md:grid-cols-2">
              {PLANNING_TOOLS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="border-t border-[#D8CEC1] pt-6">
                  <h3 className="flex items-center gap-3 text-xl font-semibold"><Icon aria-hidden="true" className="h-5 w-5 text-[#A8441F]" />{title}</h3>
                  <p className="mt-2 leading-7 text-[#5F5954]">{text}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section id="pricing" className="scroll-mt-16 border-y border-[#E8E3DB] bg-white py-20 sm:scroll-mt-20 lg:py-28">
          <div className={container}>
            <h2 className={sectionTitle}>Pricing</h2>
            <p className={`${bodyText} mt-4 max-w-2xl`}>Every feature is in the free plan. Pro will add more try-ons a day. It isn’t available yet.</p>
            <table className="mt-10 w-full table-fixed border-collapse text-left">
              <thead>
                <tr className="align-top">
                  <td className="w-[46%] sm:w-1/2" />
                  <th scope="col" className="rounded-t-2xl bg-[#F7F5F0] px-2 pb-5 pt-6 text-center sm:px-6">
                    <span className="block text-base font-medium">Free</span>
                    <span className="mt-1 block text-3xl font-semibold tracking-tight sm:text-4xl">$0</span>
                    <span className="mt-1 block text-sm font-normal text-[#5F5954]">available now</span>
                  </th>
                  <th scope="col" className="px-2 pb-5 pt-6 text-center sm:px-6">
                    <span className="block text-base font-medium">Pro</span>
                    <span className="mt-1 block text-3xl font-semibold tracking-tight sm:text-4xl">$12</span>
                    <span className="mt-1 block text-sm font-normal text-[#5F5954]">a month, planned</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {PLAN_ROWS.map((row) => (
                  <tr key={row.label} className="border-t border-[#E8E3DB]">
                    <th scope="row" className="py-4 pr-3 text-[15px] font-normal leading-6 sm:text-base">{row.label}</th>
                    <td className="bg-[#F7F5F0] px-2 py-4 text-center"><PlanValue value={row.free} /></td>
                    <td className="px-2 py-4 text-center"><PlanValue value={row.pro} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
              <Link href="/app?auth=create" className={primaryButton}>Create free account</Link>
              <a href={`mailto:${SUPPORT_EMAIL}?subject=TheLook%20Pro`} className="py-3 text-center font-medium underline decoration-[#C9BFB0] underline-offset-[6px] transition hover:decoration-[#1A1A1A]">Email us to hear when Pro opens</a>
            </div>
          </div>
        </section>

        <section className={`${container} py-20 lg:py-28`}>
          <h2 className={sectionTitle}>Your photos stay private</h2>
          <ul className="mt-10 grid gap-8 md:grid-cols-3">
            {PRIVACY_POINTS.map((point) => (
              <li key={point.title}>
                <h3 className="text-lg font-semibold">{point.title}</h3>
                <p className="mt-2 leading-7 text-[#5F5954]">{point.text}</p>
              </li>
            ))}
          </ul>
          <Link href="/privacy" className="mt-6 inline-block py-3 font-medium underline decoration-[#C9BFB0] underline-offset-[6px] transition hover:decoration-[#1A1A1A]">Read the privacy policy</Link>
        </section>

        <section id="faq" className="scroll-mt-16 border-t border-[#E8E3DB] sm:scroll-mt-20">
          <div className={`${container} grid gap-8 py-20 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:py-28`}>
            <h2 className={sectionTitle}>Questions</h2>
            <div className="divide-y divide-[#D8CEC1] border-y border-[#D8CEC1]">
              {FAQS.map((faq) => (
                <details key={faq.question} name="faq" className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-medium [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <Plus aria-hidden="true" className="h-5 w-5 shrink-0 text-[#A8441F] transition group-open:rotate-45 motion-reduce:transition-none" />
                  </summary>
                  <p className="max-w-2xl pb-6 leading-7 text-[#5F5954]">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={`${container} pb-20 lg:pb-28`}>
          <div className="grid items-end gap-8 overflow-hidden rounded-3xl bg-[#EC835E] px-6 pt-12 sm:px-14 md:grid-cols-[1.4fr_1fr] md:pt-14">
            <div className="md:pb-16">
              <h2 className="text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">Start with one thing from your wardrobe</h2>
              <p className="mt-4 max-w-md text-balance text-lg leading-8">Add a photo of it and see what TheLook builds around it.</p>
              <Link href="/app?auth=create" className={`${primaryButton} mt-8 w-full sm:w-auto`}>Create free account</Link>
            </div>
            <div className="relative mx-auto h-72 w-56 overflow-hidden rounded-t-full md:h-80 md:w-64">
              <Image src="/showcase/rugby-polo.jpg" alt="" fill sizes="340px" className="origin-[60%_100%] scale-[1.12] object-cover object-[62%_100%]" />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E8E3DB] text-[15px] text-[#5F5954]">
        <div className={`${container} flex flex-col gap-6 py-10 md:flex-row md:items-center md:justify-between`}>
          <p>© {new Date().getFullYear()} TheLook</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-8 gap-y-1">
            <Link href="/app?auth=signin" className="py-2 transition hover:text-[#1A1A1A]">Sign in</Link>
            <Link href="/terms" className="py-2 transition hover:text-[#1A1A1A]">Terms</Link>
            <Link href="/privacy" className="py-2 transition hover:text-[#1A1A1A]">Privacy</Link>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="py-2 transition hover:text-[#1A1A1A]">{SUPPORT_EMAIL}</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
