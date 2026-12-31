<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme-kit/assets/hero-dark.svg">
  <img src="docs/readme-kit/assets/hero-light.svg" width="100%" alt="Clay Traditions Virtual Pavilion: walk India's clay traditions under a 32 metre terracotta dome in the browser, curated live from one admin">
</picture>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://readme-typing-svg.demolab.com?font=Plus+Jakarta+Sans&weight=600&size=20&duration=2800&pause=900&color=C090F5&center=true&vCenter=true&width=760&lines=Walk+the+clay+traditions+of+India;A+coffered+dome%2C+open+to+the+sky;Ride+to+the+oculus+rim%2C+or+down+the+Sphere+Well;Follow+a+live+docent%2C+or+step+in+with+VR">
    <img src="https://readme-typing-svg.demolab.com?font=Plus+Jakarta+Sans&weight=600&size=20&duration=2800&pause=900&color=762CB1&center=true&vCenter=true&width=760&lines=Walk+the+clay+traditions+of+India;A+coffered+dome%2C+open+to+the+sky;Ride+to+the+oculus+rim%2C+or+down+the+Sphere+Well;Follow+a+live+docent%2C+or+step+in+with+VR" alt="Walk the clay traditions of India. A coffered dome, open to the sky. Ride to the oculus rim, or down the Sphere Well. Follow a live docent, or step in with VR.">
  </picture>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Web-Next.js_16-1E1B2E?style=for-the-badge&labelColor=762CB1" alt="Web: Next.js 16">
  <img src="https://img.shields.io/badge/3D-Three.js_r187-1E1B2E?style=for-the-badge&labelColor=762CB1" alt="3D: Three.js r187">
  <img src="https://img.shields.io/badge/Data-Postgres_17_+_S3-1E1B2E?style=for-the-badge&labelColor=762CB1" alt="Data: Postgres 17 and S3">
  <img src="https://img.shields.io/badge/Host-Vercel_bom1-1E1B2E?style=for-the-badge&labelColor=762CB1" alt="Host: Vercel, Mumbai">
  <a href="https://clay-traditions.vercel.app"><img src="https://img.shields.io/badge/Visit-clay--traditions-1E1B2E?style=for-the-badge&labelColor=CD9200" alt="Visit the pavilion"></a>
  <a href="https://github.com/craftecosystem-ui/virtual-walkthrough-clay/actions/workflows/deploy.yml"><img src="https://github.com/craftecosystem-ui/virtual-walkthrough-clay/actions/workflows/deploy.yml/badge.svg?branch=main" alt="deploy workflow status"></a>
</p>

A real-time 3D pavilion of India's clay traditions that runs in any modern browser, with no install and no
plug-in. It grows the *Clay exhibition layout* drawings into a rotunda: a coffered terracotta dome 32 m across,
open to the sky over a lotus pool, three galleries for Bankura, Molela and Longpi, and a north wing that gathers
eighteen more traditions, most in the Red Room. Visitors walk fifteen spaces in English or any of twenty-two
languages of India, ride up to the oculus rim or down into the Sphere Well, and follow a guided or live tour. It
shares its database, its accounts and Sutradhar, the curators' common office, with the hand block printing museum
and the museum of stone.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme-kit/assets/stats-dark.svg">
  <img src="docs/readme-kit/assets/stats-light.svg" width="100%" alt="At a glance: fifteen spaces, twenty-one clay traditions, a 32 metre dome, twenty-three languages">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme-kit/assets/divider-dark.svg">
  <img src="docs/readme-kit/assets/divider-light.svg" width="100%" alt="">
</picture>

## <img src="docs/readme-kit/assets/icons/sparkles.svg" width="32" align="top" alt="">&nbsp; What it does

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme-kit/assets/cards-dark.svg">
  <img src="docs/readme-kit/assets/cards-light.svg" width="100%" alt="What the pavilion does: walk, traditions, light, rides, tours and curation">
</picture>

| Feature | For | Where it lives | Read more |
|---|---|---|---|
| Walk, minimap, click-to-walk with a way round obstacles, guided tour | visitors | `src/museum/navigation`, `src/museum/tour` | [Pavilion guide](docs/MUSEUM.md#controls-and-url-parameters) |
| The 21 traditions, silent until confirmed | curators | `src/museum/content/crafts.ts`, `content/review.ts` | [Pavilion guide](docs/MUSEUM.md#the-traditions) |
| Rides to the balcony, Sky Rim and Sphere Well | visitors | `src/museum/navigation/perch.ts` | [Pavilion guide](docs/MUSEUM.md#rides-moments-and-the-passport) |
| Time of day by the visitor's own clock and place, monsoon, diyas, path-traced photos | visitors | `src/museum/lighting`, `src/museum/effects` | [Graphics](docs/MUSEUM.md#light-and-graphics) |
| English and the twenty-two languages of the Eighth Schedule | visitors | `src/museum/i18n` | [Languages](docs/MUSEUM.md#languages) |
| Sutradhar, one office for every museum: light, sound, rooms, walks and words | curators | `src/museum/sutradhar`, `src/server/sutradhar.ts` | [Sutradhar](docs/BACKEND.md#sutradhar-the-common-office) |
| Kiln film, moments, the clay passport | visitors | `src/museum/spectacle`, `src/museum/media`, `src/museum/trail` | [Pavilion guide](docs/MUSEUM.md#rides-moments-and-the-passport) |
| Deep zoom and 3D scan import | curators | `src/admin/pipeline`, `src/server/handlers/deepzoom.ts` | [Capture guide](docs/CONTENT_CAPTURE.md) |
| Presence, live docent tours, VR and AR | visitors, staff | `src/museum/live`, `src/museum/xr` | [Live and XR](docs/MUSEUM.md#live-tours-presence-vr-and-ar) |
| Exhibitions, makers, history, trash, activity log | curators | `src/admin`, `src/server/contentStore.ts` | [API](docs/API.md) |
| Heatmaps, tour funnel, errors, CSV | admins | `src/server/handlers/curatorAnalytics.ts` | [Analytics](docs/API.md#analytics) |
| Printable guide, QR labels, maker pages, credits | visitors | `app/guide`, `app/qr`, `app/makers`, `app/credits` | [Pavilion guide](docs/MUSEUM.md#pages-outside-the-3d-view) |

## <img src="docs/readme-kit/assets/icons/workflow.svg" width="32" align="top" alt="">&nbsp; How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme-kit/assets/pipeline-dark.svg">
  <img src="docs/readme-kit/assets/pipeline-light.svg" width="100%" alt="How workshop material reaches a visitor: capture, process, curate, store, visit">
</picture>

One Next.js 16 app serves the landing page, the 3D pavilion, the admin and the API. The pavilion renders with
Three.js r187 through React Three Fiber, loads its content from `/api/content` and falls back to the bundled
`src/museum/config` when the API cannot be reached. Media goes from the browser straight to S3 with presigned
URLs, so a large scan never passes through a function. The museum's own models, surfaces and films come from the same bucket
through CloudFront, and from the site itself when the store does not answer ([infra/cloudfront.md](infra/cloudfront.md)). `src/site.ts` makes this build the clay site, and every per-site
row it reads or writes carries `site = 'clay'`.

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
flowchart TB
  subgraph Visitors
    B["Browser<br/>3D pavilion"]
    H["Headset<br/>WebXR"]
    C["Curator<br/>/admin"]
  end
  subgraph Vercel["Vercel bom1"]
    N["Next.js 16<br/>pages and Route Handlers"]
  end
  PG[("Supabase<br/>Postgres 17")]
  S3[("S3 bucket<br/>media")]
  RT["Supabase<br/>Realtime"]
  HB["Hand block and stone<br/>sister museums"]
  SU["Sutradhar<br/>the common office"]
  B --> N
  H --> N
  C --> N
  N -->|site = clay| PG
  N -->|presigned URLs| S3
  C -->|direct upload| S3
  B -->|scans, textures| S3
  B <-->|presence, docent| RT
  HB -->|own rows| PG
  HB --> S3
  N -->|for staff| SU
  SU --> PG
  classDef accent fill:#762CB1,stroke:#5F1C93,color:#FFFFFF
  classDef gold fill:#FAEECD,stroke:#CD9200,color:#1E1B2E
  class N accent
  class PG,S3,RT,HB,SU gold
```

### Inside the rotunda

The drawings give a drum of about 70 ft with a 15 ft entrance; the build scales the gallery ring to 32 m across
under a dome that rises to 22 m round a 10 m oculus. Visitors start on the forecourt, walk in through the Earth
Room, pass the description wall H, and turn past the inner main wall F into the court.

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
flowchart TD
  FC(["Forecourt<br/>guardian horses"]) --> ER["The Earth Room<br/>annex G"]
  ER --> EW
  subgraph Rotunda["The rotunda, under the dome"]
    EW["Entry Ways E<br/>walls H and F"]
    OC["Oculus Court<br/>lotus pool"]
    GA["Gallery A<br/>Bankura"]
    GB["Gallery B<br/>Molela"]
    GC["Gallery C<br/>Longpi"]
    WH["Wine Hall<br/>hallway D"]
  end
  subgraph North["North wing"]
    PK["Parikrama walk"]
    AT["Clay Atlas"]
    TH["Agni Theatre"]
    RR["The Red Room"]
    HT["The Haat"]
  end
  subgraph Rides["Reached by ride"]
    BA["The Balcony"]
    SR["Sky Rim"]
    SW["The Sphere Well"]
  end
  EW --> OC
  OC --- GA
  GA --- GB
  GB --- GC
  GC --- WH
  WH -->|D notch door| PK
  EW -->|NE notch door| PK
  PK --- AT
  PK --- TH
  PK --- RR
  PK --- HT
  EW -.->|east stair| BA
  EW -.->|east stair| SR
  FC -.->|from the plinth| SW
  classDef accent fill:#762CB1,stroke:#5F1C93,color:#FFFFFF
  classDef gold fill:#FAEECD,stroke:#CD9200,color:#1E1B2E
  class OC accent
  class BA,SR,SW gold
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme-kit/assets/pipeline-tour-dark.svg">
  <img src="docs/readme-kit/assets/pipeline-tour-light.svg" width="100%" alt="The guided tour, Earth to Fire: earth, water, hand, air, fire and the return, twenty-one stops from the forecourt to the Sphere Well">
</picture>

| Graphics tier | Starts on | Shadows | Post-processing | Spotlights | Extras |
|---|---|---|---|---:|---|
| Low | small touch screens | · | · | 6 | 512 px textures |
| Medium | tablets, 4 GB devices, integrated GPUs | 2048 px, soft, the sun only | native MSAA, no composer | 6 | no area lights, analytic water |
| High | discrete GPUs | 4096 px, soft | AO, bloom, SMAA | 12 | mirrored lotus pool |
| Ultra | flagship GPUs | 4096 px, soft | high AO, bloom, SMAA | 14 | mirrored pool, floor reflections, 2048 px textures |

The starting tier comes from `detectInitialTier()`. It never changes during a visit, since a change rebuilds the
canvas and recompiles every shader: below about 32 fps the resolution drops and the costly extras switch off, and
the next visit starts a tier lower. Visitors can change tier from the HUD. The door opens once the shaders seen
from the forecourt are ready; the rest of the museum is prepared in the background (`effects/Precompile.tsx`).

## <img src="docs/readme-kit/assets/icons/layers.svg" width="32" align="top" alt="">&nbsp; Built with

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://skillicons.dev/icons?i=nextjs%2Creact%2Cts%2Cthreejs%2Cnodejs%2Cpostgres%2Csupabase%2Csqlite%2Caws%2Cvercel%2Cgithubactions&theme=dark&perline=11">
    <img src="https://skillicons.dev/icons?i=nextjs%2Creact%2Cts%2Cthreejs%2Cnodejs%2Cpostgres%2Csupabase%2Csqlite%2Caws%2Cvercel%2Cgithubactions&theme=light&perline=11" alt="Next.js, React, TypeScript, Three.js, Node.js, Postgres, Supabase, SQLite, AWS, Vercel, GitHub Actions">
  </picture>
</p>

| Layer | Stack |
|---|---|
| Scene | Three.js r187, React Three Fiber 9, drei 10, postprocessing, three-gpu-pathtracer, three-mesh-bvh, `@react-three/xr` 6 |
| App | Next.js 16 (App Router, Route Handlers), React 19.3, zustand 5, OpenSeadragon 6 |
| Data | `pg` against Supabase Postgres 17, or `node:sqlite` locally; AWS SDK v3 for S3 |
| Capture | glTF Transform 4 and meshoptimizer in Web Workers, DZI tiling in the browser |
| Models | procedural clay models in `src/museum/models`, the workshop team's scans in `public/models/team`, and freely licensed scans from the Cleveland Museum of Art, the Hunt Museum, the Smithsonian, Wikimedia Commons, Sketchfab, Poly Haven and ambientCG in `public/models/sourced`, credited on `/credits` |
| Tooling | Node.js 26, TypeScript 7 for `typecheck` and TypeScript 6 for ESLint and `next build`, ESLint 10, `node:test` via `tsx` |

## <img src="docs/readme-kit/assets/icons/rocket.svg" width="32" align="top" alt="">&nbsp; Quick start

1. Install Node.js 26 and the dependencies.

   ```bash
   npm install
   ```

2. Start the dev server. Nothing needs configuring: SQLite (`.data/museum.sqlite`) and disk media
   (`.data/media`) are created on the first request.

   ```bash
   npm run dev
   ```

3. Open the pages.

   | Address | What |
   |---|---|
   | `http://localhost:3000/` | landing page, spaces and the experience |
   | `http://localhost:3000/gallery` | the pavilion (the `clay-traditions` exhibition) |
   | `http://localhost:3000/gallery?review` | curator review: every tradition's name and caption shows |
   | `http://localhost:3000/admin` | the admin; dev login `admin@museum.local` / `admin12345` |

4. Check a change the way CI will.

   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

Controls: drag to look (**L** for mouse look), **WASD** or arrows to walk, **Shift** to walk briskly, click the
floor to walk there, click a piece for its details, **E** for the nearest item, **M** map, **T** time of day,
**P** photo mode, **H** help.

> [!CAUTION]
> Never set `USE_REMOTE=1` for everyday work: it points the dev server at the production database and bucket,
> which two other museums share.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme-kit/assets/divider-dark.svg">
  <img src="docs/readme-kit/assets/divider-light.svg" width="100%" alt="">
</picture>

## <img src="docs/readme-kit/assets/icons/building-2.svg" width="32" align="top" alt="">&nbsp; Three museums, one database

This app, the hand block printing museum
([`virtual-walkthrough`](https://github.com/craftecosystem-ui/virtual-walkthrough)) and the museum of stone
([`virtual-walkthrough-stone`](https://github.com/craftecosystem-ui/virtual-walkthrough-stone)) are three Vercel
projects on one Supabase database and one S3 bucket. `src/site.ts` says which museum a build is.

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
flowchart LR
  CL["Clay pavilion<br/>SITE.id = clay"]
  HB["Hand block museum<br/>SITE.id = hand-block"]
  ST["Museum of stone<br/>SITE.id = stone"]
  subgraph PG["One Postgres database"]
    direction TB
    PS["Per site<br/>exhibitions, makers, media,<br/>prints, comments, analytics,<br/>errors, activity log"]
    SH["Shared<br/>users, sessions,<br/>access list, migrations"]
  end
  CL -->|own rows only| PS
  HB -->|own rows only| PS
  ST -->|own rows only| PS
  CL --> SH
  HB --> SH
  ST --> SH
  classDef accent fill:#762CB1,stroke:#5F1C93,color:#FFFFFF
  classDef gold fill:#FAEECD,stroke:#CD9200,color:#1E1B2E
  class CL accent
  class HB,ST gold
```

| Rule | Why |
|---|---|
| An applied migration is never edited, and the older two museums carry the same files; stone adds two for its Bazaar | the runner pins each applied file by sha256 and refuses to start on a changed file |
| Every migration is additive, with constant defaults | the other apps' deployed code keeps running against the new schema |
| `MASTER_ADMIN_EMAILS` and `ADMIN_*` match in all deployments; `LIVE_TOKEN_SECRET` and `S3_PREFIX` match here and in the hand block museum | otherwise each cold start re-syncs masters and revokes the other apps' admin sessions |
| `NEXT_PUBLIC_LIVE_ROOM` differs, or is left unset | each app falls back to its own room, `clay-pavilion` here |
| Meta keys this app owns start with `clay:` | seeding one site never counts as seeding another |
| Sutradhar is forwarded from `/sutradhar` on each site | staff of every museum work in one place; with nothing set there, the pavilion is as it was made |
| Deploy hand-block first | this app refuses to start until `sites_aware:hand-block` is recorded |

The full contract and env vars are in [docs/BACKEND.md](docs/BACKEND.md#three-museums-one-database).

## <img src="docs/readme-kit/assets/icons/shield-check.svg" width="32" align="top" alt="">&nbsp; Roles and security

| Role | Admin pages | Can |
|---|---|---|
| visitor | none | favourites, guestbook and comments |
| curator | Home, Checklist, Activity, Content, Exhibitions, Makers, Media, Capture tools, Visitor prints | edit content, makers and the tour; upload media; moderate visitor pieces |
| admin | + Comments, Analytics, Errors, Users | + reset content, moderate comments, manual roles, analytics retention |
| master | Users & access | + the access list; set by `MASTER_ADMIN_EMAILS` |

| Control | How |
|---|---|
| Passwords and sessions | scrypt; 32-byte tokens stored as SHA-256 hashes; 30-day `HttpOnly`, `SameSite=Lax` cookie |
| Google sign-in | ID token checked against Google's JWKS with `jose`, `aud` pinned to `GOOGLE_CLIENT_ID` |
| Access list | elevates verified (Google) addresses only; recomputed on every sign-in and change |
| Requests | every admin route checks its role server-side; foreign `Origin` refused on writes |
| Database | TLS verified against the bundled Supabase root; RLS on with no policies, so the anon key reads nothing |
| Uploads | extension allow-list, 500 MB cap, random names, `nosniff`, no HTML or SVG; admin media URLs checked before rendering |
| Live tours | every docent message signed with ECDSA P-256 and bound to an HMAC token from the server |
| Analytics | a random session id from Web Crypto; no IP, user agent or account stored |

## <img src="docs/readme-kit/assets/icons/git-branch.svg" width="32" align="top" alt="">&nbsp; CI and deploy

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
flowchart TB
  P([Push to main]) --> V["Verify<br/>typecheck, lint, unit tests"]
  P --> E["Opening screen<br/>six languages"]
  V --> M["Migrate<br/>schema only"]
  E --> M
  M --> D["Deploy<br/>prebuilt, production"]
  D --> S{"Smoke test<br/>db = postgres?"}
  S -->|yes| L([Live])
  S -->|no| F["Fail the run"]
  PR([Pull request]) --> V
  PR --> E
  V --> PV["Preview deploy<br/>URL commented"]
  classDef accent fill:#762CB1,stroke:#5F1C93,color:#FFFFFF
  class D accent
```

| Workflow | Runs on | Does |
|---|---|---|
| `deploy.yml` | push to `main`, pull requests, dispatch | typecheck, lint and unit tests; on `main`, a look whether the opening screen rests and opens at the first click, production migrations with the `DATABASE_URL` secret, a prebuilt Vercel deploy (`vercel pull`, `vercel build --prod`, `vercel deploy --prebuilt --prod`) and a smoke test; a preview deploy per pull request. Pushes that change only Markdown, `docs/` or the README check skip it, and `ignoreCommand` in `vercel.json` stops Vercel's own Git builds. |
| `ci.yml` | pull requests, dispatch | unit tests again against a Postgres 17 service, so the query-count tests check real SQL; the opening screen in six languages (`entry.yml`); visual regression once baselines are committed in `tests/visual/baseline` |
| `check.yml` | branches `check/…` | types, lint and tests, and on a Mac with a graphics chip whether the picture holds still, beside `main` |
| `fit.yml` | branches `fit/…` | the loading screen in every window size and language |
| `readme-check.yml` | README, `docs/` or kit changes | kit assets match `kit.json`, SVG safety rules, xmllint, image budgets, every mermaid block renders on github.com, preview PNGs |

## <img src="docs/readme-kit/assets/icons/book-open.svg" width="32" align="top" alt="">&nbsp; Documentation

| Question | Read |
|---|---|
| How is the rotunda built, and how do I place a piece or change the light? | [docs/MUSEUM.md](docs/MUSEUM.md) |
| How do the backend, admin, sign-in and deploy work? | [docs/BACKEND.md](docs/BACKEND.md) |
| What does each endpoint take and return? | [docs/API.md](docs/API.md) |
| How do we photograph reliefs and scan pots? | [docs/CONTENT_CAPTURE.md](docs/CONTENT_CAPTURE.md) |
| What material is the workshop still to send? | [docs/CONTENT_STILL_NEEDED.md](docs/CONTENT_STILL_NEEDED.md) |
| How is Vercel, Supabase or S3 set up? | [infra/deploy-vercel.md](infra/deploy-vercel.md), [infra/setup-supabase.md](infra/setup-supabase.md), [infra/setup-s3.sh](infra/setup-s3.sh) |
| How do visual baselines work? | [tests/visual/README.md](tests/visual/README.md) |
| How is this README built? | [docs/readme-kit/README_STYLE.md](docs/readme-kit/README_STYLE.md) |

## <img src="docs/readme-kit/assets/icons/activity.svg" width="32" align="top" alt="">&nbsp; Status

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme-kit/assets/timeline-dark.svg">
  <img src="docs/readme-kit/assets/timeline-light.svg" width="100%" alt="The pavilion so far: forked from the hand block museum on 31 October, raised into a domed rotunda on 1 November, every room finished on 2 November, the workshop's sixteen pieces on 20 November, twenty-two languages and the visitor's own sun on 24 December, Sutradhar on 25 December, the workshop's confirmation next">
</picture>

Production is [clay-traditions.vercel.app](https://clay-traditions.vercel.app), deployed from `main` by
`deploy.yml`. The workshop team's sixteen pieces stand on the podiums with their captions, Gallery C shows a
photographed Longpi kettle and a scanned Longpi teapot, and the Wine Hall holds 65 credited scans of clay from
elsewhere. Every other piece of the traditions is still a stand-in: titles name the form ("Water Pot — Study"),
never a tradition, and the twenty-one traditions' names, places and captions stay silent until the workshop
confirms the list. The twenty-two languages beside
English are drafts that no fluent reader has gone through yet, and the pavilion says so. The list of what is still to come is in [docs/CONTENT_STILL_NEEDED.md](docs/CONTENT_STILL_NEEDED.md).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme-kit/assets/footer-dark.svg">
  <img src="docs/readme-kit/assets/footer-light.svg" width="100%" alt="Made for the people who make things by hand. DC Handicrafts, IIT Kharagpur, Clay Traditions.">
</picture>
