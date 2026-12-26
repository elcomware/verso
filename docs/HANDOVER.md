# Continuation guide · 1.0.0-alpha.1

Work from a fresh checkout of **elcomware/social-studio** on **main**. The repository is private because docs contains the original brand pack. Read this file and the latest build run before changing code. Keep project data and publishing credentials out of Git. Push small tested checkpoints and update this guide as gates change.

## Decisions to preserve

- Build the desktop, web and mobile adapters together. Use Wails 3.2.0 and pure Go with package boundaries. Keep React, TypeScript and local fonts in a single editor. Core packages must stay free of Wails, HTTP and database drivers.
- Render an Elcomware title bar with the same controls on Linux, Windows and macOS. The native window is frameless. The OS handles movement, resizing and file pickers. Browsers and phones retain their own system controls.
- Focus on restrained, editable, branded background designs and readable posts. Use the supplied Elcomware archive. Keep content in English and French independently editable.
- Posting requires an explicit per-account decision for that image and copy. Never publish a real post as a verification step without the owner's express authorisation for that destination and content.

## Where to continue

The [technical spec](Elcomware-Social-Studio-Specification.pdf), [Scrum workbook](Elcomware-Social-Studio-Backlog.xlsx) and [JSON](backlog.json) describe the full roadmap. A planned story is not evidence of completion.

1. Check [Actions](https://github.com/elcomware/social-studio/actions/workflows/alpha.yml) for the current code revision. Confirm each artifact and save its test evidence separately. Fix failed jobs before declaring native readiness.
2. Repeat the workflows in [native.md](native.md) on the target machines. Verify keyboard close, drag, edges, minimise, restore, quit during queued delivery, restart, offline editing, exports and sharing. Verify the final exported image in both languages. Record unsupported codecs per device.
3. Check [publishing.md](publishing.md). Keep provider tests on local fixtures until authorised accounts exist. Test a single approved image and verify its remote receipt before enabling an account. Add hosted authentication, tenant isolation and a durable always-on deployment before multi-user use.
4. Continue the backlog with layer-level layout, accessible editing, further background variants, per-site validation, carousel and video publishing. Preserve working export and scheduling tests.

## Evidence at this checkpoint

- Go SQLite and endpoint tests, publishing fixture tests, Wails binding tests, editor build and model tests passed locally.
- Chromium verified edit, save and reload, two-page PDF and ZIP, PNG, JPEG, WebP, editable JSON and silent MP4. A two-destination manual queue and single cancellation passed. The phone viewport passed resize and language changes.
- Desktop control interactions and the pending delivery prompt passed in a simulated host. A simulated host does not establish that each operating system handles window operations correctly.
- No live posts, public deployment, app-store submission or device sign-off. No data sync between installations.

