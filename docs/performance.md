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

Measurements used the [extracted R6 editor](HANDOVER.md#linux-owner-control), Chromium 158.0.8127.0 with GPU acceleration disabled, Linux x64 and disposable profiles. The phone column is touch emulation at 2× pixel density. Run each of `performance-home`, `performance`, `performance-reopen` and `wizard-performance` via the acceptance script with `STUDIO_BENCH_LAYOUT=laptop` and then `phone`. Repeat the editor test three times. The two Home control windows were staggered and their idle windows overlapped. The last phone timing overlapped other verification. This is a shared host.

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

- Home starts at navigation on a fresh Chromium profile with the loopback server already running. It ends when the Carousel control is actionable, fonts are ready and two animation frames have passed. Report the nearest-rank p95 across 20 cold profiles. This excludes browser process startup and OS cache eviction. On Linux sum RSS across Chromium processes reported by DevTools after 60 seconds on the final Home screen. This includes shared pages more than once and excludes the test harness and separate server.
- Import a 10-page English/French campaign. Every 1080 × 1350 page has 30 visible layers including a photograph. Time 100 keyboard headline replacements on each profile from beforeinput to two animation frames after the board canvas updates. Count distinct animation frames with canvas updates during each of ten 24-step mouse or touch drags. Check each endpoint, save locally and verify both languages.
- Time the final Save action through verification. Match the English PNG byte for byte against the canvas. Parse all ten PDF page sizes and independently rasterise each page in Poppler at thumbnail scale. Reject blank output.
- For video, call the production browser exporter directly. Encode ten three-second scenes at 1080 × 1920 and 30 fps with a spoken line and a burned caption starting 100 ms after every cut. Time through download. Then check H.264 metadata and decode all 900 frames plus audio separately. Verify nine cuts and ten caption onsets. Compare each onset to the first decoded voice sample reaching 1000 in absolute signed 16-bit amplitude, accounting for stream start times.

See the [desktop encoder](desktop-encoder.md) for the independent FFmpeg test.
