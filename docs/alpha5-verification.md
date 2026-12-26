# Social Studio 1.0.0-alpha.5 · Linux x64 review

26 December 2026. Application commit [e02aaf4](https://github.com/elcomware/social-studio/tree/e02aaf4fee891bacb85e24c6b146c6ae6c021b1e). The package is an unsigned private preview. [Public sprint](pro-sprint.md) · [Test instructions](alpha-testing.md) · [Media setup](online-media.md).

The Linux ZIP is 25,469,024 bytes. Its SHA-256 digest is `7e780904fdfe5e61e3242fca743d86db1ec08b57f3513ac33e32163ea5df408f`. All 16 internal checksums passed after extraction. The native application and local server matched their build outputs.

## Evidence

| Area | Result |
| --- | --- |
| Build | TypeScript, Vite, ten frontend unit tests, Go module verification, vet, race tests for the server, pure Go desktop tests and commercial-tag tests passed. |
| Native Linux | GTK 4 and WebKitGTK 6 on a virtual X11 display. Opened the extracted desktop build in a new profile, chose Start designing and Use template, verified SQLite autosave, used the system Save a File dialog, read a 1080 × 1350 PNG and closed the window. Test-only X11 and WebKit settings are excluded from the ZIP. A physical desktop and window manager are still needed for drag, resize, queued close and accessibility checks. |
| Web | Ran the 14 suites in packaging/acceptance.sh. Repeated public, guided and window checks after the last close-button style adjustment. All passed. Narrow checks found zero horizontal overflow on ten views at 390 px. The layout suite reported no issues in 196 checks. |
| Editing | On the extracted server, double-clicked a heading, changed it, dragged its layer, moved page 1 to position 3, saved, undid the move and checked the persisted order. Undo restores page order and leaves the current page number selected. Verified the exported five-page ZIP against its manifest, with PNG, JPEG and caption files for every page. |
| Structured designs | Verified all eight tabs and the twelve starting choices. Generated and saved each diagram. Filtered Education, Pro and Admissions. Opened How to apply and saved an editable workflow. Pasted a four-step checklist, edited and reordered steps, replaced the cover, converted it to five pages, applied a kit to a copy and reopened Projects. |
| Sound and motion | Separate Chromium and FFmpeg checks verified two seconds of H.264 video and Opus audio, mute, persistence and isolation. Native encoding and AAC need target-device checks. An imported clip uses a separate soundtrack. Editable JSON omits local audio. |
| Accounts | The extracted local demo served two editors. Automated tests verified sign-in, sign-out, restart, separate profiles and transfers. The preview enables paid tools for testing. Starter currently shares Pro access. No purchase was made. |
| Images and publishing | The offline collection loads without a provider. The live Openverse check imported a credited JPEG. Other provider paths have fixture coverage. Pexels and Pixabay need authorised keys. Reminders and manual handoff passed. No live social delivery was attempted. |

## Design comparison

The review archive has seven reference images at 3200 × 2000 and matching integrated captures at 1600 × 1000. It also includes the creation views, the nine diagram examples, native screenshots and exported artwork.

| View | Review finding |
| --- | --- |
| Landing | The hero, campaign imagery and starter row are present. Compare type metrics and spacing on each webview. |
| Home | Neutral first-run name and explicitly labelled examples replace the sample profile and history. |
| Templates | The preview and format controls use the real catalogue. Counts and favourites depend on storage. |
| Canvas | The layer list, toolbar and dimensions reflect the actual selection. The header omits fictitious collaborators. |
| Motion | A real playhead, available clips and optional audio reflect the current timeline. The reference shows a populated audio track. |
| Brand kits | The sample kit remains available. Personal branding is optional. Verify selective application across mixed-theme pages. |
| Planner | Sample posts are marked as examples. Live state, dates and actions depend on the local queue and approved destinations. |

Exact pixel parity, every action in every state, physical phone behaviour, live billing, hosted sync, distribution clearance for all artwork and live delivery remain unverified. Gantt, Kanban and genogram are graphics with editable objects. They have no project-management engine or clinical record system. Keep test content fictional.
