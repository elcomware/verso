# Export watermarks

Open **Settings → Preferences → Edit watermarks** for the device's workspace default. Choose **Export → This project** to keep the default or to enter another logo, name and corner. A project can explicitly use a blank personal mark. Only the workspace control changes Social Studio attribution. The preview shows placement on a representative still, before encoding.

Each saved preference uses the current local account and workspace namespace. The project override also uses its project ID. The same person working on another device must set up the marks there. Editing or importing the design does not transfer these preferences. Removing a project from another installation does not remove its settings here. After a change, export a fresh copy and create a new scheduled image if needed. Existing approved images and receipts never change.

## Operator configuration

The public Vite settings below are read when building the frontend. Pass them to the editor build and rebuild the embedded Go host or target binary. There is no live configuration endpoint. These values contain no licences or secrets.

| Environment name | Default | Effect |
| --- | --- | --- |
| `VITE_STUDIO_WATERMARK` | `paid` | `paid` requires the app mark on Free and lets listed paying tiers remove it. `required` keeps it on for everyone. `optional` allows everyone to remove it. `off` omits the app mark for every tier. Unknown values keep it on. |
| `VITE_STUDIO_WATERMARK_OPT_OUT` | `mini,max,ultimate` | Comma-separated paid tiers for `paid` mode. Adding Free here cannot grant an opt-out. An empty list disables removal. |

The normal build starts with the Studio mark visible. Recheck the effective tier for each render. A Free account cannot reuse a paid opt-out on a new export. A private plan preview can simulate the different tiers. These are application controls. An editable source file can still be rendered in other tools.

## Output behaviour

- The Studio logo and name share one corner. They move to the lower left if the user puts a personal mark at the lower right. A personal logo can appear alone or with a name, independently of the Studio policy.
- Studio accepts a local PNG, JPEG or WebP. The stored copy is a PNG up to 192 pixels on its longest edge. The user should check transparency, contrast, permitted use and space around captions.
- The renderer applies marks after drawing the design, including each PDF page, ZIP image, scheduled JPEG, private review preview and authorised full-size review JPEG, single or multi-size image, and each frame of an MP4 encoded by Studio. The desktop encoder receives the same marked frames. Editable JSON and portable project backups stay editable. Importing or sharing an already rendered external file does not re-encode it. CMS text and linked assets are not altered.
- The export test uses private plan fixtures. It compares decoded image corners with a clean paid export, the workspace logo and a work-specific override. It also checks ZIP pixels, downgrade behaviour, narrow screens and keyboard focus. Run `bash packaging/acceptance.sh watermarks` on a normal build. Run `npm --prefix frontend test` for environment-policy checks.
