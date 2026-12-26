# Linux test record · 1.0.0-alpha.4

**26 December 2026** · [Application source 180a56c](https://github.com/elcomware/social-studio/tree/180a56c12b871112e803c84450884d6b5efafdcf) · [Linux run 51894646115](https://github.com/elcomware/social-studio/actions/runs/51894646115)

This is an engineering checkpoint. GitHub Actions ran the Wails window on Ubuntu 24.04 under a virtual display. The packaged desktop editor wrote a project through the Wails bridge to SQLite. The browser checks below ran against a separate local build from that source. A tester still needs to check the native window manager, real touch input and recovery on a normal desktop.

The full Linux workflow run passed all twelve suites. A separate test started the extracted server, created English and French projects, stopped the process and restarted it on the same data directory. The stored bilingual document matched byte for byte. Opening the French project and exporting a 1080 × 1350 PNG passed. All bundle checksums and executable permissions passed. The optional account demonstration started both editor clients and the account service on loopback.

A separate storage test exited a writer process after SQLite accepted an update and before it committed. Reopening preserved both languages and the earlier revision. The next save succeeded. The window test used a mock Wails port and confirmed that cancelling close preserved the edited project name, made no queue changes and never called Close.

## Three measured workflows

The following figures come from one automated run of the extracted Linux x86-64 bundle on a shared host. The editor was open, assets were local and the test prevented internet requests. Time includes user-interface interactions, saves and file creation. Do not treat this as a measure of a person's design speed or a guaranteed latency.

| Workflow | Start and finish | Wall time | Files checked |
| --- | --- | ---: | --- |
| Tip | Select Website checklist, edit headline, explanation and action, save and export | 2.069 s | tip.png · 2,217,063 bytes |
| Carousel | Duplicate that design to five pages, change four headlines, save and export | 2.438 s | carousel.zip · 12,069,554 bytes, five numbered JPEGs, five PNGs, five text files and manifest.json |
| Clip | Select Clay workshop, create a draft, save and export | 4.564 s | clip.mp4 · 2,534,749 bytes, silent H.264, 1080 × 1350, 150 frames, 30 fps, 5 seconds |

The test decoded the file metadata with ffprobe. A separate rich text test decoded the first frame and compared the formatted word in the PNG, PDF and video. Compression and font rasterisation affect edge pixels. This does not measure native video throughput, memory, dropped frames or cancellation.

## Storage, media and export contracts

| Responsibility | Interface and implementation |
| --- | --- |
| Project operations | The pure Go input port [application.Projects](../internal/application/studio.go) exposes List, Load, Save and Delete. The service checks the schema and passes the expected revision to Store. |
| Persistence | Store implements All, Get, Put and Remove. The [SQLite adapter](../internal/adapters/sqlite/store.go) owns persistence. A fake store exercises both document schemas, conflicts and unknown schemas in [application tests](../internal/application/studio_test.go). |
| Host adapters | The HTTP adapter mounts the project use cases. Wails request bindings call the same operations. Infrastructure imports are checked by [the boundary test](../architecture_test.go). |
| Media | The TypeScript scene, renderer and browser image decoders draw validated local assets. The publishing core validates the approved media and sends it through [Publisher](../internal/publishing/core/queue.go). The provider fixtures never issue live writes. |
| Export | [deliver](../frontend/src/export.ts) routes browser rendering to PNG, JPEG, WebP, PDF, ZIP, MP4 or editable JSON. [saveBlob](../frontend/src/platform.ts) downloads the result or sends bounded chunks to the [native exporter](../internal/adapters/native/export.go) through Begin, Append, Finish and Abort. Destination chooses a path. Notify can hand off a finished file. Video encoding runs on the client. A server renderer and native FFmpeg adapter are still open. |

## Reproduce the checks

Follow the [Linux test instructions](alpha-testing.md). Run the normal acceptance suite on a disposable database. To repeat these measurements and the optional example test, set STUDIO_EXAMPLE to the absolute path to Elcomware-Example.json, then run `bash packaging/acceptance.sh workflows`. The browser must support H.264 encoding. Playwright can use a local Chrome executable via STUDIO_BROWSER.

- The example check switches to French, edits the title, detail and call to action, replaces the image, undoes and redoes the change, then checks saved layers and both languages after reload. Touch input is emulated.
- The photo check replaces a full-bleed background, adjusts its focal point, zoom and overlay opacity, then tests undo, redo and offline reopen. The exported portrait and wide PNGs matched their editor canvas bytes.
- Visual review covered the clay workshop, courtyard stay, chair, supper, forest, interview, hand wash and architecture designs at feed size. These include split, full-bleed, framed, product, portrait and editorial compositions. The layout suite checked 196 size and language combinations. Physical phone review and commercial image clearance remain separate.
- The planner tests use local fixtures for four single-image adapters. A receipt from a fixture is never evidence of live publication. Account and billing tests use local outboxes and simulated provider responses. Paid activation, purchases, store restore and provider approval remain open.

