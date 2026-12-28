# Industry pack review

Build the editor and [loopback server](native.md#local-browser-acceptance). Use `bash packaging/acceptance.sh pack-proofs campaigns` with a fresh results directory. Check each collection in English and French. Inspect both themes, all format ratios and exports on actual devices. Verify that text, chart labels, artwork and imported media remain editable. Changing a bar label alone does not resize a bar.

Consult [asset rights](asset-review.md) before distributing source media. Keep the [private brand kit](private-resources.md) separate. A right to publish flattened work does not automatically permit redistribution of its source files. Track licences, attribution, allowed uses and release decisions independently for every pack.

## Industry resources

In Packs, choose a collection and open Resources. Use the language, size, palette and photograph controls to prepare a post, a photo carousel or a step-by-step infographic. Each pack also has a diagram, a standalone article and a six-page book with an editable cover. The writing tools open a new draft in the device time zone. The original campaign and video tabs remain available separately.

Run `bash packaging/acceptance.sh sector-resources` with a disposable profile to verify the preview and editor handoffs. Consult [plan configuration](plan-configuration.md) before changing access. The two generated photographs per collection are fictional illustrations of different settings. They do not document real clients or events. Review all imagery and replace illustrative claims before external use.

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
