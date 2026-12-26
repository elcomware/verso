# Test Social Studio 1.0.0-alpha.10

For desktop or web tests, use a new data folder for the first pass. Keep a backup of older editable files. The private test build operates without a subscription. Do not use client or live posting credentials for this checklist.

## Android phone test

Open **Social-Studio-itel-P40-alpha.10.apk** from Downloads and tap **Update** over alpha.9. Keep the app and its data. With airplane mode enabled, open Studio and check for **Home** or your existing workspace. If you see SS-01, tap **Try again** and record the result. If the installer refuses the update, keep the original and record its exact message. This private build uses a development certificate. Guest projects stay on this device. Signed-in projects start local and can be synced by choice. Export an editable copy before removing the app or changing signing keys.

1. Choose **Use template** from Home. Tap the project title, choose **Edit caption**, make a change and close the panel. Tap the cloud save icon. Wait for **Saved locally**.
2. Close the app and reopen it offline. Confirm your caption is still there. Select a headline and tap the pencil. Check that the keyboard leaves the text and finish control reachable.
3. Tap the download icon at the top right, then **Save PNG**. The Android share sheet should open. Save a copy to a private destination, inspect the image and try cancelling a second export. No public post is needed.
4. With a connection, open **Free images** at the bottom. Search for beach. Try Openverse, Wikimedia Commons and the Art Institute of Chicago individually. Add one photo. Try **Retry failed sources** on a partial result. Report the provider and any error separately from offline editing.
5. Record the phone model, Android and WebView versions, any unexpected change after rotation, and the first step that did not work. Keep private artwork and credentials out of screenshots.
6. Open **Layers**, duplicate an object and paste a copy on another page. Make a folder and move it. Drag corner and side handles, crop a photo live, change **Backgrounds → Page colour** and confirm a page deletion can be undone.
7. Open **Video**, import a short clip, move **Trim start**, adjust **Clip length**, press **Done** and play it. Try MP4 only if an encoder is available. Use the arrow at the top left to return to the canvas.

8. In Home choose **Plans** and preview Free. Inspect a Mini pack, open the plan comparison, then preview Mini and try the same pack. Repeat with Max and Ultimate. No card is needed.
9. Rotate between portrait and landscape. Verify that you can still reach navigation, the text toolbar, preview, play and the close control. Check the same project on a tablet if available.

10. Tap the network name above the design. Pick **TikTok**, then **Vertical video**. Apply it. Open **Video**, tap **TikTok**, select **YouTube** and keep **Shorts**. Apply and return to the canvas. The network should read **YouTube** and the size should still be 1080 × 1920. Save and reopen offline.
11. Try **LinkedIn → Link preview**. Close without applying and check that the original returns. Then apply and undo. Nothing should appear in Planner. Check **Templates** and **Quick Create → Prepare for** as well.

See [alpha.10 results](alpha10-verification.md). For a private same-account trial use [account setup](accounts.md). No external service was deployed.

## Repeat the automated Linux checks

Build the frontend, then use the following commands from the repository root with Go 1.26, Chrome, FFmpeg and curl on the path.

```sh
mkdir -p bin
CGO_ENABLED=0 go build -tags server,production -o bin/social-studio-server .
STUDIO_BROWSER="$(command -v google-chrome)" bash packaging/acceptance.sh
python3 packaging/scrum.py --check
```

The runner creates disposable stores and uses local account and provider fixtures. Set STUDIO_PORT to an unused local port. The default is 7891. Evidence files go to frontend/test-results. A Linux browser run cannot establish real window-manager behavior or touchscreen hardware support.

## Creator test

1. Start with a fresh profile. On the web choose Start designing. On desktop or mobile confirm Home opens directly without creating a project. Try a blank canvas. Use **Insert** to add a text layer, then undo. Return to Projects and review a starter in French. Open it, replace its photo, adjust zoom and crop, then save and reopen. Check all 14 starters at portrait and cover sizes. Check both languages and verify the actual exported file.
2. Rename your workspace in Settings and change the profile picture under Account. Confirm the exported artwork is unchanged. In the canvas choose **Brand**. Enter your own brand name, optional logo, colours and font. Apply to the active page or whole project, then save the default. Restart offline. A new project should use the default. A previously saved one should retain its own appearance.
3. Double-click a headline or select it and choose the pencil. Type two lines. Select one word and apply italic and an accent. Finish editing and save. Check that the other language is intact after reopening. Test an accented word and an emoji.
4. In **Insert** add text, a rectangle, an ellipse, a line and a picture. Drag a layer, resize from the lower-right corner, nudge using arrows or Shift+arrows, rotate and adjust opacity. In **Layers**, select a covered layer, change its order, hide it and lock it. Confirm undo and redo.
5. In **More → Background packs** import a Studio JSON pack or make a collection from images. Use one, adjust the overlay in **Backgrounds**, export the pack, remove it and reopen the project. Check that the saved image remains intact. Reimport the pack. Edit a copied template and confirm its source is unchanged.
6. Export PNG, JPEG and WebP, then PDF, ZIP and editable JSON with two pages. Test an MP4 with audio, then mute it and check the output on supported hardware. Check the language, page order, pixel dimensions and line breaks. Transfer the editable file to a different host.
7. Prepare a manual handoff to two destinations, cancel one, restart the host and verify queue status. Check that accounts start disconnected and that no network delivery occurs.

8. Choose **Free images**. Clear all sources and select **Openverse**. Confirm that each picture gives its origin and licence. Try a combination of services, then return to the offline library. Check the captions after reopening.
9. From a five-page carousel, try **Templates**, **Brand**, **More → Resize design** and **Project options → Edit caption**. Dismiss with Escape. Confirm one editor remains and the project does not change. Open an old `#advanced` bookmark and check that the address resolves to `#canvas`.
10. In Motion try **Stock** and **Saved**. Return to Canvas using **Text**. Check that saving, editing and undo use the same project.

## Host and commerce checks

- Follow the [shared account walkthrough](accounts.md). Two independent installations should resolve the same verified email to the same account. A change of profile must protect local projects, publishing channels and the queue. A stale editor must reload, without replaying a save. Simulated grants cover activation, restore, sign-out and unlinking. Verify billing with an approved Freemius sandbox product before considering production.
- Each template photograph was generated for the collection. Review the visuals, facts, times, caption and alt text before publishing. Changing a photo does not regenerate the alt text.

- Check the [native guide](native.md) per platform. Record the commit, device, OS version, steps, output and any error with private data removed. The simulator and virtual desktop checks do not replace a physical-device test.
- Use [Freemius sandbox instructions](monetization.md) only with an authorised test product. Verify five pages on Free, six on Mini, motion export on Max, publishing permission on Ultimate and the complete six-page editable backup after deactivation. Check that expired automatic jobs cannot send. Verify [pack delivery](kits.md) independently.
- A green build is evidence of compilation and the listed automated checks. Keep [Scrum acceptance](scrum-audit.md) separate from build status.
