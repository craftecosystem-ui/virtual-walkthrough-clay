<picture>
  <source media="(prefers-color-scheme: dark)" srcset="readme-kit/assets/divider-dark.svg">
  <img src="readme-kit/assets/divider-light.svg" width="100%" alt="">
</picture>

# <img src="readme-kit/assets/icons/map.svg" width="32" align="top" alt="">&nbsp; Pavilion guide

How the clay rotunda is built and how to change it: the spaces, the traditions, the content config, frames,
light, rides, moments, live tours and XR. Everything a curator can change at runtime is also in the admin; this
guide is for the code and the bundled defaults in `src/museum/config`.

| Section | What it covers |
|---|---|
| [Controls and URL parameters](#controls-and-url-parameters) | keys, mouse, touch and the query switches |
| [Pages outside the 3D view](#pages-outside-the-3d-view) | landing, guide, QR labels, maker pages, credits |
| [The building](#the-building) | the drawings, the spaces, coordinates and dimensions |
| [The traditions](#the-traditions) | the twenty-one records, where their pieces stand, curator review |
| [Project structure](#project-structure) | where each part of the scene lives |
| [Content](#content) | hung works, podium pieces, surfaces and scans |
| [Automatic frames](#automatic-frames) | how a frame is sized from the image |
| [Languages](#languages) | the one list, where the words are, how one is changed |
| [Light and graphics](#light-and-graphics) | time of day, weather, diyas, path tracing, tiers, start-up, the pieces' light |
| [Rides, moments and the passport](#rides-moments-and-the-passport) | perches, the kiln film, cues, stamps |
| [Live tours, presence, VR and AR](#live-tours-presence-vr-and-ar) | the social and immersive layer |
| [Validation scripts](#validation-scripts) | screenshots, interaction, load profile, visual regression |
| [Packages held back](#packages-held-back) | what is not at its newest release, and why |
| [Design assumptions](#design-assumptions) | what the drawings leave open |
| [Looks that stay as they are](#looks-that-stay-as-they-are) | differences from the code's colours that are approved |

## Controls and URL parameters

| Input | Action |
|---|---|
| Drag, or **L** for mouse-look, without a mark in the middle | look around |
| **W A S D**, **↑ ↓** | walk; **← →** turn; **Page Up / Page Down** look up and down (on a guided tour: previous and next stop); **Shift** walks briskly |
| Click the floor | walk there |
| Click a piece, panel or work | open its details |
| **E**, or **Enter** when nothing has the focus | the nearest item, a stamp post, or a ride's door |
| **M**, **H**, **T**, **P** | map, help, cycle the time of day, photo mode |
| **Space**, **]** | pause the guided tour, next stop |
| **Esc** | close help, then the item panel, then the tour; on a ride, come down |
| Touch | on-screen joystick, drag to look, tap a room on the map to travel |

| Parameter | Effect |
|---|---|
| `?quality=low\|medium\|high\|ultra\|auto` | force a graphics tier (also in the HUD) |
| `?autostart` | skip *Enter* once loading completes; `&tour` starts the guided tour |
| `?static` | ignore the backend: bundled content, social features hidden |
| `?lang=hi`, `ta`, `ur` ... | opens the pavilion and its pages in that language; the codes are in `src/museum/i18n/languages.ts` |
| `?review` | curator review: every tradition's name, place and caption shows (this site only). Framed by Sutradhar it also shows the pavilion beside its forms |
| `?preview=<token>` | drafts from Sutradhar, for whoever holds a signed link ([BACKEND.md](BACKEND.md#sutradhar-the-common-office)) |
| `?noarrival` | skip the arrival flight (also skipped with `?autostart`, `?tour`, or after the first visit of the session) |
| `?perch=0` | no rides for this session |
| `?spectacle=off` | the Lite form of every moment: no shafts, motes, halos, mirror, smoke or grade |
| `?reducedMotion` | the Still form: no camera moves, spins, flicker or particles |
| `?nolive`, `?noanalytics` | no presence or live tours; no analytics events |
| `?renderer=webgpu` | experimental WebGPURenderer when `navigator.gpu` exists; falls back to WebGL |
| `?probes` | experimental per-zone irradiance probes, Medium and up |
| `?debug` | dev only: FPS and GPU stats, collision shapes, coordinates |
| `?quality=high&fx=0&shadows=0&area=0&ao=0&dpr=1` | dev only: profiling overrides |

Old links that put these parameters on `/` are redirected to `/gallery` with them.

## Pages outside the 3D view

| Address | What |
|---|---|
| `/` | landing page: real frames of the pavilion and a hero film (`scripts/capture-landing.mjs`), the fifteen spaces, the experience |
| `/gallery`, `/gallery/<slug>` | the pavilion, default exhibition (`clay-traditions`) or another published one; `/e/<slug>` redirects |
| `/gallery#<kind>=<id>` | deep link to an artwork, object, exhibit, infographic, video or zone, such as `#zone=ring-b` or `#object=team-silent-sentinel` |
| `/guide?lang=` | the accessible, printable text guide, space by space |
| `/qr/<kind>/<id>` | a printable QR label that links a physical piece to its place in the pavilion |
| `/makers/<id>` | a maker's server-rendered profile (hidden while the profile is a stand-in) |
| `/credits` | every sourced model and material, with its author, source and licence |
| `/admin` | the admin (see [BACKEND.md](BACKEND.md)) |
| `/sutradhar` | the common office of all the museums, for staff |

## The building

The *Clay exhibition layout* drawings (sectional plan, top 3D view, elevation, front entrance spawn point) label
the drum "Dia 70 ft (approx)", the entrance G "15 ft", the elevation "Height 20 ft, duplex" and the podiums
"12 in × 12 in at 4 ft". The build keeps their organisation and grows them into a rotunda. Scale is
**1 unit = 1 metre**; axes are +x east, +y up, **−z north**. The drawing's annex points east; the app turns it a
quarter so the entrance faces +z and the visitor walks in facing north. Plan angles are measured from +x towards +z
(`polar(r, aDeg)` in `config/museum.ts`).

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
flowchart TB
  subgraph NW["North wing · crescent rooms off the Parikrama"]
    direction LR
    AT["Clay Atlas"]
    TH["Agni Theatre"]
    RR["The Red Room"]
    HT["The Haat"]
  end
  PK["Parikrama walk<br/>open to the sky"]
  subgraph RO["The rotunda · dome 32 m across"]
    direction LR
    GC["Gallery C<br/>Longpi"]
    GB["Gallery B<br/>Molela"]
    GA["Gallery A<br/>Bankura"]
    OC["Oculus Court<br/>lotus pool"]
    WH["Wine Hall<br/>hallway D"]
    EW["Entry Ways E<br/>walls H and F"]
  end
  ER["The Earth Room<br/>annex G"]
  FC(["Forecourt"])
  SW["The Sphere Well<br/>sunk in the plinth"]
  NW --- PK
  PK --- RO
  RO --- ER
  ER --- FC
  FC -.- SW
  classDef accent fill:#762CB1,stroke:#5F1C93,color:#FFFFFF
  classDef gold fill:#FAEECD,stroke:#CD9200,color:#1E1B2E
  class OC accent
  class SW gold
```

| Space | Zone id | What is there |
|---|---|---|
| Entrance Forecourt | `entrance-court` | the spawn point 29 m outside the door, facing in; two tall Ayyanar guardian horses flanking the approach; the landscape plinth (33.8 m radius) and the paved forecourt |
| The Earth Room | `annex` | annex G, 30 ft clear: eroded clay formations, curved shelves of everyday pots and a round table under a round roof light |
| Entry Ways | `entry-e` | the ambulatory either side of the annex mouth, the E arches and the corridor between H and F: the title wall, the 25 m lippan relief of mud and mirror, the strata |
| Oculus Court | `inner` | the pool and the red lotus under the 10 m oculus, the brass floor ring, the niche figure on F's court face |
| Gallery A | `ring-a` | Bankura terracotta: four podiums against the red wall with the workshop's figures, and The Herd on a three-step plinth: the workshop's Bankura horse (1.6 m) on the top step, its horse figurine on the front step and six modelled horses between; the same Bankura horse life-size (2.2 m) on a floor plinth beside it |
| Gallery B | `ring-b` | Molela plaques: six podiums with the workshop's plaques, tile and bowl on slotted stands, plaques in the five niches of the white wall, a maker's table with a plaque in progress |
| Gallery C | `ring-c` | Longpi pottery: four podiums with the workshop's black elephant and Ganeshas; the black ware island under one cool beam, with a scanned Longpi teapot among its studies; a photograph of a Longpi kettle on the curved wall |
| Wine Hall | `hallway-d` | *Clay Elsewhere*: 65 credited museum scans of clay (and, for comparison, stone, wood, ivory and plaster) from other places and times, on seven stepped plinths W1–W7 grouped by theme (East Asia, glazes of America and Europe, the ancient Mediterranean, horses and riders, prehistoric Europe, figures and faces, reliefs and shrines), a low plinth of great storage jars, two pedestals and a stele plinth, and a relief on the end wall |
| Parikrama Walk, west and east | `parikrama-west`, `parikrama-east` | the serpentine walk between red walls, sunken gardens and courtyards, one tradition's piece in each niche |
| Clay Atlas | `atlas` | the map of India, the constellation of tradition vessels, the partners' panel |
| Agni Theatre | `theatre` | the kiln film on a curved screen under a brick vault; a Kumartuli figure in progress and five Majuli masks in the lobby |
| Kothi, the Red Room | `library` | the survey: five regional bays on red shelves round an Andro coil pot cut open under a disc of sky |
| The Haat | `shop` | pieces on shelves and tables under clay lanterns |
| The Balcony | `duplex` | the duplex ring at 4.6 m round A, B and C, with the upper register of niches and reliefs; reached by ride |
| Sky Rim | `sky-rim` | the deck round the oculus collar, 20 m above the lotus; reached by ride |
| The Sphere Well | `sphere-well` | a round red room 8 m under the plinth, a spiral stair round a hanging clay sphere; reached by ride |

| Element | Size | Source |
|---|---|---|
| Gallery ring | interior face 16.0 m radius (Ø 105 ft, 1.5 × the drawing's 70 ft) | `MUSEUM.drum.ringR` |
| Lobe round the annex | interior face 21.75 m (the ring ÷ 0.735, the drawing's ratio) | `MUSEUM.drum.r` |
| Drum | parapet 10 m, ambulatory clear 9 m | `MUSEUM.pavilion` |
| Dome | springs at 9 m, rises 12 m, collar top 22.2 m; 5 rings of 28 coffers, 24 ribs | `MUSEUM.dome` |
| Oculus | 5 m radius, three stepped terraces, a light well above | `MUSEUM.dome.terraces`, `MUSEUM.oculus` |
| Annex G | 30 ft clear, door 3.6 m × 6 m, end face at z 34.5 | `MUSEUM.annex` |
| Description wall H | on the ring circle between the E arches, 9 m | `MUSEUM.descriptionWall` |
| Inner main wall F | r 12.1 m, 30° to 150°, 7 m, eight piers and a lit niche | `MUSEUM.innerMainWall` |
| Podiums | 12 in × 12 in × 4 ft, 14 on a 15.1 m circle (4 in A, 6 in B, 4 in C) | `MUSEUM.podium` |
| Balcony | walking level 4.6 m, half the clear height (the drawing's band) | `MUSEUM.balcony` |
| North wing | crescent rooms between r 23.35 and 33.25, the Parikrama from −136° to 35° | `config/satellites.ts` |

Every derived coordinate (`KEY`, `ARCH`, walls, zones, surfaces, podium slots) is computed in
`src/museum/config/layout.ts` and `config/satellites.ts`, never typed by hand; `tests/unit/grand-literals.test.ts`
holds scene positions to expressions of those constants.

## The traditions

`src/museum/content/crafts.ts` holds twenty-one records. A, B and C are the drawing's three deep dives; the other
eighteen are a survey, gathered mostly in the Red Room's five regional bays.

| Bay | Traditions |
|---|---|
| East | Bankura terracotta (Gallery A), Kumartuli clay images, Bishnupur temple terracotta, Odisha terracotta |
| West | Molela clay plaques (Gallery B), Khavda pottery, Lippan mud-mirror work, Pokaran pottery, Jaipur blue pottery |
| North-East | Longpi pottery (Gallery C), Asharikandi terracotta, Andro pottery, Majuli masks |
| North | Khurja pottery, Chinhat pottery, Nizamabad black pottery, Gorakhpur terracotta, studio pottery |
| South | Manamadurai pottery, Ayyanar horses, Villianur terracotta |

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
flowchart LR
  R["Craft record<br/>placeholder"] --> Q{"CRAFTS_CONFIRMED<br/>or ?review"}
  Q -->|no| S["Visitor sees<br/>form title and region"]
  Q -->|yes| V["Name, place<br/>and caption show"]
  S --> P["Map pins<br/>never drawn"]
  classDef accent fill:#762CB1,stroke:#5F1C93,color:#FFFFFF
  class Q accent
```

Every record and every piece is a placeholder until the workshop confirms it. Visitors see a descriptive form
title ("Coil-built Pot, Cut Open — Study") and the region bay headers; names, places and captions appear only
with `?review` (this site only) or once `CRAFTS_CONFIRMED` in `content/review.ts` is set. Map pins are never drawn
for these records. Scans of objects from elsewhere (the Wine Hall) carry their own museum's credit and are never
given an Indian tradition's name. The one exception is a scan of a tradition's own work: the Longpi teapot on Gallery
C's island (`props.of: 'longpi'`) is named as Longpi pottery, which Gallery C names already, and its label
carries the scan's credit.

Where the pieces stand is set in `config/grandObjects/crafts.ts`: the guardian horses on the forecourt, the
Herd and the islands of A, B and C, 24 pieces and 12 Bishnupur-style relief panels in the upper register, the
niche figure on F, the lippan wall, the Wine Hall plinths, a piece per tradition in the Parikrama niches, the
theatre lobby, the Red Room's bays and the Earth Room's table.

## Project structure

```
src/site.ts      which museum this build is (SITE.id = 'clay')
src/museum/
  config/        all content and constants: museum (dimensions), layout (walls, zones, surfaces, podiums),
                 satellites (north wing, Sphere Well, east stair), artworks, objects, grandObjects/,
                 spectacleObjects/, infographics, amenities, lighting, quality, tour, plan, videos
  content/       crafts (the 21 records), review (curator review), artisans, exhibition, loader
  architecture/  drum, dome and oculus, arches, balcony, Parikrama, crescent rooms, Red Room, Sphere Well, landscape
  models/        procedural clay models (vessels, horses, plaques, lotus, sphere, kiln, masks) and sourced GLBs
  lighting/      sun and sky, track lights, spot pool, atmosphere (shafts, motes), diyas, monsoon weather
  materials/     procedural PBR, triplanar clay, lime bands, water and planar mirror
  spectacle/     cues, moments, music, the Full, Lite and Still forms
  media/         the kiln film, video screens, soundscape and spatial audio
  navigation/    visitor controller, collision, perches (rides), arrival flight, zone culling
  tour/          guided tour engine and pathing          trail/   the clay passport and its stamps
  live/          presence, docent tours, chat            xr/      VR rig, AR view
  studio/        the potter's wheel (taken down for now) staff/   in-museum tools for curators
  ui/            entry screen, HUD, info panel, minimap, help, light and weather, photo mode
  i18n/          English and twenty-two more languages   a11y/    accessibility layer and settings
  sutradhar/     what curators set for all the museums   office.ts  where Sutradhar is on this site
  share/         deep links and QR codes                 pwa/     service worker
  api/ analytics/ effects/ exhibits/ state/              backend client, tracker, post FX, frames, stores
app/             Next.js pages: landing, gallery, guide, qr, makers, credits, admin, api/**/route.ts, media
src/admin/       the admin client app (the same code as the hand block museum's, but for a few files)
src/server/      backend: database, storage, auth, content store, handlers
public/          artworks, models (cc0, sourced), textures, audio, brand, landing frames
```

## Content

### Hung works

The hang is a few large frames; the walls belong to the objects. `ARTWORKS` in `src/museum/config/artworks.ts`
builds each stand-in with `work()`:

```ts
work('c', 'clay-c-02', ['Bowl — Study', 'कटोरा — अध्ययन', 'বাটি — চর্চা'], { surface: 'c-south-1', at: midAt('c-south-1'), centerHeight: 1.75 }, {
  maxWidth: 1.4, maxHeight: 1.8, frame: 'dark-wood', alt: '…', altHi: '…', altBn: '…',
})
```

Every surface is a straight run cut from the curved walls as facets, so `at` is metres along the run from its
start (the admin calls it "metres along wall"). `atAngle(surface, aDeg)` gives the `at` where a plan angle meets a
surface and `midAt(surface)` its middle. `centerHeight` defaults to 1.6 m; `physicalWidth` (metres) hangs a work at
true size. To replace a stand-in, drop the photograph in under the same name (`public/artworks/clay-*.jpg`) or set
`image:`, fill in the real metadata and set `placeholder: false` (in the admin: untick *Needs content from the
workshop*).

> [!WARNING]
> `scripts/generate-placeholders.mjs` draws the studies in headless Chrome and never overwrites a file without
> `FORCE=1`, so photographs dropped in under the same names are safe from a re-run.

| Surfaces | Wall |
|---|---|
| `a-outer-1` to `a-outer-3`, `b-outer-1` to `b-outer-4`, `c-outer-1`, `c-outer-2` | the gallery ring wall behind the podiums |
| `c-south-1` to `c-south-3` | Gallery C's south flank, inside the hallway wall |
| `d-hallway-1` to `d-hallway-6`, `d-inner-1` to `d-inner-3` | the Wine Hall: the lobe wall and the hallway wall |
| `e-north-1` to `e-north-3`, `e-south-1` to `e-south-3` | the entry ways, either side of the annex mouth |
| `h-east`, `h-description`, `h-west`, `h-inner-1` to `h-inner-4` | the description wall H; the title sits on `h-description` |
| `f-outer-1` to `f-outer-5`, `f-inner-1`, `f-inner-2`, `f-inner-main`, `f-inner-3`, `f-inner-4` | the inner main wall F, corridor and court faces |
| `g-east`, `g-west`, `g-facade-east`, `g-facade-west` | the annex walls and the entrance front |
| `th-screen` | the Agni Theatre's curved screen |

### Podium pieces and scene objects

The podiums hold the workshop team's own pieces: `TEAM_PIECES` in `config/objects.ts` gives each one a slot
(`pod-a-1` to `pod-c-4`, or the Herd's front step), its GLB in `public/models/team/`, its display height and a
description of what can be seen; it stands on the podium top facing the court, flat pieces upright in a slotted
brass stand (`props.stand: 'slot'`). `node scripts/import-team-models.mjs <dir of GLBs> --verify` writes the GLBs:
every triangle and every texture byte kept, the geometry quantised and meshopt-compressed, each orientated, sized
and checked against its source in side-by-side renders. Two of them came with 4096 px pictures and 20 MB each;
`node scripts/pack-large-pieces.mjs` packs those pictures closer (JPEG 97, 95 for roughness, the normal map without
any loss), with no visible difference as near as 5 cm. `node scripts/low-team-models.mjs` writes the files for Low
(`public/models/team/low/`, pictures of 512 px without any loss, named by `models/teamFile.ts`); run it after a piece
has changed, and `node scripts/deploy/files.mjs send` after that. How the pieces come to the visitor: *Models before entry* below
(`models/teamPiece.tsx`). A live museum gets them through
`scripts/sync-team-models.mjs`, which also removes the stand-ins they replaced (`TEAM_REPLACES`). The other
pieces, islands and furniture live in `config/grandObjects/` and `config/spectacleObjects/`.

To show a scan instead, set the object's `model` to a GLB; the procedural `kind` stays as the loading and error
fallback. Scans from a phone go through the admin's *3D scan import*: see [CONTENT_CAPTURE.md](CONTENT_CAPTURE.md).
On Low the labelled works nearest to the visitor are shown with their full file, up to 250,000 triangles more than the light files need
(`src/museum/models/copiesFile.ts`, `nearestWhole`); a work too heavy for what is left is passed over. Ten seconds after one has walked away the
full file is let go, from the graphics chip and from the page, and read again from the browser's cache on coming back (`sourcedModel.tsx`,
`letGoOfModel` in `GLTFModel.tsx`). Measured on a Radeon at 1920 x 1080: 0 to 3 ms a frame more in the west passage (once 4.4), the page 240 to
415 MB larger while walking, no growth from lap to lap, 70 to 100 MB more once the browser has tidied up.

A scan textured in islands too small for the simplifier tears when it is clustered. `node scripts/paint-light-model.mjs <slug> <triangles>` makes its
light file another way: the skin is closed, the picture's colour goes into the vertices. Used for `hm-medieval-storage-jar` and
`sf-gupta-relief-fragment`; run it after `optimize-sourced.mjs`, then `model-sizes.mjs` and `node scripts/deploy/files.mjs list`. The tall jar's full file (194,592 triangles) does not fit
beside its neighbours on Low, so its light file is what one sees there: smoother and a little paler.

Freely licensed models from elsewhere go through `node scripts/optimize-sourced.mjs`, which writes LOD0 and LOD1
GLBs into `public/models/sourced`, `CREDITS.json` and `config/sourcedRegistry.generated.ts`, and fails above 90 MB
in all or 4 MB a file (5 MB for trees); `scripts/verify-sourced.mjs` checks the budgets. Each entry of
`scripts/sourced-models.json` names its original under a staging folder (`--src`), by source: `wikimedia/`,
`smithsonian/`, `cleveland/`, `zenodo/` (the Hunt Museum's scans), `sketchfab/`, `polyhaven/`; the folder's
`MANIFEST.json` gives each one's licence, author and source. The originals are not kept: a model already built
is reused when its original is absent. `drop` (attributes removed before welding) rescues a scan written with
its own vertices for every triangle; `budget` with a `capNote` declares a scan the simplifier cannot reduce.
Sketchfab downloads need an account's API token (`SKETCHFAB_API_TOKEN` in `.env.local`, never committed);
only CC0, CC BY 4.0 and public-domain models are accepted.

The scans reach a live museum through `scripts/sync-clay-elsewhere.mjs` (the Wine Hall's plinths and scans and
the teapot; it retires the kettle study the teapot replaced), and Gallery C's photograph through
`scripts/sync-artwork-photos.mjs`. Both change only what is still exactly as it was bundled before, with
stamps, and run again as no-ops.

### Deep zoom

Admin → *Capture tools* → *Deep zoom* tiles a large photograph into a DZI pyramid in the browser and sets the
artwork's `deepZoom`. Visitors open it with **Examine closely** or a double-click: OpenSeadragon with zoom, pan,
full screen, keyboard and a centimetre scale bar when `physicalWidth` is set.

## Automatic frames

`exhibits/Artwork.tsx` and `exhibits/frameMath.ts` size every frame from the image itself.

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
flowchart TB
  I["Image loads<br/>pixel width, height"] --> F{"physicalWidth<br/>set?"}
  F -->|yes| P["Size 1:1<br/>from metres"]
  F -->|no| T["Fit inside<br/>max size minus borders"]
  P --> M["Mat and frame<br/>around the image"]
  T --> M
  M --> G["Moulding, mat board,<br/>recessed image plane"]
  G --> L["Spotlight cone<br/>and wall label"]
  classDef accent fill:#762CB1,stroke:#5F1C93,color:#FFFFFF
  class M accent
```

The aspect ratio is never changed. A missing image renders an intentional *Image unavailable* card instead of
breaking the scene. Frame styles in `config/frames.ts`: `frameless`, `textile-panel`, `thin-black`, `white`,
`natural-wood`, `dark-wood`, `brass-slim`, `float-walnut`.

## Languages

`src/museum/i18n/languages.ts` is the one list: English and the twenty-two languages of the Eighth Schedule. Everything reads it, the
admin too. A visitor meets only those with `shown: true`; today that is all of them. Urdu, Kashmiri and Sindhi run from right to
left; the building, the plan and the sun's day stay as they are.

The words are written in English first (`en.ts`, `more/`, and the config for works and rooms). Each other language lies in `words/<language>.json`;
`made-from/` keeps the English each text was made from, so a text whose English has changed is found. `node scripts/words/take-in.mjs`
takes in new words and refuses a text with a fault; `node scripts/words/loose.mjs` finds words typed straight into a page. The letters are served
from here and fetched only for the language chosen. Reading aloud uses the device's own voice for the language; without one the captions stay as long as they take to read.

All twenty-two are drafts (`draft: true`) until a fluent reader has gone through them, and the pavilion says so.

## Light and graphics

| Feature | Where | How it works |
|---|---|---|
| Time of day | HUD, **T**, *Light and weather* | Morning, Midday, Golden hour, Dusk, Night (`config/lighting.ts`). The circle of daylight from the oculus moves across the court and the lotus opens with the sun. The sun, the dial and the hour lines in the court's floor follow the visitor's own clock and place (`lighting/place.ts`): guessed from the time zone, or, after *Use my location*, the device's position rounded to 0.1°, kept on the device, sent nowhere, forgotten with one press. `scripts/sun-places.mjs` takes pictures of five places. |
| Weather | *Light and weather* | monsoon rain (`lighting/weather`): the sky closes, the water rings and floors get wet, with at most one slow brightening in twenty seconds, none with reduced motion. It passes by itself |
| Diyas | `config/diyas.ts`, `lighting/diyas` | oil lamps lit at dusk |
| Track light | `LIGHTING.track` | 3000 K, partly adapted towards neutral, as the drawings' "warm white to neutral" asks |
| Ray-traced photos | photo mode, `effects/PathTracer.tsx` | **Not offered since 31 December 2026** (`OFFERED` in `effects/rayTraceStore.ts`): it cost a strong card under Windows and Chrome on a Mac their graphics. As built: hold still and the view is progressively path-traced with three-gpu-pathtracer; the BVH builds in a worker from the zones shown; any failure falls back to raster. Photo mode also offers framed views (the dome's eye, the herd, the Red Room). |
| Arrival flight | `navigation/ArrivalFlight.tsx` | *The wheel turns*: high over the oculus, round the crescent roofs, down to the annex door; 13 s on Medium and up, 8 s on Low, three held views for reduced motion; first entry of a session only, skippable |
| WebGPU | `?renderer=webgpu`, `utils/renderer.ts` | experimental; the composer, probes and path tracer are WebGL-only and skipped |
| Adaptive quality | `config/quality.ts`, `src/App.tsx` | `detectInitialTier()` picks the start; the tier never changes during a visit (a change rebuilds the canvas and recompiles every shader): below about 32 fps the resolution drops, on Auto only and never below one picture pixel per page pixel (0.75 on Low), and the spectacle's costly extras switch off, and the next visit starts a tier lower |
| Models before entry | `src/museum/models/modelDownload.ts`, `teamPiece.tsx`, `navigation/soonest.ts` | From the loading screen on, the workshop's pieces (44 MB, on Low 17 MB) and every scan (both levels of detail, 61 MB; not on Low or with Save-Data) are downloaded, what is seen first at the head. A file that would keep the line to itself for more than 12 s (on a slow line the two figures of about 15 MB) comes after all the small ones, unless one stands in its room and the small works of that room are here. The door does not wait for all of it: it opens when, at the speed the line has shown, each file still to come will be here before anybody could have its room before their eyes, walking at the briskest pace straight through the walls. Nothing stands in for a work that has not come: its stand is empty, the work fades in once it is on the graphics card, and one quiet line counts the works of the room that are still on their way (`models/coming.ts`, `ui/StillComing.tsx`). Who is taken somewhere at once (the map, a link, the tour) stays behind the white veil, which counts the works still to come and shows a bar, until the works of that room stand there, 25 s at most; it does not wait for such a large file. As long as anything comes, however slowly, the door stays shut until then; 40 s in which nothing at all comes opens it, and the rest carries on behind. Who presses *Enter without waiting* goes in by themselves as soon as the first room stands; from then on at most six files are under way, on a slow line only what it brings in 8 s (but two), and the room one is in comes first, its large work with the line to itself: plain forms before fine ones, the nearest first (`nextFile`, `orderFor`, `mayBegin`) |
| Large files from the store | `src/museum/utils/far.ts`, `again.ts`, `scripts/deploy/files.mjs`, `public/sw.js` | Models, surfaces, works and films are asked for in our own store first ([infra/cloudfront.md](../infra/cloudfront.md)); a file the store lacks comes from the site, and a store that gives no byte of any file for 5 s and then no answer to a small question (HEAD, 8 s) either, or breaks off eight files in a row, is left alone for 5 minutes. Six files at a time share the line (20 while the first room is made ready, when the page cannot ask for the next), those the scene waits for first; when nothing at all has come for a minute although the store lives, what is under way is asked for there once more, past the service worker. The service worker keeps one copy, by content |
| Clicks on the floor | `src/museum/navigation/way.ts`, `goalMark.ts`, `FloorMark.tsx` | A* over a 0.3 m grid of the colliders, pulled tight, for clicks on the floor, a work or a stamp post; a ring stays at the goal and two ripples run out from it |
| Steady picture | `scripts/steady-picture.mjs`, `scripts/depth-fight.mjs` (surfaces in the same place), `scripts/visit-test.mjs`, `.github/workflows/check.yml` | Pixels that jump while standing still and in a very slow turn, before and after; push a branch `check/…` to run it on a Mac runner (no deploy) |
| Start-up | `effects/Precompile.tsx`, `compileFor.ts`, `firstDraw.ts`, `utils/breath.ts` | programs are always compiled for what the frames are drawn into (the composer's buffer on High), or the first frame would build them again; first draws go a few at a time into a small buffer, each batch only when the graphics chip has done the one before; the walls' lettering is drawn in pieces with a breath between; a work's fade begins with the first frame it is drawn in. The door opens once the shaders seen from the forecourt are compiled and first-drawn; the rest of the museum is prepared afterwards, a zone at a time between frames; anything mounted later is held off the frame until its shader is compiled (`LateCompile`), and scans stream in two at a time, nearest first (`models/sourcedModel.tsx`). The parts of the scene go up one after the other and the material pictures are painted one by one (`utils/inTurn.tsx`), so that the page is free in between; the programs begin when the last part is up |
| Graphics refused or lost | `src/App.tsx`, `utils/lostGraphics.ts` | A browser that gives no WebGL is asked again after 1, 2, 4 and 8 s behind the loading screen; then the notice with *Try again* comes, and behind it the page goes on asking every 10 s for three minutes and comes up by itself. Graphics lost during a visit: the picture is built anew once, one level lower, where the visitor stands, their own room first; the second time a notice says that reloading helps, and its button brings them back to the same place (kept in `sessionStorage` for half an hour). `back.mjs` proves both. `node scripts/look/refused.mjs <address>` plays all of it |
| Helpers of the page (workers) | `utils/ownWorkers.ts`, imported first in `src/App.tsx` | The build starts every worker from one small file and says behind the `#` which it is to be; Chrome then made the second kind a copy of the first. Each kind now has an address of its own. The page has two kinds, the ray-traced view's and the one that reads a film's colour; the second starts once a curator adds a film, there is none yet. `node scripts/look/workers.mjs <address> film\|ray` brings a film of its own and uses both in one visit, with the addresses and without them. |
| A room's first pictures | `effects/Precompile.tsx`, `portions.ts`, `caughtUp.ts`, `HoldPace.tsx`, `roomReady.ts`, `navigation/zoneCulling.tsx` | One rule for every way of arriving: a room comes into the picture only when everything in it has been drawn once out of sight, in portions (at most 16 MB of shapes and pictures or three new programs in one piece, each waited for). What the visitor walks towards comes first, in the pauses between the pictures; whoever outruns it on foot is held half a metre before the place from which the room is seen, the picture whole, and whoever is set down there by the map, a link or the tour waits behind the veil. Works in a room more than 30 m off, seen through its door, are waited for by nobody; the room's own walls are there (the Haat from the forecourt). In one go the court cost a Mac without a card of its own 8 to 20 s of standing still, and then its graphics on High (measured on GitHub's runners by `scripts/look/foot.mjs`). On a machine whose pictures are more than 100 ms apart, somebody who is held sees one picture a second while they only stand and about three a second while they look round (`HoldPace.tsx`, `pace.ts`), so that the room has most of the chip's time; elsewhere nothing changes. No wait is for ever: after 90 s in which no byte, program or portion came the picture goes on without the rest, and a chip that gives no sign is not asked for longer than two minutes in all (`caughtUp.ts`). |
| Lights and shaders | `navigation/zoneCulling.tsx` `Unculled` | every lit shader is built for the scene's light count: lights are never culled with a zone (a light that came into view recompiled every material) |
| A light for every piece | `models/GLTFModel.tsx` `keyLight`, `architecture/Pavilion.tsx`, `lighting/atmosphere/inject.ts` (`USE_ATMOS_KEY`) | every podium and every exhibited piece carries its own key light, aimed from in front and above and computed in its own shader (a material clone per piece), so a piece is never dark when the shared cones are elsewhere and no light count changes. `config/accents.ts` `PIECE_GAIN` sets the pooled cones' strength on the pieces |
| Pooled cones | `lighting/atmosphere/AccentField.tsx`, `lighting/SpotPool.tsx` | the cones go to the nearest pieces in view, with a smooth penalty for what is behind the visitor and a hold for cones already lit, and every change cross-fades: turning the head no longer swaps them back and forth (the pieces at the edge of the view pulsed) |
| Sky | `lighting/nightSky.ts` `patchSkyAntialias` | cloud octaves finer than about two pixels fade out by their screen-space derivative, and a star is never drawn smaller than a pixel, so the sky does not sparkle as the view turns (flickering sky pixels in a still view: 0.13 % → 0.03 %) |
| Screen spill | `media/VideoScreen.tsx`, `media/screenColour.worker.ts` | on High and up a film tints the room with its picture's colour; `createImageBitmap` scales the frame to 16 × 9 and a worker averages it, because reading a playing video on the main thread waits for the GPU, 30 to 60 ms a sample |
| Reliefs | `utils/geometryGroups.ts` | `ExtrudeGeometry` draws each shape's cap and side as calls of their own; the map relief and the carved blocks are gathered into one call per material (the map relief was some 600 calls) |

| Tier | Shadows | Composer | Spot pool | Texture size | Pool mirror | Floor reflections |
|---|---|---|---:|---:|:---:|:---:|
| Low | · | · | 6 | 512 | · | · |
| Medium | 2048, soft, the sun only | · (native MSAA) | 6, no area lights, analytic water | 1024 | · | · |
| High | 4096, soft | AO, bloom, SMAA | 12 | 1024 | ✓ | · |
| Ultra | 4096, soft | high AO, bloom, SMAA | 14 | 2048 | ✓ | ✓ |

## Rides, moments and the passport

The visitor never walks on a roof, a balcony or a stair. Three perches are ridden on rails
(`navigation/perch.ts`); **Esc** or *Come down* rides back to the door.

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
stateDiagram-v2
  [*] --> Ground
  Ground --> Riding: E at the door
  Riding --> OnPerch: arrives
  OnPerch --> Riding: Esc or Come down
  Riding --> Ground: back at the door
  OnPerch: Balcony, Sky Rim or Sphere Well
```

| Perch | Door | Ride |
|---|---|---|
| The Balcony | the east stair, in the east ambulatory | up the lower flight, over the bridge through the E-east arch, round the balcony arc |
| Sky Rim | the east stair | up both flights, out of the roof hatch, across the roof and up the dome's rib stair |
| The Sphere Well | the rim balustrade on the plinth, south-west of the drum | down through the opening and round the spiral stair to the floor, looking up at the sphere |

| Piece | Where | How |
|---|---|---|
| Guided tour | `config/tour.ts`, captions in `i18n/tourText.ts` | 21 stops in six chapters, Earth to Fire: earth, water, hand, air, fire and the return. Stops may fire cues (music, light, effects, a time of day); the balcony and the Sphere Well stops are seen from their perches; the theatre stop waits for the film's chapter to end. |
| Moments | `spectacle/moments.ts`, `spectacle/momentList.ts` | named cues such as the turn into the court, replayable from *Help → Moments*, playable by a docent for a live tour; each plays a Full, Lite or Still form |
| Kiln film | `media/projection/kilnFilm.ts` | *Earth · Water · Hand · Fire · Ash*, five chapters drawn by one shader on the theatre screen; it names no place, person or process step |
| Clay passport | `trail/passport.ts` | stamp posts press a Molela-style roundel into the visitor's clay tablet; the perches and the Red Room award the rest; stored on the device only (`clay.passport.v1`) |
| Potter's wheel | `studio/`, `GRAND_FLAGS.clayStudio` | taken down for the time being; the flag restores the wheel and the Visitors' Shelf |

## Live tours, presence, VR and AR

```mermaid
%%{init: {"theme":"base","fontFamily":"Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif","themeVariables":{"fontSize":"15px","primaryColor":"#F2E9FE","primaryTextColor":"#1E1B2E","primaryBorderColor":"#9148D2","secondaryColor":"#FAEECD","secondaryTextColor":"#1E1B2E","secondaryBorderColor":"#CD9200","tertiaryColor":"#F3F1FA","tertiaryTextColor":"#1E1B2E","tertiaryBorderColor":"#A7A3BC","mainBkg":"#F2E9FE","nodeBorder":"#9148D2","nodeTextColor":"#1E1B2E","lineColor":"#AA69E9","textColor":"#857F9E","edgeLabelBackground":"#F9F5FF","clusterBkg":"#F9F5FF","clusterBorder":"#D6B6FB","titleColor":"#762CB1","noteBkgColor":"#FAEECD","noteTextColor":"#1E1B2E","noteBorderColor":"#CD9200","actorBkg":"#F2E9FE","actorBorder":"#9148D2","actorTextColor":"#1E1B2E","actorLineColor":"#AA69E9","signalColor":"#AA69E9","signalTextColor":"#857F9E","labelBoxBkgColor":"#F2E9FE","labelBoxBorderColor":"#9148D2","labelTextColor":"#1E1B2E","loopTextColor":"#857F9E","activationBkgColor":"#E7D5FE","activationBorderColor":"#9148D2","sequenceNumberColor":"#FFFFFF","transitionColor":"#AA69E9","transitionLabelColor":"#857F9E","stateLabelColor":"#1E1B2E","stateBkg":"#F2E9FE","compositeBackground":"#F9F5FF","compositeTitleBackground":"#F2E9FE","attributeBackgroundColorOdd":"#FFFFFF","attributeBackgroundColorEven":"#F9F5FF","relationColor":"#AA69E9","relationLabelBackground":"#F9F5FF","relationLabelColor":"#1E1B2E"}}}%%
sequenceDiagram
  autonumber
  participant D as Docent tab
  participant API as /api/live
  participant RT as Supabase Realtime
  participant V as Visitor tab
  D->>D: Make a P-256 key pair, private key non-extractable
  D->>API: POST /token with room and public key
  API-->>D: HMAC token bound to the user and key
  D->>RT: announce, signed
  RT-->>V: announce
  V->>API: GET /verify with the token
  API-->>V: claims
  loop every docent message
    D->>RT: position, focus, chat, signed with seq
    RT-->>V: envelope
    V->>V: Check the signature and that seq rises
  end
```

| Feature | How |
|---|---|
| Presence | other visitors appear as soft silhouettes with a name tag. Needs `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`; the room is `clay-pavilion` unless `NEXT_PUBLIC_LIVE_ROOM` says otherwise; hidden when Realtime is not reachable. The invitation folds to a dot after a few seconds. |
| Live docent tours | curators and admins get **Start live tour**. Joined visitors follow the docent, see a ring on what is being shown, chat (rate-limited, filtered, mutable) and raise a hand. Protocol and threat model: [API.md](API.md#live-guided-tours--presence). |
| VR | **Enter VR** when `immersive-vr` is supported: true scale, teleport, snap turn, world-space info card; rides become a two-step teleport. |
| AR | inspection viewer → **View in your space**: WebXR `immersive-ar` on Android Chrome, AR Quick Look on iOS and iPadOS; hidden elsewhere. |
| Staff mode | signed-in curators get in-pavilion placement and tour-stop tools (`src/museum/staff/`), loaded only for staff. |

## Validation scripts

These need Chrome and a running server; CI runs the unit tests, the Postgres query counts and visual regression.

| Script | Checks |
|---|---|
| `node scripts/screenshots.mjs [baseUrl] [quality]` | the demo path, with console errors, into `scripts/out/` |
| `node scripts/grand-shots.mjs` | every acceptance pose in `scripts/grand-poses.json` at each tier; any console error fails it |
| `node scripts/capture-landing.mjs` | the landing frames and hero film into `public/brand/landing`, and `app/landing/captured.json` |
| `node scripts/interaction-test.mjs` | walking, collision, click to panel, 3D inspection |
| `node scripts/load-profile.mjs` | load time, long tasks, transfer by type |
| `node scripts/live-presence-test.mjs`, `node scripts/xr-emulator-test.mjs` | presence and a live tour across two browsers; the XR emulator |
| `npm run optimize:assets` | meshopt and WebP GLBs, WebP artwork variants, then a render check |
| `node scripts/look/still.mjs <url>`, `node scripts/look/fit.mjs` | the opening screen rests and opens at the first click; the loading screen fits every window, in every language |
| `node scripts/look/entrance.mjs <url> [tier] [line]` | a first visit on a line held back (`70/16`: 70 Mbit/s from the store, 16 from the site): seconds to Enter, bytes and from where, halts, pictures of four rooms; `CDN=refuse`, `hang`, `missing` or `half` plays a store that fails, `HOW=hurry` runs for the podiums, `HOW=link` is taken there. On Mac runners beside `main`: push a branch `files/…` (`.github/workflows/entrance.yml`, no deploy) |
| `node scripts/look/slow-line.mjs <url> [tier] [Mbit/s] [minutes] [name]` | Linux only: a first visit on a line the system itself holds back; what was fetched from where, twice or not at all, and what stands at the podiums for somebody in a hurry, or what the page says of it. With the name `press` it goes in without waiting and takes the map to Gallery A |
| `node scripts/look/calm.mjs <url>` | the loading screen keeps its size and place while one waits, through every tip, phase and line, in every language, on a laptop and a phone |
| `node scripts/look/held.mjs <url>` | by the keys, a click on the floor, a finger and the guided tour towards rooms that are not ready: is one held with the picture whole, without a veil, and does one go on by oneself? `look`: does the picture answer while one turns the head? |
| `node scripts/look/mute.mjs <url>` | a graphics chip that never answers, at the door, at a change of quality, on foot and after the graphics were taken away: does every wait end, and is a chip that is only slow waited for? |
| `node scripts/look/foot.mjs <url> [tier] [line] [visits] [name] [jump]` | on foot (or by jumps) from the start into the court and through two more rooms: every halt, and whether the graphics are kept. Two Macs at a time do it by turns with `main`, six visits of each, for every branch `files/…` |
| `node scripts/look/phone.mjs <url>` | a phone's menus and the line that names the work nearby, in five languages |
| `node scripts/look/live-visit.mjs [url] [out]` | one visit as a person makes it, with a picture of each step: Enter, on foot through the entrance door, the court, the theatre by the map, E and Enter at a work, photo mode |
| `node scripts/gallery-fresh.mjs` | what curators publish shows on the gallery page within five minutes |
| `npm run test:visual` | screenshots against `tests/visual/baseline` ([tests/visual/README.md](../tests/visual/README.md)) |

## Packages held back

Looked up on 29 December 2026. The other direct dependencies are at their newest stable releases; these wait, each for the reason given.
Look at the last column before raising one.

| Package | Stays at | Newest | Why | Can move when |
|---|---|---|---|---|
| `three`, `@types/three` | 0.187 | 0.188 | [postprocessing 6.39.6](https://github.com/pmndrs/postprocessing/releases/tag/v6.39.6), its newest stable release, asks for three `>= 0.168.0 < 0.188.0` | postprocessing allows it. Then look at the night sky first: 0.188 no longer has the shader lines that `src/museum/lighting/nightSky.ts` replaces. Hemisphere and ambient light reflect in it, so rooms turn brighter, and `models/ghostPotter.tsx` reads a count that means something else there |
| `three-gpu-pathtracer` | 0.0.28 | 0.0.31 | [0.0.29](https://github.com/gkjohnson/three-gpu-pathtracer/releases/tag/v0.0.29) removes `WebGLPathTracer`, which `effects/PathTracer.tsx` uses; `xatlas-web` stays with it | ray-traced photos are rewritten for the new renderer |
| `typescript` (TypeScript 6, for ESLint and `next build`) | 6.0 | 7.1 | [typescript-eslint 8.79.0](https://github.com/typescript-eslint/typescript-eslint/releases/tag/v8.79.0) asks for typescript `>=4.8.4 <6.1.0`. It can use TypeScript 7.1 since 8.78, but only beside TypeScript 6, which has to stay installed as `typescript` ([issue 13496](https://github.com/typescript-eslint/typescript-eslint/issues/13496)). `npm run typecheck` already runs TypeScript 7, installed as `@typescript/native` | issue 13496 is closed and the peer range of typescript-eslint allows 7 |
| `puppeteer` in `readme-check.yml` | 25 | 26 | mermaid-cli 12.2.0 asks for puppeteer 25 | mermaid-cli allows 26 |
| `mermaid` in `readme-check.yml` | 12.2.0 | 13 | mermaid-cli 12.2.0 asks for mermaid 12 | mermaid-cli allows 13 and github.com ships it |

## Design assumptions

The drawings are concept sketches without a dimension grid. What they leave open, and what the build chose:

| Topic | Choice |
|---|---|
| Scale | "Dia 70 ft" and the 15 ft entrance agree at one scale only if 70 ft is the large lobe round the annex; the gallery ring is the smaller circle, at the drawing's 0.735 ratio. The grand plan then scales the ring to 1.5 × (Ø 105 ft, 32 m) and the annex to 30 ft. |
| Height | the drawing's 20 ft drum becomes a 10 m parapet under a coffered dome to 22 m; "duplex" is the balcony at half the clear height, ridden, never walked |
| H, E, F, D | H the free-standing description wall at the annex mouth; E the two ways round its ends; F the taller oxblood arc that withholds the court until the turn; D the hallway between the drum and its inner wall |
| Oculus | the drawing's concentric rings become a stepped oculus over a still pool with a lotus island |
| Podiums | 12 in × 12 in × 4 ft, as drawn, 14 on one circle; formation gates of eroded clay separate the galleries |
| Mood boards | each one is a room: the eroded formations, the lotus under the oculus, the round red room of shelves, the spiral round a sphere, the wine-red hallway, the white niche wall, the planted walks |
| Palette | terracotta, rose clay and ochre from the inspiration page, with oxblood walls, lime bands and warm-to-neutral pools of light |
| Content | the podium row holds the workshop team's own pieces, with the workshop's captions; Gallery C's photograph and the island's teapot are real Longpi pieces from open sources, credited; the Wine Hall's scans are documented objects from other places, credited to their museums; every other piece is a stand-in until the workshop confirms it, and nothing is passed off as a documented object |

## Looks that stay as they are

These differ from the colours written in the code. They were looked at and approved on 25 December 2026 and are to stay: do not mend them in passing.

| What | Where | What is seen |
|---|---|---|
| Furniture wood | `src/museum/models/textures.ts:449`, `woodTexture` | the grain is painted with linear colour numbers into an sRGB picture, so teak, oak and dark timber are darker and redder than the tones named in `src/museum/models/modelMaterials.ts` (teak `#86654a` shows as about `#3d2111`) |
| Floor of carved letters | `src/museum/exhibits/carvedText.ts:300-302`, `carvedMaps` | the same mix of linear and sRGB: the letters of the title wall, the room plaques and the label cards are nearly black instead of dark brown, which reads better |
| Glow in the brick joints | `src/museum/materials/brickTextures.ts:161`, `jointMap`, used in `src/museum/architecture/Satellites.tsx:245` | the mask of the glow is marked as an sRGB colour picture; it is black and white, so at most its soft edges are a little darker |
| Pressed tablet at the stamp post | `src/museum/models/stampPost.tsx:54`, `motifBump`, used as a colour map in lines 127 and 137 | a colour picture without a colour space: the hollows of the impression are a little paler than their tone, seen only from close by |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="readme-kit/assets/footer-dark.svg">
  <img src="readme-kit/assets/footer-light.svg" width="100%" alt="Made for the people who make things by hand. DC Handicrafts, IIT Kharagpur, Clay Traditions.">
</picture>
