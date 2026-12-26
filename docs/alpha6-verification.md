# Social Studio 1.0.0-alpha.6 · Linux x64 review

26 December 2026 · [Application 48461d5](https://github.com/elcomware/social-studio/tree/48461d5f1ff1c8da7940758671bcb876453902d4) · [GitHub checks](https://github.com/elcomware/social-studio/actions/runs/51947025114)

## What changed

Every entry point uses one editor. The light canvas and dark timeline are two views of the open project. They share a header, tool rail, save and undo history. Previously, opening a tool could replace the entire interface. Templates, caption, branding, sizing and backgrounds now open in a drawer. The old desk has been removed. Old `#advanced` links and the desktop post shortcut lead to the current canvas.

The canvas and timeline were compared with the approved references. Their proportions and controls adapt to the actual window. The layer list follows the project's stacking order. A direct **Free images** control, a visible cancel action during text entry and actual audio state are deliberate differences from the artwork. The running UI omits sample collaborator avatars. Exact pixel parity across operating systems is unverified.

Home, Templates, Create and tool search open the same project types for guests and signed-in creators. Saved brand defaults apply consistently to new blank designs. Existing snapshots keep their artwork. A workspace name and profile photo personalise the workspace. Old shell themes no longer switch the editor's appearance.

## Reproduction and evidence

The unsigned private Linux archive is 25,483,645 bytes. SHA-256 is `5a3579cded86e06062a0f6362b4f9835eb9b93d9f59bd5ad64884dd2d47ab65c`. All 16 checksums passed after extraction. Follow [the test steps](alpha-testing.md) with a disposable profile.

| Check | Observed result |
| --- | --- |
| Build | TypeScript, Vite, 10 frontend tests, module verification, Go vet, server race tests, commercial-tag tests and pure Go tests passed. |
| Linux desktop | Opened the extracted Wails app on virtual X11 with GTK 4 and WebKitGTK 6. Selected Coastal Forms, observed an SQLite save, saved a 1080 × 1350 PNG through the system file dialog and closed normally. |
| Extracted web server | Edited a headline directly, dragged a layer, reordered pages, saved and undid the change. Opened a blank design, changed an Education infographic to an editable workflow, and reimported a desktop PNG. |
| Editor | Verified fine text selection, numeric Enter, touch cancellation, undo, protected layers, cropped images, resizes and bilingual JSON migration. Corrupt JPEG imports leave the project list unchanged. Tested 196 layout combinations. |
| Export | Browser PNG, JPEG, WebP, PDF, ZIP, JSON and MP4 passed. Verified 150 silent H.264 frames, a two-second Opus example and muted playback. |
| Accounts | Two web clients shared an account in a local fixture. Guest and signed-in identities remained separate through sign-out, restart and a stale tab. No live checkout or subscription was exercised. |
| Images | A live Openverse search returned three usable Flickr previews. A 1024 × 768 CC BY 2.0 JPEG and its English and French credits survived reload. Direct Commons and Art Institute requests were unavailable on this host. See [provider tests](online-media.md). |
| Publishing | Verified manual reminders, time zone, handoff, rescheduling and cancellation. Automatic paths used simulated channels. No real social post was sent. |

All 18 browser suites passed in three groups against the same build. The [acceptance runner](../packaging/acceptance.sh) creates isolated profiles. The suites cover public, unified, sources, guided, desk, carousel, access, studio, editor-acceptance, pack-acceptance, planner, canvas, kits, window, layouts, accounts, workflows and motion-audio. Previously retired screen selectors have been replaced with checks on the current interface.

## Still open

- Creator review of the controls, supported widths and layer hierarchy. The legacy workspace theme controls are retired. EW-118 was reopened because its original wording required those controls.
- Real hardware and native codecs, imported video trimming, selected-page brand application and the remaining provider checks. No Pexels or Pixabay credentials were used.
- Freemius plan mapping, physical mobile account restoration and live provider delivery remain unverified. An account carries access. There is no shared team project store.
- Alpha.5 account-enabled builds could use temporary keys for preferences and browser-local images. Previously orphaned entries have not been assigned to another account. Existing project files and kit snapshots are separate.
