# Test Social Studio 1.0.0-alpha.5

Use a new data folder for the first pass. Keep a backup of older editable files. The private test build operates without a subscription. Do not use client or live posting credentials for this checklist.

## Repeat the automated Linux checks

Build the frontend, then use the following commands from the repository root with Go 1.26, Chrome, FFmpeg and curl on the path.

```sh
mkdir -p bin
CGO_ENABLED=0 go build -tags server,production -o bin/social-studio-server .
STUDIO_BROWSER="$(command -v google-chrome)" bash packaging/acceptance.sh
(cd frontend && STUDIO_BROWSER="$(command -v google-chrome)" node tests/motion-audio.e2e.mjs)
python3 packaging/scrum.py --check
```

The runner creates disposable stores and uses local account and provider fixtures. Set STUDIO_PORT to an unused local port. The default is 7891. Evidence files go to frontend/test-results. A Linux browser run cannot establish real window-manager behavior or touchscreen hardware support.

## Creator test

1. Start with a fresh profile. Check the landing page, choose Start designing and confirm the desk opens without creating a project. Try a blank canvas. Use **Insert** to add a text layer, then undo. Return to Projects and review a starter in French. Open it, replace its photo, adjust zoom and crop, then save and reopen. Check all 14 starters at portrait and cover sizes. Check both languages and verify the actual exported file.
2. In **Brand** choose another workspace appearance. Confirm the exported artwork is unchanged. Enter your own brand name, optional logo, colours and font. Apply to the active page or whole project, then save the default. Restart offline. A new project should use the default. A previously saved one should retain its own appearance.
3. Double-click a headline or select it and choose the pencil. Type two lines. Select one word and apply italic and an accent. Finish editing and save. Check that the other language is intact after reopening. Test an accented word and an emoji.
4. In **Insert** add text, a rectangle, an ellipse, a line and a picture. Drag a layer, resize from the lower-right corner, nudge using arrows or Shift+arrows, rotate and adjust opacity. In **Layers**, select a covered layer, change its order, hide it and lock it. Confirm undo and redo.
5. In **Backgrounds → My background packs** import a Studio JSON pack or make a collection from images. Use one, adjust the overlay in **Backgrounds**, export the pack, remove it and reopen the project. Check that the saved image remains intact. Reimport the pack. Edit a copied template and confirm its source is unchanged.
6. Export PNG, JPEG and WebP, then PDF, ZIP and editable JSON with two pages. Test an MP4 with audio, then mute it and check the output on supported hardware. Check the language, page order, pixel dimensions and line breaks. Transfer the editable file to a different host.
7. Prepare a manual handoff to two destinations, cancel one, restart the host and verify queue status. Check that accounts start disconnected and that no network delivery occurs.

## Host and commerce checks

- Follow the [shared account walkthrough](accounts.md). Two independent installations should resolve the same verified email to the same account. A change of profile must protect local projects, publishing channels and the queue. A stale editor must reload, without replaying a save. Simulated grants cover activation, restore, sign-out and unlinking. Verify billing with an approved Freemius sandbox product before considering production.
- Each template photograph was generated for the collection. Review the visuals, facts, times, caption and alt text before publishing. Changing a photo does not regenerate the alt text.

- Check the [native guide](native.md) per platform. Record the commit, device, OS version, steps, output and any error with private data removed. The simulator and virtual desktop checks do not replace a physical-device test.
- Use [Freemius sandbox instructions](monetization.md) only with an authorised test product. Verify five pages on Free, six on Pro and the complete six-page editable backup after deactivation. Check that expired automatic jobs cannot send. Verify [pack delivery](kits.md) independently.
- A green build is evidence of compilation and the listed automated checks. Keep [Scrum acceptance](scrum-audit.md) separate from build status.

## Repeat the browser tests

Build the frontend first, then build the embedded loopback server. Use a fresh server data directory for each test listed below. Run from the repository root with Chromium installed through Playwright or set `STUDIO_BROWSER` to a local Chromium executable.

```bash
set -eu
mkdir -p bin
npm --prefix frontend ci
npm --prefix frontend run build
go build -tags server -o bin/test-server .
for test in desk studio canvas kits access; do
  data=$(mktemp -d)
  bin/test-server -data "$data" &
  pid=$!
  trap 'kill "$pid" 2>/dev/null || true' EXIT
  (cd frontend && node "tests/$test.e2e.mjs")
  kill -INT "$pid"
  wait "$pid" || true
  trap - EXIT
done
(cd frontend && node tests/window.e2e.mjs && node tests/layouts.e2e.mjs && node tests/accounts.e2e.mjs)
```

The test account and plan fixtures run without external purchases. The layout suite covers fourteen templates, seven ratios and two languages. It checks dimensions and text bounds, photo copy collisions and resize round trips, leaving visual review to the tester.
