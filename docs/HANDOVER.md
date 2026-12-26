# Continuation guide · 1.0.0-alpha.3 in development

Work from a fresh checkout of **elcomware/social-studio** on **main**. The repository is private because docs contains the original brand pack. Read this file and the latest build run before changing code. Keep project data and publishing credentials out of Git. Push small tested checkpoints and update this guide as gates change.

## Decisions to preserve

- Build the desktop, web and mobile adapters together. Use Wails 3.2.0 and pure Go with package boundaries. Keep React, TypeScript and local fonts in a single editor. Core packages must stay free of Wails, HTTP and database drivers.
- Render a Social Studio title bar with the same controls on Linux, Windows and macOS. The native window is frameless. The OS handles movement, resizing and file pickers. Browsers and phones retain their own system controls.
- New projects must be neutral. Preserve old Elcomware examples and their logo assets. Never inject a company logo or URL into someone else’s work. Keep content in English and French independently editable.
- Posting requires an explicit per-account decision for that image and copy. Never publish a real post as a verification step without the owner's express authorisation for that destination and content.

## Previous private alpha.2 checkpoint

The [source build](https://github.com/elcomware/social-studio/tree/491c863613302b73823cd2d03019fad018643043) has a [dedicated Actions run](https://github.com/elcomware/social-studio/actions/runs/51882847720). Older drafts can have different capabilities under the same alpha version. Identify packages by their source revision. Review [the creator checklist](alpha-testing.md), [kits](kits.md), [sales plan](monetization.md) and [licensing switches](freemius-adapter.md).

The [Scrum audit](scrum-audit.md) now covers 135 stories and 575 points in 27 sprints. See S21–25 for identity, accounts, photo templates, distribution and pack sales. The [visual identity](studio-identity.md) is separate from customer projects. Do not declare the roadmap complete based on local tests.

## Where to continue

The [technical spec](Elcomware-Social-Studio-Specification.pdf), [Scrum workbook](Elcomware-Social-Studio-Backlog.xlsx) and [JSON](backlog.json) describe the full roadmap. A planned story is not evidence of completion.

1. Check [Actions](https://github.com/elcomware/social-studio/actions/workflows/alpha.yml) for the current code revision. Confirm each artifact and save its test evidence separately. Fix failed jobs before declaring native readiness.
2. Repeat the workflows in [native.md](native.md) on the target machines. Verify keyboard close, drag, edges, minimise, restore, quit during queued delivery, restart, offline editing, exports and sharing. Verify the final exported image in both languages. Record unsupported codecs per device.
3. Check [publishing.md](publishing.md). Keep provider tests on local fixtures until authorised accounts exist. Test a single approved image and verify its remote receipt before enabling an account. Add hosted authentication, tenant isolation and a durable always-on deployment before multi-user use.
4. Continue with accessible editing, more background variants, per-site validation, carousel and video publishing. Validate the single-user licence pilot before building shared account ownership, verified purchases and restores. Preserve working export and scheduling tests.

## Evidence at alpha.2

- Built the Linux desktop and local web service. Cross-compiled Windows x64 and a macOS Apple Silicon test bundle. Check the linked workflow for remaining platform jobs and attestations. Physical devices still need testing.
- Compared PNG output from two saved legacy projects in Chromium. Both reference files matched. Brand changes, blank canvas, appearance isolation, library import, removal, template reuse, mixed text formatting, geometry, locking and undo passed browser checks. All 84 starter layout checks passed.
- Go billing tests use simulated responses. Verified direct checkout destinations with example IDs and intercepted navigation. Free limits, Pro activation, preserving all six pages after downgrade and refusing dispatch after access loss were tested without any transaction. No seller dashboard changes or live pack delivery.


- Go SQLite and endpoint tests, publishing fixture tests, Wails binding tests, editor build and model tests passed locally.
- Chromium verified edit, save and reload, two-page PDF and ZIP, PNG, JPEG, WebP, editable JSON and silent MP4. A two-destination manual queue and single cancellation passed. The phone viewport passed resize and language changes.
- Desktop control interactions and the pending delivery prompt passed in a simulated host. A simulated host does not establish that each operating system handles window operations correctly.
- No live posts, public deployment, app-store submission or device sign-off. No data sync between installations.

