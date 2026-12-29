# TheLook — AI Wardrobe Stylist & Virtual Try-On Studio

<div align="center">

[![CI Pipeline](https://github.com/aposalik/TheLook/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/aposalik/TheLook/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![Gemini Multimodal](https://img.shields.io/badge/Google_Gemini-2.5_Flash-orange?style=flat&logo=google)](https://deepmind.google/technologies/gemini/)
[![Perfect Corp](https://img.shields.io/badge/YouCam-Cloth--v4_VTO-purple?style=flat)](https://www.perfectcorp.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_Postgres_RLS-emerald?style=flat&logo=supabase)](https://supabase.com/)
[![Sharp](https://img.shields.io/badge/Sharp-High--Res_Composite-green?style=flat)](https://sharp.pixelplumbing.com/)
[![Open-Meteo](https://img.shields.io/badge/Open--Meteo-Live_Weather_API-yellow?style=flat)](https://open-meteo.com/)

**An autonomous AI wardrobe stylist and virtual fitting room that builds physically viable outfits from user-owned garments, critiques and curates them with Gemini Multimodal Vision, and renders high-fidelity multi-layer try-ons via Perfect Corp YouCam.**

[Live Architecture](#system-architecture) • [Key Innovations](#key-innovations) • [Layering Grammar](#physical-layering-grammar--anti-algorithm-rules) • [Try-On Synthesis](#virtual-try-on-pipeline--open-front-composite) • [Evaluation Suite](#evaluation-suite--benchmarks) • [Quickstart](#quickstart--deployment)

---

</div>

## Overview

Most automated fashion recommender systems suffer from the **"Algorithm Outfit" trap**: they treat clothes as flat database rows, blindly calculating color harmony or silhouette tags while ignoring physical garment physics. The result is outfits that look plausible on a spreadsheet but are unwearable in real life — such as tucking a 400gsm heavy fleece hoodie underneath a lightweight cotton button-up, or layering two collared shirts on top of each other.

Furthermore, virtual try-on models (like YouCam Cloth-v4) operate on individual garments, creating a severe hurdle when attempting to realistically render complete 3-layer looks (e.g. White Crew Tee + Cable-Knit Sweater + Leather Bomber).

**TheLook** solves these fundamental challenges through a four-stage hybrid architecture.

For the current HackTown readiness audit, verified checks, blockers, and submission checklist, see [`PROJECT-STATUS.md`](PROJECT-STATUS.md). The manual outfit editor and its roadmap are specified in [`OUTFIT-STUDIO-ARCHITECTURE.md`](OUTFIT-STUDIO-ARCHITECTURE.md).


```
[ User Wardrobe / Studio Closet ]
              │
              ▼
    1. Rolling Rack™ Curation & Pruning          (Sub-sampling, anchor pinning, anti-fatigue rotation)
              │
              ▼
    2. Physical Layering Grammar Engine         (15+ hard physics constraints, collar/closure checks)
              │
              ▼
    3. Gemini Multimodal Stylist Composer       (Sharp contact sheet, vision grading, auto-repair)
              │
              ▼
    4. Centered Open-Front Mannequin Composite   (Flood-fill alpha, parted placket, YouCam Cloth-v4)
```

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Client-Side Layer (Next.js 16 App Router)"]
        UI["Modern Fitting Room & Atelier UI"]
        BG["Client Background Removal\n(@imgly/background-removal)"]
        CHAT["Style Assistant Drawer\n(Chat & Weather Ingestion)"]
        PANEL["Wearing & Layering Controls\n(Lock, Swap, Reorder, Role Badges)"]
    end

    subgraph Security["Zero-Trust Security & Quota Perimeter"]
        AUTH["Supabase Auth (Google)"]
        QUOTA["Atomic Quota & Velocity Engine\n(Daily Caps, Fingerprint Cache, HMAC IP)"]
        STORAGE["Private Supabase Storage\n(avatars/ · wardrobe/ · renders/)"]
        POSTGRES["PostgreSQL with Strict RLS\n(Metadata, Ownership, Feedback History)"]
    end

    subgraph Recommender["Hybrid Styling Engine (Server-Side)"]
        WEATHER["Live Climate Service\n(Open-Meteo Geo-Lookup)"]
        RACK["Rolling Rack™ Engine\n(Anti-Fatigue Sampling & Anchors)"]
        GRAMMAR["Physical Layering Grammar\n(Hard Constraints & Geometry Engine)"]
        CONTACT["Dynamic Contact Sheet Builder\n(Sharp Image Matrix Generation)"]
        GEMINI["Gemini Vision Stylist Composer\n(Cascade: 2.5-Flash ➔ 2.5-Lite ➔ 3.5-Lite)"]
        REPAIR["Guardrail Self-Repair\n(Post-Gen Rack Role Swapping)"]
    end

    subgraph TryOn["Virtual Try-On & Synthesis Pipeline"]
        COMPOSITE["Open-Front Mannequin Engine\n(Border Flood-Fill & Hem Matching)"]
        YOUCAM["Perfect Corp YouCam Cloth-v4 API\n(File Upload & Render Job Polling)"]
        CACHE["Signed URL Issuer & Render Cache"]
    end

    UI --> AUTH
    UI --> CHAT
    UI --> PANEL
    BG --> UI

    UI --> QUOTA
    QUOTA --> Recommender
    CHAT --> WEATHER
    WEATHER --> RACK

    RACK --> GRAMMAR
    GRAMMAR --> CONTACT
    CONTACT --> GEMINI
    GEMINI --> REPAIR
    REPAIR --> UI

    PANEL -->|"Show On Me (Explicit Intent)"| QUOTA
    QUOTA --> COMPOSITE
    COMPOSITE --> YOUCAM
    YOUCAM --> STORAGE
    STORAGE --> CACHE
    CACHE --> POSTGRES
    CACHE --> UI
```

---

## Key Innovations

### 1. Rolling Rack™ Architecture
Instead of brute-force combinatorial iteration ($O(N^k)$ explosion) or flat random sampling, TheLook builds an intelligent **Rolling Rack**:
- **Anchor Pinning**: Garments selected or locked by the user are permanently pinned to their respective semantic slots.
- **Dynamic Slot Diversification**: Balances candidate pools across bases, mid-layers, substantial outerwear, bottoms, and footwear.
- **Anti-Fatigue Rotation**: Penalizes recently worn or rejected item IDs to ensure fresh capsule recommendations on every pull.
- **Active Role Stamping**: Transparently tags every garment with its operational role in the candidate look (`base`, `mid`, `outer`, `bottom`, `shoe`, `accessory`).

### 2. Gemini Multimodal Stylist Composer & Fallback Cascade
The server renders a real-time high-density visual **Contact Sheet** of the candidate outfits using `sharp` and feeds it directly into Google Gemini Vision models:
- **Visual Texture & Color Theory**: Evaluates color balance (sandwiching, complementary contrasts), pattern scale collisions (houndstooth over paisley), and silhouette balance.
- **Structured JSON Output**: Employs constrained JSON schemas with custom thinking budgets and token truncations recovery.
- **Graceful Gemini fallback**: Gemini receives already-valid candidates for visual judging and structured explanations. If the model is unavailable, overloaded, malformed, or blocked by the runtime network, deterministic ranking remains authoritative and the UI labels the fallback honestly.
- **Hard guardrails before AI**: Ownership, duplicate-item, gender, formality, neckline, collar, fabric-weight, silhouette-volume, loungewear, and layer-geometry constraints are enforced before Gemini can judge a candidate.
- **Role-safe swaps**: User lock/swap actions regenerate only the requested role while preserving locked garments; any AI suggestion is validated against the same deterministic rules.

### 3. Live Weather & Geo-Aware Styling
Incorporates real-time microclimate intelligence using Open-Meteo reverse geocoding:
- **Thermal Comfort Adjustment**: Promotes heavy wool, puffers, and thermals in freezing climates ($<10^\circ\text{C}$); favors breathable linens, tees, and shorts in summer heat ($>25^\circ\text{C}$).
- **Precipitation Guard**: Prioritizes water-resistant outerwear (bombers, parkas, trench coats) when rain probability exceeds 40%.
- **Privacy-First Location**: Prompt-on-demand model with a persistent settings toggle allowing users to enable or disable location requests at any time.

---

## Physical Layering Grammar & Anti-"Algorithm" Rules

The engine rejects unviable outfits **prior** to LLM ranking through a strict semantic grammar:

```mermaid
flowchart LR
    subgraph GarmentSemantics["Garment Semantics Extraction"]
        T["Neckline / Collar:\nCrew, V-neck, Point, Lapel, Hood"]
        C["Closure:\nPullover, Buttons, Zip, Open-Front"]
        W["Fabric Weight:\nLight, Medium, Heavy (GSM)"]
        V["Volume:\nFitted, Regular, Relaxed, Oversized"]
        L["Function:\nCanWearOpen, IsSubstantialLayer, IsLoungewear"]
    end

    subgraph HardRules["Layering Grammar Enforcer"]
        R1["❌ Hoodie Under Shirt / Overshirt\n(Bulky hood & kangaroo fleece under light cotton)"]
        R2["❌ Bulky Base Under Light Mid-Layer\n(Thick knit sweater under slim button-up)"]
        R3["❌ Double Collared Collision\n(Point collar shirt under point collar polo)"]
        R4["❌ Formal-Casual Clash\n(Dress blazer over fleece sweatpants)"]
        R5["❌ Dual Closed Outerwear\n(Two heavy coats or zipped pullovers together)"]
    end

    GarmentSemantics --> HardRules
    HardRules -->|"Passes Grammar"| ValidCandidate["Valid Outfit Candidate"]
```

### Core Grammar Rules Summary

| Rule ID | Failure Pattern | Physical Reason | Resolution |
| :--- | :--- | :--- | :--- |
| `hoodie-under-shirt-or-overshirt` | Heavy hoodie underneath a cotton shirt / overshirt | Bulky fleece (~400gsm), hood, and kangaroo pouch bunch up sleeves and deform chest seams. | Hoodies can only be worn solo or beneath heavy, structured outerwear (bomber, puffer, wool coat). |
| `bulky-base-under-lighter-layer` | Heavy knit sweater beneath a slim button-up | Reverse volume and weight; pulls seams awkwardly. | Swaps base for a fitted crew tee or light shirt. |
| `double-collared-shirts` | Collared button-up under another button-up | Collar chaos; stiff necklines overlap awkwardly. | Restricts inner layer to crew neck, scoop neck, or turtleneck. |
| `button-up-with-sweatpants` | Formal dress shirt paired with casual lounge bottoms | Formality delta exceeds acceptable threshold ($\Delta \text{Formality} > 2$). | Swaps bottom for tailored denim, chinos, or pleated trousers. |
| `chest-graphic-collision` | Embroidered / graphic center-chest top under closed shirt | Chops graphic in half; creates visual clutter. | Keeps outerwear open or pairs graphic with neutral, unadorned layers. |

---

## Virtual Try-On Pipeline & Open-Front Composite

Perfect Corp YouCam Cloth-v4 is designed for single-item swaps. To achieve realistic multi-layer outfits (e.g. inner cable-knit sweater under a leather bomber jacket), TheLook synthesizes an intelligent **Centered Open-Front Mannequin Composite**:

```mermaid
sequenceDiagram
    autonumber
    participant UI as Fitting Room
    participant Server as /api/tryon-look
    participant Sharp as Sharp Composite Engine
    participant YouCam as Perfect Corp Cloth-v4 API
    participant Store as Supabase Storage

    UI->>Server: POST /api/tryon-look (Avatar + Selected Look)
    Server->>Server: Verify Supabase Session & Quota Reservation
    Server->>Sharp: Process Upper Layers
    Note over Sharp: 1. Border Flood-Fill Alpha Stripping<br/>2. Placket Parting (createOpenFrontOuterLayer)<br/>3. Torso Length Matching (Hem Alignment)
    Sharp-->>Server: Multi-Layer Composite Buffer
    Server->>YouCam: Upload Renderable Garment & Avatar
    Server->>YouCam: Dispatch Cloth-v4 Try-On Job
    loop Poll Render Job
        Server->>YouCam: GET /status (every 1.5s, max 45s)
        YouCam-->>Server: In-Progress / Succeeded
    end
    Server->>Store: Upload Output (renders/{user_id}/{job_id}.jpg)
    Server->>Server: Complete Job & Record Usage
    Server-->>UI: Signed Result URL + Quota Remaining
    UI->>UI: Render High-Resolution Look on Avatar Stage
```

### Open-Front Composite Mechanics
1. **Background Flood-Fill Stripping**: Dynamically walks border pixels to identify solid or transparent studio backdrops and creates clean alpha contours without artifact halos.
2. **Placket Parting (`createOpenFrontOuterLayer`)**: Automatically splits the center placket of open outerwear (jackets, unbuttoned cardigans, bombers) and shifts panels outwards to reveal the inner layer collar and chest details.
3. **Torso Height Alignment**: Mathematically rescales the inner garment's vertical reach to match the outer garment hem, eliminating cropped bare-stomach anomalies.

---

## Planning & Sharing

None of these features call Gemini or YouCam. Public links and the calendar need a permanent account. Share images do not.

| Feature | What it does | How it works |
| :--- | :--- | :--- |
| **Share images** | A picture of a Manual Outfit or a try-on for social media, in three designs and two sizes: 9:16 (stories, TikTok) and 4:5 (feed). Every image carries the TheLook logo. | `lib/share-card.ts` works out the layout as plain data, and `lib/share-card-render.ts` draws it on a canvas in the browser. The phone's share menu opens where the browser supports it. Download always works. |
| **Public links** | A read-only page for one Manual Outfit, with an optional expiry. The owner can stop it at any time. | Publishing freezes a copy of the outfit and its picture. Only a SHA-256 hash of the link's random token is stored. Wrong, expired, and stopped links return the same `404`. |
| **Smart replacement** | Ranked alternatives for one garment in Outfit Studio. | The rest of the outfit stays fixed, and every candidate must pass the layering grammar before it is ranked on colour, formality, and other signals. A swap is one undo step. |
| **Outfit calendar** | Plans saved Looks by day with occasion, location, notes, and packing tags. Exports `.ics`. | Dates are plain calendar days, not timestamps. Open-Meteo forecasts appear when the day is within range. |
| **Wardrobe gaps** | The garment types that would open up the most new outfits. | Tries a neutral example of each type with the owned garments and counts the new valid outfits. It suggests types, never products. |

Public links do not follow later edits to the original, and never show try-on renders or body photos. Share images can include a try-on, because they are made on the user's device and never uploaded. TheLook cannot take back an image after it is posted.

---

## Data Models & Storage Schema

```mermaid
erDiagram
    USERS ||--o{ AVATARS : owns
    USERS ||--o{ WARDROBE_ITEMS : owns
    USERS ||--o{ LOOKS : saves
    USERS ||--o{ RENDER_JOBS : executes
    USERS ||--o{ OUTFIT_FEEDBACK : provides

    USERS {
        uuid id PK
        string email
        timestamp created_at
    }

    AVATARS {
        string id PK
        uuid user_id FK
        string storage_path
        boolean is_cutout
        timestamp created_at
    }

    WARDROBE_ITEMS {
        string id PK
        uuid user_id FK
        string title
        string category
        string subcategory
        string layer
        string dominant_color
        string palette
        string fit
        int formality
        jsonb semantics
        timestamp created_at
    }

    RENDER_JOBS {
        string id PK
        uuid user_id FK
        string avatar_id FK
        string render_path
        string look_fingerprint
        string status
        timestamp created_at
    }

    OUTFIT_FEEDBACK {
        string id PK
        uuid user_id FK
        string[] item_ids
        string rating
        timestamp created_at
    }
```

---

## Evaluation Suite & Benchmarks

TheLook maintains a strict deterministic evaluation suite to ensure that grammar constraints, scoring stability, and fallback mechanisms never regress.

### Running Test Harnesses

```bash
# Run the deterministic grammar, semantics, feedback, try-on, and rolling-rack tests
npm --prefix web run test:recommend

# Run 11 golden fixture integration evaluations
npm --prefix web run eval:recommend
```

### Golden Evaluation Results

```
PASS mens-relaxed-layered-casual              (3 looks produced)
PASS mens-polished-work                       (1 look produced)
PASS womens-evening-dress                     (1 look produced)
PASS incomplete-wardrobe                      (0 looks - gracefully rejected)
PASS reject-mid-layer-as-solo-top             (0 looks - correctly blocked)
PASS reject-mutually-exclusive-anchors        (0 looks - conflict resolved)
PASS reject-extreme-formality-gap             (0 looks - rule enforced)
PASS casual-diverse-capsule                   (3 diverse archetypes)
PASS reject-double-collared-shirts            (0 looks - collar clash blocked)
PASS reject-button-up-with-sweatpants         (0 looks - loungewear clash blocked)
PASS prefer-echoed-or-neutral-shoe            (1 look produced - color anchored)

11/11 fixtures passed (100% pass rate)
Coverage: Grammar Rules 100% | Archetype Construction 100% | Fallback Engine 100%
```

---

## Quickstart & Deployment

### Prerequisites
- **Node.js**: `v20.x` or `v22.x`
- **npm** or **pnpm**
- **Supabase Account**: For PostgreSQL, Auth, and Storage buckets
- **Google Gemini API Key**: For multimodal styling and chat
- **Perfect Corp YouCam API Key**: For Cloth-v4 virtual try-on

### 1. Repository Setup

```bash
git clone https://github.com/aposalik/TheLook.git
cd TheLook/web
npm ci
```

### 2. Environment Configuration

Create a local environment configuration file:

```bash
cp .env.local.example .env.local
```

Populate the required secrets:

| Variable | Scope | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public / Client | Hosted Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public / Client | Supabase publishable anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Private / Server | Supabase service role key; use only after server authorization |
| `ADMIN_USER_IDS` / `ADMIN_EMAILS` | Private / Server | Comma-separated control-room allowlist; prefer immutable IDs in production |
| `PERFECTCORP_KEY` | Private / Server | Perfect Corp Cloth-v4 API bearer token |
| `GEMINI_API_KEY` | Private / Server | Google Gemini API key |
| `GEMINI_MODEL` | Private / Server | Defaults to `gemini-2.5-flash` |
| `RATE_LIMIT_HASH_SECRET` | Private / Server | Secret for HMAC hashing client IPs |
| `MOCK` | Private / Server | Set `MOCK=1` for credit-free mock try-on in local development |

### 3. Database & Storage Initialization

Apply the versioned SQL migrations located in `supabase/migrations/`:
1. `20261011231000_foundation.sql` (Tables, RLS policies, and private Storage buckets)
2. `20261023000000_quota.sql` (Atomic quota reservation and render lifecycle procedures)
3. `20261028152000_wardrobe_item_semantics.sql` (Rich garment physical semantics)
4. `20261028154500_outfit_feedback.sql` (User preference and rating feedback persistence)
5. `20261125231500_admin_control_room.sql` (Service-role-only privileged action audit trail)
6. `20261126180000_outfit_studio_persistence.sql` (Studio documents, Manual Outfits, and the private `look-previews` bucket)
7. `20261126191000_manual_look_analysis.sql` (Stored outfit analyses)
8. `20261127011000_manual_gemini_critiques.sql` (Gemini critiques of Manual Outfits)
9. `20261127013000_outfit_learning_events.sql` (Append-only preference signals)
10. `20261127143000_outfit_studio_phase_7_foundations.sql` (Studio templates and planning metadata)
11. `20261226100000_shared_previews.sql` (Private, server-only `shared-previews` bucket)
12. `20261226120000_quota_hardening.sql` (Server-only quota functions, locking, retries, and stale-job expiry)
13. `20261226121000_api_rate_limits.sql` (Hourly request limits for the Gemini and image-fetch routes)
14. `20261226130000_look_shares.sql` (Public links and their per-minute request limit)
15. `20261226140000_planned_outfits.sql` (Outfit calendar)
16. `20261226160000_safe_look_paths.sql` (Rejects unsafe image paths on saved Looks)

Apply all of them **before** deploying the matching app version. The guarded routes return `503` when the rate-limit function or `RATE_LIMIT_HASH_SECRET` is missing.

With Docker running, `supabase start` followed by `supabase test db` runs the RLS, quota, sharing, and calendar tests locally. CI runs the same tests.

See [`ADMIN.md`](ADMIN.md) for control-room access, safety, and production acceptance guidance.

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 5. Deploy to Vercel

The live app runs at [thelook-murex.vercel.app](https://thelook-murex.vercel.app). Vercel is connected to this repository:

- **A merge into `main` goes live by itself** once the build and both CI jobs pass. If one of them fails, the site keeps the version it had. If the job passes on a re-run, that version goes live after all, unless a newer one is live already.
- **Vercel finds the CI jobs by name.** After renaming one in `ci.yml`, change it in the project's Deployment Checks too, or new versions stop going live.
- **New migrations come first.** Apply them to the hosted database before merging, because the merge deploys the code that needs them.
- **Every push to another branch gets a preview.** Previews use the live database and need a Vercel login. Google sign-in doesn't work there, because Supabase only sends people back to the live site or `localhost:3000`.
- **To go back one version**, run `vercel rollback <deployment>`. Merges then stop going live until you run `vercel promote <deployment>`.
- **To deploy by hand**, run `vercel deploy` (preview) or `vercel deploy --prod` from the repository root. This uploads the files on your computer, so check out the latest `main` first. CI results don't count for a hand deploy, so Vercel holds a production one until you run `vercel promote <deployment>`.
- **To skip the wait in an emergency**, run `vercel promote <deployment>` with the version that is waiting.

What the project needs:

- **Project settings**: root directory `web`, framework Next.js, function region `icn1` (Seoul), next to the Supabase database. Change the function region if the database moves.
- **Environment**: set the variables from step 2 for Production and Preview. Use `ADMIN_USER_IDS` instead of `ADMIN_EMAILS`.
- **Try-on**: `MOCK=1` keeps try-on in preview mode. For real renders, add `PERFECTCORP_KEY`, remove `MOCK`, and redeploy.

Vercel rejects function requests and responses over 4.5 MB, so routes that accept or return images must keep them smaller than that.

---

## Repository Structure

```
TheLook/
├── web/
│   ├── app/
│   │   ├── api/
│   │   │   ├── admin/              # Authorized metrics, users, moderation & audited controls
│   │   │   ├── avatar/             # Multi-avatar upload & signed URL resolution
│   │   │   ├── chat/               # Gemini AI Style Assistant with weather context
│   │   │   ├── feedback/           # Outfit ratings & learning feedback loop
│   │   │   ├── looks/              # Saved Looks & public link management
│   │   │   ├── planned-outfits/    # Outfit calendar, forecasts & .ics export
│   │   │   ├── recommend/          # Rolling rack candidate generator
│   │   │   ├── stylist/rerank/     # Gemini Vision Contact Sheet Composer
│   │   │   ├── tryon-look/         # YouCam Cloth-v4 layered try-on orchestrator
│   │   │   ├── wardrobe/           # Wardrobe ingestion & Gemini semantics analysis
│   │   │   └── weather/            # Open-Meteo reverse geocoding & forecast
│   │   ├── admin/                  # TheLook control-room route
│   │   ├── l/[token]/              # Public read-only outfit page
│   │   ├── components/
│   │   │   ├── admin/              # Operational control-room interface
│   │   │   ├── FittingRoom.tsx     # Primary atelier interactive workspace
│   │   │   ├── WearingPanel.tsx    # Layer roles, lock toggles, swap controls
│   │   │   ├── WardrobeCatalog.tsx # Granular categories, gender filters, bulk add
│   │   │   ├── AvatarStage.tsx     # High-res preview & background cutout toggle
│   │   │   └── chat/ChatDrawer.tsx # Conversational styling assistant
│   │   └── layout.tsx
│   ├── lib/
│   │   ├── recommend.ts            # Rolling rack & 15+ physical grammar rules
│   │   ├── collage.ts              # Centered open-front composite engine
│   │   ├── gemini.ts               # Gemini JSON client with deterministic caller fallback
│   │   ├── youcam.ts               # Perfect Corp Cloth-v4 API client
│   │   ├── weather.ts              # Open-Meteo weather client & thermal maps
│   │   ├── storage.ts              # Supabase private storage & signed URLs
│   │   ├── db.ts                   # PostgreSQL queries with RLS safety
│   │   └── quota.ts                # Fingerprinting & atomic quota reservations
│   ├── data/
│   │   ├── catalog.json            # Studio wardrobe reference catalog
│   │   └── recommendation-fixtures.json # Golden evaluation test cases
│   └── package.json
├── supabase/
│   ├── tests/                      # pgTAP tests for RLS, quotas, sharing & calendar
│   └── migrations/                 # PostgreSQL schemas, RLS, & stored procedures
├── _analysis/                      # Mathematical formulation & grammar specs
└── README.md
```

---

## Security, Privacy & Quota Safeguards

- **Row-Level Security (RLS)**: Enforced across all PostgreSQL tables. Users can strictly only read and write their own wardrobe items, avatars, and render jobs.
- **Private Storage**: Avatars and renders are isolated in non-public Supabase storage buckets (`{bucket}/{user_id}/{file_id}.jpg`). Ephemeral signed URLs expire after 60 minutes.
- **Frozen Shares**: Public links serve copies from a bucket that no browser client can read. Every image request checks the link first, so stopping it takes effect on the next request.
- **Zero-Trust Client Boundary**: The client cannot alter render paths, bypass quota counters, or supply forged user IDs.
- **Atomic Quota Reservation**: Every quota function locks one settings row first (`SELECT FOR UPDATE`), so parallel **Show On Me** requests cannot exceed a limit. The functions are executable by the service role only.
- **Retries & Stale Jobs**: Failed renders are refunded and can be retried, up to three failures per day that cost units. Jobs left unfinished for 10 minutes are failed and refunded at the next reservation.
- **Unit Accounting**: Each accepted Cloth-v4 task counts as 2 YouCam units, even if a later step of the render fails. Tasks that YouCam itself reports as failed are not counted, because it returns those units.
- **Render Caching & Fingerprinting**: Every look is identified by a SHA-256 hash of the pipeline version, the photo bytes, and the item IDs and images. Identical requests return the stored render without using quota or calling YouCam.
- **Safe Image Fetching**: Client-supplied image URLs are checked against private and reserved networks at connection time and on every redirect, with limits on size, time, and content type.
- **API Rate Limits**: Every API route requires a signed-in account; `proxy.ts` rejects signed-out and guest requests. Gemini and image-fetch routes are also limited per user and per hashed IP each hour.
- **Client-Side Image Optimization**: Background removal and compression run in WebAssembly/Canvas prior to upload, preventing local storage exhaustion and reducing network egress.

---

## License

This project was built for the **YouCam API Skin AI & eCommerce VTO Hackathon**.  
All rights reserved. Designed and developed with precision by [Abdullah Salik](https://github.com/aposalik).
