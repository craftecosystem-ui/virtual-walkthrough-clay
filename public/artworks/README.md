# Artwork images

The pavilion hangs one picture: `clay-c-01-longpi-kettle.jpg`, a photograph of a real Longpi kettle (Wikimedia Commons,
CC BY-SA 4.0, cropped), in Gallery C (`src/museum/config/artworks.ts`). The nine `clay-*.jpg` studies in this folder hang no longer.
They are **placeholders**: procedurally drawn reliefs, plaques and pots in the manner of each tradition, used for layout
and lighting calibration. They depict no documented object and make no cultural or historical claim. Replace them
with the workshop's photographs. (The other files here are the hand block museum's stand-ins, kept from the shared
code base; the pavilion does not use them.)

| Studies | Tradition |
|---|---|
| `clay-a-01` · `clay-a-02` · `clay-a-03` | Bankura terracotta |
| `clay-b-01` · `clay-b-02` · `clay-b-03` | Molela plaques |
| `clay-c-01` · `clay-c-02` · `clay-c-03` | Longpi pottery |

## Replacing an image

1. Drop the new image into this folder (JPG; sRGB; long edge 2048–4096 px). **Any aspect ratio works**: the
   frame, mat and spotlight follow the image's size.
2. Either keep the same file name, or point the entry at the new file (`image: '/artworks/<file>'`). Then run
   `node scripts/optimize-assets.mjs --artworks` to write the `.2048.webp` / `.1024.webp` variants the pavilion loads
   (or delete the old variants: the original is loaded when they are missing).
3. Fill in the real metadata and remove `placeholder: true` — or do all of this in the admin (Content), which is
   the normal route once the pavilion is deployed.

## Regenerating the placeholders

    node scripts/generate-placeholders.mjs

(Headless Chrome via puppeteer-core; set `CHROME_PATH` if Chrome is not at the default Windows location and
`ONLY=clay-a-01.jpg` to render a subset.) It skips files that already exist unless `FORCE=1` is set, so real
photographs saved under these names are safe.
