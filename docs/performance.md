# EW-041 · Browser measurements

## Acceptance limits

Compare each device independently. Use a fresh, quiet session and record the OS, hardware, build, browser and rendering backend. Keep phone emulation separate from physical device results. Report the empty browser and private memory alongside browser process-tree RSS. Subtracting the empty baseline would change the criterion.

| Measurement | Required result |
| --- | --- |
| Home p95 over 20 starts | ≤ 3 s |
| Idle browser process-tree RSS after 60 s | ≤ 250 MB |
| Edit p95 over 100 edits | ≤ 100 ms |
| Minimum drag rate over 10 passes | ≥ 50 fps |
| Verified PNG | ≤ 2 s |
| Verified ten-page PDF | ≤ 15 s |
| Thirty-second MP4 | ≤ 120 s |
| Maximum voice offset | ≤ 33.3 ms |

## Editor benchmark · 28 December 2026

Linux x64, Chromium 158.0.8127.0, GPU disabled, fresh local profiles. The first pass used the intermediate editor after the typing and drag changes. The second used the integrated preview before final navigation copy changes. The same 100-input and ten-drag workloads ran on both. The phone is a touch emulation at 2×. These figures do not measure GTK or a physical phone.

| Workload | 1440 × 950 | 360 × 806 |
| --- | ---: | ---: |
| Edit p95, first / second | 28.0 / 29.3 ms | 28.7 / 29.8 ms |
| Median drag rate, first / second | 60.0 / 60.0 fps | 53.1 / 47.1 fps |
| Minimum drag rate, first / second | 33.7 / 34.5 fps | 35.4 / 28.8 fps |
| Drags below 50 fps, out of 20 | 4 | 9 |
| Whole browser RSS 10 s after 10 reopens | 551.4 / 551.3 MB | 517.0 / 506.9 MB |
| Remaining canvas elements at rest | 0 / 0 | 0 / 0 |
| Home p95 across 20 starts, first pass | 511.2 ms | 484.7 ms |
| Empty browser / Home after 60 seconds, first pass | 309.8 / 410.0 MB | 306.1 / 383.4 MB |

Desktop edit p95 returned to the range of the R5 controls. The R6 rerun before changes was 52.9 ms. Relational selectors around the finder and pagination controls caused style work for unrelated input. Narrowing those selectors and retaining the existing inline text node reduced that work. The typing-flow test covers the DOM node, selection, accented composition, line breaks and cancelling an edit across Write and Design.

The drag path now moves the grip without laying out the entire preview. It isolates guides and defers autosaves during active movement. The minimums remain below target. Process RSS includes a large browser baseline. No canvas elements remained after returning home, but desktop RSS rose relative to R6. Do not infer that the entire editor uses less memory from the poster, thumbnail and buffer changes. Capture a native trace on representative hardware before closing EW-041.

### Check after the architecture changes

Measured in separate Linux Chromium 158 sessions with GPU acceleration disabled and other test runners idle. The phone column uses a 2× emulated viewport. Each run edits text 100 times, drags ten times and checks the exported PNG and all ten PDF pages. A separate fresh session reopens the project ten times.

| Measurement | 1440 × 950 | 360 × 806 |
| --- | ---: | ---: |
| Edit p95 | 29.0 ms | 23.2 ms |
| Drag median | 60.0 fps | 53.1 fps |
| Drag minimum | 60.0 fps | 43.6 fps |
| Passes below 50 fps | 0 of 10 | 3 of 10 |
| Verified PNG | 217 ms | 216 ms |
| Verified ten-page PDF | 586 ms | 537 ms |
| Browser process tree RSS 10 seconds after reopening | 530.0 MB | 511.4 MB |
| Canvases left on Home | 0 | 0 |

The phone minimum still misses the drag target. The reopen measurement includes the browser and its renderer processes and uses a different interval from the 60-second idle target. Keep the native memory and drag checks open.

Repeat with the production frontend and loopback server. Use fresh profiles for performance, performance-reopen, performance-home and wizard-performance with STUDIO_BENCH_LAYOUT set to laptop and phone, one layout at a time. Keep other test runners idle for timing.

## Linux owner control · 28 December 2026

Measurements used the extracted R6 editor, Chromium 158.0.8127.0 with GPU acceleration disabled, Linux x64 and disposable profiles. The phone column is touch emulation at 2× pixel density. Run each of `performance-home`, `performance`, `performance-reopen` and `wizard-performance` via the acceptance script with `STUDIO_BENCH_LAYOUT=laptop` and then `phone`. Repeat the editor test three times. The two Home control windows were staggered and their idle windows overlapped. The last phone timing overlapped other verification. This is a shared host.

| Measurement | 1440 × 950 | 360 × 806 |
| --- | ---: | ---: |
| Home ready p95 over 20 starts | 467.1 ms | 396.2 ms |
| Empty browser RSS after 60 s | 308.7 MB | 304.4 MB |
| Home browser RSS after 60 s | 398.7 MB | 388.8 MB |
| Home private memory after 60 s | 81.7 MB | 74.4 MB |
| Edit p95 for 100 inputs, three runs (ms) | 49.2 / 50.7 / 45.0 | 24.6 / 24.5 / 31.2 |
| Median fps in each ten-drag run | 60 / 60 / 60 | 53.1 / 53.1 / 53.1 |
| Minimum fps in each run | 57.5 / 51.1 / 51.1 | 51.1 / 41.8 / 29.4 |
| Drags under 50 fps | 0 of 30 | 3 of 30 |
| Home RSS 10 s after 10 reopens | 525.7 MB | 511.0 MB |
| Canvases left on each return | 0 | 0 |
| First wizard open | 327.5 ms | 327.7 ms |
| Wizard typing p95, EN / FR | 31.7 / 31.8 ms | 31.9 / 31.5 ms |
| Headline reroll p95 | 31.0 ms | 31.0 ms |
| Review reopen p95 | 51.2 ms | 34.2 ms |

The large-image regression test uses a synthetic 4096 × 4096 photo. The prior implementation decoded it 22 times over the interaction, and the revised path decoded it once. The largest repeat copy covered 3.3% of the surface and no scratch pixels remained at release. Escape, lost capture, pointer cancellation, blur, a single undo step, redo, autosave and saved coordinates all passed. All three runs verified matching PNG bytes and ten nonempty PDF pages.

The wizard test released 13 preview bitmaps per layout. With natural collection and two seconds idle, heap usage rose from 12.9 to 20.7 MB on desktop and from 13.0 to 18.1 MB in phone emulation across twelve cycles. Listener and node readings rose before collection. The separate eighteen-cycle lifecycle test after collection held at 1,032 nodes, 592 listeners and two documents. Heap rose by 375,928 bytes. Longer runs are needed. Idle browser RSS still exceeds 250 MB. Whole-process RSS includes shared pages.

Two contemporaneous R5 desktop runs measured 29.1 and 29.3 ms edit p95, with minimum drag speed 44.5 fps in each. The R6 desktop typing regression is reproducible. Turning proofing off yielded 51.0 ms in a diagnostic run. Closing the outline measured 35.6 ms and closing the inspector measured 44.1 ms in separate single runs. These changes affect layout and canvas size. Profile the desktop view before attributing the difference to one component. Keep EW-041 open for the edit regression, idle memory, variable phone drag rate and physical hardware tests.

## R7 private build · 28 December 2026

The [R7 owner package](HANDOVER.md#linux-owner-control) contains the same desktop and server executable bytes used for the verification below. Active timing passes ran sequentially on a shared Linux x86-64 host in Chromium 158.0.8127.0 with software rendering. The phone column uses touch emulation with 2× pixel density. Each timing run used fresh profiles. Treat the measurements as observations on this host. Hardware and browser load differ from earlier sessions.

| Workload | 1440 × 950 | 360 × 806 |
| --- | ---: | ---: |
| Design edit p95 over 100 inputs | 82.0 ms | 52.4 ms |
| Drag median over ten passes | 29.7 fps | 44.5 fps |
| Slowest drag | 20.0 fps | 31.3 fps |
| Passes below 50 fps | 10 of 10 | 8 of 10 |
| Verified PNG | 408 ms | 374 ms |
| Verified ten-page PDF | 996 ms | 1,768 ms |
| Browser RSS ten seconds after ten reopens | 488.6 MB | 514.0 MB |
| Canvases left on Home at rest | 0 | 0 |
| Four new portrait previews, median over 20 batches | 114.0 ms | 82.7 ms |
| Four new portrait previews, p95 | 308.3 ms | 126.7 ms |
| JS heap after collection, first / last batch | 7.52 / 8.64 MB | 7.68 / 8.65 MB |

Home took 2.10 seconds at p95 across 20 desktop profiles. After 60 seconds the browser process tree used 408.9 MB RSS on Home and 309.8 MB on a blank control. Private memory was 157.1 MB and 85.9 MB respectively. Other validation work overlapped the idle windows. The 250 MB RSS target and the 50 fps drag floor remain unmet.

One earlier run observed a PUT between undo and the live drag assertion. The timing did not establish whether it began before the preview. Three later runs passed, including two consecutive runs on the packaged server build. The clock-controlled tests cover overlapping previews, cancellation and replacement of a queued write on drop. Keep monitoring the timing under load.

The portrait test starts in the warm People gallery with four results. It measures the click through one animation frame after all four replacement bitmaps finish. The slowest desktop batch took 597 ms. There were two documents throughout and 13 additional registered listeners at the end of each run. No project was saved. Repeat with `portrait-performance` alongside the [generator tests](design-generator.md#verification). The gallery and executable sizes include other assets, while the 40 reusable person paths occupy 7,624 bytes in the source file.

### Long manuscript comparison

A separate typing experiment used 200 pages, 799 blocks and 100 key events in the final paragraph, with three fresh desktop profiles per implementation. Comparing the medians of the three p95 values, synchronous input handling fell from 207.0 to 43.1 ms. Time through two frames fell from 262.6 to 209.6 ms. Post-edit JavaScript heap fell from 18.90 to 16.74 MiB. Added DOM nodes fell from 100 to zero. This experiment compared the change during development. It measured a different workload from the Design test. The two-frame delay is still high.

### Linux native evidence

The extracted desktop application passed the Wails save check, window operations, restart, both language edits, file chooser cancellation and canvas/preview comparisons against 1080 × 1350 PNG exports. Three isolated campaigns retained SQLite and media after an interrupted update, upgrade and rollback. The baseline was the preceding branch build at `8bf29ed`. This does not establish backwards compatibility for new vector layers in an older editor.

The native silent 1080 × 1920 H.264 export passed checks for 450 consecutive timestamps at 30 fps with caption transitions at frames 150 and 300. Cancellation left no temporary output. Encoding the 15-second fixture took 152.7 seconds including the chooser. The 30-second video and audio timing targets require separate tests.

The desktop lab used Xvfb, GTK 4 and WebKitGTK 6.0 with software rendering. The isolated test container could not run the nested WebKit sandbox, so the lab wrapper disabled it for local fixtures only. The distributed launcher does not change that setting. The video and migration checks also used the software compositing fallback. Physical GPU, Wayland and normal sandbox behaviour on the target desktop remain unverified. Keep EW-041 open.

## Reproduce locally

Build the frontend and production loopback server as in [native checks](native.md). This run used Node 24.24, FFmpeg 7.1.6 and Poppler 26.05. Use the project's installed frontend dependencies, Chromium with H.264 and AAC or Opus WebCodecs support, FFmpeg with the flite filter and slt voice, ffprobe and Poppler pdftoppm. Set STUDIO_BROWSER to the local browser executable if needed. From the repository root, run the profiles sequentially.

```sh
for layout in laptop phone; do
  STUDIO_RESULTS="$(mktemp -d)" STUDIO_BENCH_LAYOUT="$layout" bash packaging/checks/acceptance.sh \
    performance-home performance performance-reopen performance-video wizard-performance
done
```

Use a different absolute STUDIO_RESULTS directory for each repeat. The default is frontend/test-results. Each suite writes one JSON file per layout, including raw observations. The disposable host and browser profiles keep the test separate from personal projects. Network requests outside loopback are blocked. Correctness failures stop the suite. Record slow measurements even if outside the reference budgets.

## Method

- Home starts at navigation on a fresh Chromium profile with the loopback server already running. It ends when the New content control is actionable, fonts are ready and two animation frames have passed. Report the nearest-rank p95 across 20 cold profiles. This excludes browser process startup and OS cache eviction. On Linux sum RSS across Chromium processes reported by DevTools after 60 seconds on the final Home screen. This includes shared pages more than once and excludes the test harness and separate server.
- Import a 10-page English/French campaign. Every 1080 × 1350 page has 30 visible layers including a photograph. Time 100 keyboard headline replacements on each profile from beforeinput to two animation frames after the board canvas updates. Count distinct animation frames with canvas updates during each of ten 24-step mouse or touch drags. Check each endpoint, save locally and verify both languages.
- Time the final Save action through verification. Match the English PNG byte for byte against the canvas. Parse all ten PDF page sizes and independently rasterise each page in Poppler at thumbnail scale. Reject blank output.
- For video, call the production browser exporter directly. Encode ten three-second scenes at 1080 × 1920 and 30 fps with a spoken line and a burned caption starting 100 ms after every cut. Time through download. Then check H.264 metadata and decode all 900 frames plus audio separately. Verify nine cuts and ten caption onsets. Compare each onset to the first decoded voice sample reaching 1000 in absolute signed 16-bit amplitude, accounting for stream start times.

See the [desktop encoder](desktop-encoder.md) for the independent FFmpeg test.
