# Industry pack review · 27 December 2026

On 26 December, in a private Chromium workspace, `pack-proofs` generated every catalogue item using the store's actual project builder. The suite imported the resulting JSON and checked 78 designs containing 124 pages. The first pass flagged 45 instances of low sampled text contrast, principally white type on photographs. An editable layer now darkens the masthead and caption areas while leaving more light on the subject. The shorter infographic banner has its own shading. The rerun found no warnings. This check samples text on the rendered background at 28% scale. It does not certify accessibility, licensing or visual quality.

The sheet covers carousel, infographic, square post, artwork, photo background and pattern background. The last two columns below distinguish the underlying photograph pool from original illustrations. The generated dashboard has no stock photograph. The script also checks that no two pattern projects have the same ordered shape geometry when colours and labels are removed.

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

## Current collection checks

On 27 December, the 15 collections passed checks for 90 editable designs and 142 pages. The proof suite decoded 284 English and French page PNGs and sampled 360 video frames with no layout or sampled contrast warnings. The campaign suite produced another 720 PNGs for four sizes in both languages and tones. The lowest sampled campaign contrast ratio was 5.87. Loading a French campaign kept the French plan controls and video editor project language. The free sample still opened independently.

The Education, NGO, Christian and Business filters work alongside the full industry list. Sunday fellowship and Business briefing share existing plan and annual pack rules with Summit series and Product pulse respectively. Their assets are editable examples in the built-in catalogue. The separate [media package catalogue](pack-download-implementation.md) uses signed per-release metadata, size checks and user-selected downloads.

## Original 26 December export review

Run `bash packaging/acceptance.sh artwork photo-proofs layouts pack-proofs guided pack-store` after building the editor and local host. The contact sheets stay in the private test results directory. Do not ship them with the application.

- **Backgrounds.** The artwork suite compares 576 previews and exports. Its 192 full-size PNGs cover six families, Soft and Detailed compositions, light and dark, four ratios and English and French. The remaining 384 are reduced previews of Studio and textured options. The lowest sampled contrast ratio across this set was 10.61. Review the first eight columns of each untextured sheet for the original 24 options. Each group reads light EN, light FR, dark EN, dark FR.
- **Photographs.** The phone simulation used Chromium at 360 × 800 CSS pixels. Eight briefs in seven sizes and two languages produced 112 decoded full-resolution PNGs. The first six briefs cover the baseline 84. The first run found Forest trail body text at 4.10 in English Pin and 4.19 in French Story. Darkening the editable overlay brought the lowest sample across all 112 images to 4.97. Larger labels and supporting text improve cover, link and landscape previews. The 196 original layout combinations also passed.
- **Order and motion.** Both six-page portrait ZIPs matched the corresponding PNG files byte for byte in the expected order, including checks on page IDs, captions and alternative text. Each silent six-second MP4 used one second per brief. FFmpeg decoded the first frame of each cut for comparison with its still at 360 × 450. All 12 had a mean absolute channel difference below 3.15 on a 0–255 scale. The midpoint sheets show the normal photo zoom. The shortened cuts are for testing. Choose reading times before publishing.
- **Catalogue.** The 13 industry packs now carry separate editable English and French sample titles, invitations, captions, alternative text and step instructions. The product dashboard uses bilingual labels in its shared illustration. Changing a guided brief keeps the creator's own text in both initial copies. Pick the language in the editor to adapt each copy independently. Existing saved designs remain unchanged. Portraits used in the sample infographics have a separate picture area to avoid cropping faces under the heading.

The updated pack check decoded 248 full-size PNGs for the 124 catalogue pages in English and French, including the text-free backgrounds. It found no text collisions or sampled contrast warnings. For the 13 additional campaign series it rendered 312 portrait frames at 360 × 450 using the motion renderer. Both language versions were checked at the start, after half a second, at the midpoint and at the end of each cut. All 52 dissolves started on the preceding final frame. These sampled frames do not establish that every 14-second MP4 plays correctly.

The same provisional 621 × 621 images are used at larger export sizes. Verify the originals, subject permissions, reproduction rights and effective resolution before distribution. The English and French carousel and video checks ran in a browser. Review stills and motion on physical phones and compare the background exports on native targets.

## Release gates

- The eight JPEGs under `frontend/src/photographs` recur across fourteen collections. Verify provenance, redistribution, commercial end use and any necessary subject releases before sale. The existing photographs are internal examples. Replace repeated hero photographs with subject-specific cleared imagery. Do not infer a right to redistribute a photo from a right to publish a flattened design.
- All fifteen additional series use original copy and geometry, with separate light and dark versions and English and French content. Their 720 PNGs are checked in `campaigns`. They do not rely on the photographs above. The chart is a set of editable bars and labels. Changing a number does not resize a bar. Final terms and update commitments remain open.
- The ten further campaigns cover a hotel itinerary, timber finishes, seasonal menu, fragrance notes, pottery stages, peer observations, floor areas, conference agenda, walking route and architecture review. Each has an editable cover, diagram, invitation and a timed variant. Native export, physical-device legibility and independent creative review are pending.
