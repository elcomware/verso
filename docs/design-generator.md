# Design ideas

Open **New content → Templates → Design ideas**. Enter *vintage education carousel* or *affiche avec personnages pour une ONG*. Each format also has a fixed tab. Under **Posters**, choose **Artwork → Illustrated people** to keep the sector and change the illustration. For photography choose **Artwork → Photography**. Each pack offers two local photographs in four compositions. Only the picture layer contains pixels. Each layout reuses the existing image file, and an opened document keeps a portable JPEG. **More ideas** makes another batch. Choosing **Open a copy** creates an editable project. Browsing alone leaves the library untouched.

Each New content tab includes Visuals and, where enabled, Design ideas. Use the preview to inspect a starter before opening a copy. Bookmarks stay within a workspace. Check saved work under **My projects**, including article and book drafts. Legacy one-page files with no identifiable format default to Posters.

## Code map

The composition feature lives in `frontend/src/features/composition`. It uses the same document types, rendering and plan checks as the editor. It works locally without inference, an API key or a media search.

| File | Responsibility |
| --- | --- |
| `brief.ts` | Normalise accents and case, match EN/FR keywords and score available collections. Unknown terms leave the controls available. |
| `recipe.ts` and `generate.ts` | Bind collection, language, format and style to a seeded layout, type pair, inks, pattern, ornament and rhythm. |
| `posters.ts` and `portraitPoster.ts` | Compose single cards with editable copy, geometric artwork or portraits. |
| `ribbons.ts` | Lay out coordinated slides. The video path converts the selected sequence into editable timed scenes. |
| `maps.ts` | Build diagrams and infographics. `mapCopy.ts` contains short guide steps, and `decisions.ts` supplies a question, branches and outcome per sector. Longer copy stays in the caption. |
| `publications.ts`, `publications/jacket.ts` and `Editions.tsx` | Build article blocks, book pages and jackets. |
| `quality.ts` | Compare line positions and sample the artwork underneath the type in both languages. |
| `Ideas.tsx` | Coordinate filters, cancellation, previews and handoff. Apply enabled format and project limits. |

## How selection works

The first edition is random. For the same collection, style, format, edition, slot and retry number, the sampler reconstructs the same design decisions. New project IDs stay independent. Each four-slot set rotates the layouts and base colours. Typography and colours come from compatible families. The palette function adjusts the accent against paper until it reaches 4.7 to 1 contrast or falls back to ink.

For visual pages, the generator tests the actual composed layout in both languages and enforces the 64-layer limit. It can try five type and colour combinations per layout. The gallery checks foreground contrast at a quarter of the intended dimensions, using a single reusable canvas. A failed contrast check or repeated cover causes a retry with a different type and palette seed. There are at most three such passes. A failed slot is omitted. Signatures store only cover choices for the previous batch. They cannot judge the artistic quality of a design. The gallery yields between slots and stops obsolete work after a filter change. Articles and books use their publication builders. This is a bounded search over design choices. Similar results can recur, and the number of seeds is not a count of distinct designs.

## Artwork dictionary

The Elements picker includes independently recolourable vector parts with stable IDs 191–230. The artwork lives in `layers/elements` as path commands, tonal gradients and stroke definitions. A project saves the ID, ink and transform. The renderer caches each path on first use. Change a part by moving, resizing or recolouring its layer. Path nodes remain defined in code.

## Illustrated people

In the Design editor, use **Insert → Elements → Category → People**. Choose a face, hairstyle and outfit, pick skin, fabric and trim colours and add the portrait. The picker has seven initial skin swatches plus a custom colour control. The initial range covers head-and-shoulders illustrations.

Forty path definitions live in `frontend/src/features/layers/elements/people.ts`. Ten families share a coordinate system so the hairline, neck and shoulders line up. The face sets four parts, the hair sets three and the outfit sets three. There are 4 × 4 × 4 = 64 silhouettes and feature combinations before colour choices. The saved layers reference stable element IDs 151–190 and ink values. They carry no portrait bitmap. The insert action allocates fresh layer IDs so a second person can share the page.

Preserve existing numeric IDs when adding artwork. Update the editor and Go validators together. Check the layer budget before insertion. Keep changes to generator recipes separate from the rendering of previously saved parts.

## Verification

Run the following from the root after building the frontend and loopback server. Use disposable test profiles.

```sh
bash packaging/checks/acceptance.sh design-ideas design-proof poster-art elements gallery-parity project-library writing-gallery
STUDIO_BENCH_LAYOUT=laptop bash packaging/checks/acceptance.sh portrait-performance
```

The gallery test checks the seven formats, five viewport widths, playback and reopening the ten stored portrait parts. The element test compares the pixels and IDs of all 64 combinations across languages. The portrait benchmark measures 20 warm batches of four, checks retained DOM and heap after collection, and verifies that browsing created no projects. See [performance](performance.md) for limits and host details.
