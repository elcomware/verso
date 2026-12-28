# Industry pack review

Build the editor and [loopback server](native.md#local-browser-acceptance). Use `bash packaging/checks/acceptance.sh pack-proofs campaigns` with a fresh results directory. Check each collection in English and French. Inspect both themes, all format ratios and exports on actual devices. Verify that text, chart labels, artwork and imported media remain editable. Changing a bar label alone does not resize a bar.

Consult [asset rights](asset-review.md) before distributing source media. Keep the [private brand kit](private-resources.md) separate. A right to publish flattened work does not automatically permit redistribution of its source files. Track licences, attribution, allowed uses and release decisions independently for every pack.

## Industry resources

Open **New content → Templates → Industries** or **Pack store → Resources**. Both use the same resource picker. Search the collection names and subjects in either language. **Included in my plan** filters the current pack entitlements. Check that locked packs allow a preview and block copying. A plan or workspace may restrict particular tools and page counts within a pack.

The picker prepares a photo post, an infographic, a photo carousel, a square campaign, a diagram, artwork, a patterned background, a video storyboard, an article or a book. Inspect each page before opening a copy. The video uses the editor timeline. An article can include either of the two photographs as its featured image or start with text alone. The book preview uses the same cover data as the editor. Review the front, back and spread.

**Design → Backgrounds → Pack motifs** applies artwork from the same collection to an existing page. Shapes form a group under the foreground. They count toward the 64-layer limit. Changing the palette retains hand-edited colours. **Design → Insert → Elements** includes the 150 drawings from the Toolkit. A saved layer references a permanent catalogue number. Keep these numbers stable and append new IDs. Older builds that predate the element layer cannot open projects containing one.

The source for both catalogues is the private review archive `Verso-Industry-Library-01.zip` (SHA-256 `30d95af207915ce27efc8d7e3acc2e33d42b0ce1af502c56c63bfab310d4d540`). The geometry and the palettes are stored in the app. The 30 matching photographs already present in the source are reused. Keep the archive out of the application bundle.

Run `bash packaging/checks/acceptance.sh industry-library elements sector-resources` with a disposable profile to verify the preview and editor handoffs. Consult [plan configuration](plan-configuration.md) before changing access. The two generated photographs per collection are fictional illustrations of different settings. They do not document real clients or events. Review all imagery and replace illustrative claims before external use.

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
