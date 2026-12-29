# Industry pack review

Build the editor and [loopback server](native.md#local-browser-acceptance). Use `bash packaging/checks/acceptance.sh pack-proofs campaigns` with a fresh results directory. Check each collection in English and French. Inspect both themes, all format ratios and exports on actual devices. Verify that text, chart labels, artwork and imported media remain editable. Changing a bar label alone does not resize a bar.

Consult [asset rights](asset-review.md) before distributing source media. Keep the [private brand kit](private-resources.md) separate. A right to publish flattened work does not automatically permit redistribution of its source files. Track licences, attribution, allowed uses and release decisions independently for every pack.

## Landing page samples · 29 December 2026

Private review only. The seven JPEGs in `frontend/src/features/workspace/showcase` come from Verso's editor and native project renderer. The three workspace views show a demo text, Indigo Wave and The Moon That Almost Missed Class. The four square designs use sample copy in Coral Noir and Violet Grid. The second Violet Grid design reuses an Indigo Wave portrait. Verify the underlying images, type, marks, hand asset and artwork before external release. The examples do not change the editable originals.

## Indigo Wave · 28 December 2026

Private design review only. All four original photographs were generated
for this project with OpenAI image generation. The people, school identity
and event details are illustrative. The supplied reference was viewed for
composition only. No screenshot pixels are distributed. The colour fields,
text, shapes and masks are editable. Existing bundled font terms apply.

| Original under frontend/src/features/creative/assets | Source size | Used on | Distribution |
| --- | --- | --- | --- |
| english-listening.jpg | 619 × 619 | Cover | Hold |
| english-goals.jpg | 619 × 619 | Page 2 | Hold |
| english-conversation.jpg | 1254 × 1254 | Pages 3 and 4 | Hold |
| english-progress.jpg | 619 × 619 | Page 5 | Hold |

The media catalogue uses four WebP previews. The five separate slide
previews are navigation images. The library creates editable copies from
the JSON recipe and original JPEGs. Confirm rights and the product decision
before commercial redistribution.

## Industry resources

The Industries picker and the pack Resources view are retired. Their written content remains in `src/features/packs/editorial`, `sector.ts` and `carousels/sectorSequence.ts`, and their artwork is unchanged. Projects made from them still open.

**Design → Backgrounds → Pack motifs** applies artwork from the same collection to an existing page. Shapes form a group under the foreground. They count toward the 64-layer limit. Changing the palette retains hand-edited colours. **Design → Insert → Elements** includes the 150 drawings from the Toolkit. A saved layer references a permanent catalogue number. Keep these numbers stable and append new IDs. Older builds that predate the element layer cannot open projects containing one.

The source for both catalogues is the private review archive `Verso-Industry-Library-01.zip` (SHA-256 `30d95af207915ce27efc8d7e3acc2e33d42b0ce1af502c56c63bfab310d4d540`). The geometry and the palettes are stored in the app. The 30 matching photographs already present in the source are reused. Keep the archive out of the application bundle.

Run `bash packaging/checks/acceptance.sh elements sector-carousels` with a disposable profile to verify the artwork and the carousels. Consult [plan configuration](plan-configuration.md) before changing access. The two generated photographs per collection are fictional illustrations of different settings. They do not document real clients or events. Review all imagery and replace illustrative claims before external use.

## Built-in collection references

| Pack | Pages | Media references | Editable artwork |
| --- | ---: | --- | --- |
| Hotel essentials | 10 | Courtyard, mountains, dining | Colonnade |
| Studio collection | 9 | Furniture, architecture, ceramics | Modular print |
| Campus life | 10 | Portrait, architecture, mountains | Open book, sheets and bookmark |
| Field to table | 9 | Dining, mountains, courtyard | Place setting with citrus |
| The ritual | 9 | Skincare, ceramics, mountains | Nested arches |
| Inside the studio | 10 | Ceramics, furniture, architecture | Turned vessel |
| Field report | 9 | Mountains, portrait, architecture | Hills and sun |
| Learning together | 10 | Portrait, ceramics, architecture | Question and response |
| Open house | 9 | Architecture, courtyard, furniture | Window studies |
| Summit series | 9 | Portrait, architecture, furniture | Microphone and sound waves |
| Trail journal | 10 | Mountains, courtyard, dining | Ridgeline |
| Design practice | 10 | Architecture, furniture, courtyard | Floor plan, stair and furniture |
| Product pulse | 10 | Generated dashboard | Signal and reflection |
| Sunday fellowship | 9 | Architecture, mountains, courtyard | Arched windows and cross |
| Business briefing | 9 | Furniture, architecture, dining | Column chart and markers |

## Release checks

Verify the eight JPEGs under `frontend/src/features/media/photographs` for provenance, redistribution, commercial use and any necessary subject releases. Treat them as internal examples pending approval. Replace repeated hero photos with cleared, subject-specific material before sale. Review native exports, physical-device legibility, commercial terms and update commitments independently.
