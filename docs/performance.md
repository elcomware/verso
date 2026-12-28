# EW-041 · Browser measurements

## Screen review 03 · 28 December 2026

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

Repeat with the production frontend and loopback server. Use fresh profiles for performance, performance-reopen, performance-home and wizard-performance with STUDIO_BENCH_LAYOUT set to laptop and phone, one layout at a time. Keep other test runners idle for timing.

## Verso R6 · 28 December 2026

Measurements used the [extracted R6 editor](verso-r6-verification.md), Chromium 158.0.8127.0 with GPU acceleration disabled, Linux x64 and disposable profiles. The phone column is touch emulation at 2× pixel density. Run each of `performance-home`, `performance`, `performance-reopen` and `wizard-performance` via the acceptance script with `STUDIO_BENCH_LAYOUT=laptop` and then `phone`. Repeat the editor test three times. The two Home control windows were staggered and their idle windows overlapped. The last phone timing overlapped other verification. This is a shared host.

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

## Verso R5 · 27 December 2026

The extracted [R5 editor](verso-r5-verification.md) ran in Chromium 158 on Linux x64 with GPU acceleration disabled. The phone profile is a touch emulation at twice the pixel density. The two Home benchmarks ran concurrently with separate browser instances and 20 cold navigations each. The drag and repeated opening tests ran one profile at a time.

| Measurement | 1440 × 950 | 360 × 806 |
| --- | ---: | ---: |
| Home ready p95 | 522.9 ms | 583.6 ms |
| Empty browser RSS after 60 s | 309.3 MB | 304.7 MB |
| Home browser RSS after 60 s | 395.2 MB | 383.1 MB |
| Home private memory after 60 s | 102.2 MB | 75.4 MB |
| Edit p95, 100 inputs | 30.4 ms | 26.8 ms |
| Median of 10 drags | 60 fps | 53.1 fps |
| Slowest drag | 53.1 fps | 32.1 fps |
| Home RSS 10 s after 10 reopen cycles | 548 MB | 510.1 MB |
| Remaining canvas nodes on every return | 0 | 0 |

No forced garbage collection or reloading was used between reopen cycles. Process-tree RSS includes shared pages and the empty control already exceeds the 250 MB goal. The raw budget still applies. The 50 fps minimum was missed on two of the ten emulated phone drags. EW-041 stays open pending further memory and frame-time work and physical-device evidence. The benchmark also matched the rendered PNG to the canvas and rendered all 10 PDF pages in each profile.

## R4 · 27 December 2026

The [private R4 application](sivora-r4-verification.md) moves the project gallery off Home. Home retained zero canvas elements after each recorded return. The thumbnail test retained five bounded covers for large projects and restored the full four-page project on open. The drag regression checked real moving pixels, cancellation, history and persisted coordinates. The largest observed copy in its top-layer test was 3.5% of the stage.

These are Chromium 158 measurements on shared Linux x86-64, with software rendering and no accelerated video encoder. The laptop viewport was 1440 × 950 at 1×. The touch viewport was 360 × 806 at 2×. Other tests overlapped some first measurements. Repeat runs are shown separately. Neither profile is physical phone evidence.

| Observation | Laptop layout | Emulated phone |
| --- | ---: | ---: |
| Home p95 across 20 fresh navigations | 432.4 ms | 507.4 ms |
| Home whole browser RSS after 60 s | 394.3 MB | 382.0 MB |
| Empty control whole browser RSS after 60 s | 307.9 MB | 305.1 MB |
| Home private memory | 140.1 MB | 72.6 MB |
| Home proportional set size | 218.0 MB | 145.4 MB |
| Largest sampled RSS across ten project visits, first / repeat | 637.9 / 659.2 MB | 591.2 / 592.9 MB |
| Ten seconds after the last visit, first / repeat | 550.9 / 564.0 MB | 512.6 / 515.5 MB |
| Edit p95 across 100 changes, first / repeat | 29.1 / 30.9 ms | 31.5 / 31.0 ms |
| Median drag speed, first / repeat | 60 / 60 fps | 53.1 / 53.1 fps |
| Slowest of ten drags, first / repeat | 57.5 / 57.5 fps | 47.6 / 31.4 fps |
| Drags at or above 50 fps, both runs | 20 of 20 | 18 of 20 |
| PNG download / verified | 154.2 / 254.4 ms | 117.1 / 213.1 ms |
| PDF download / verified | 337.6 / 532.4 ms | 411.4 / 644.1 ms |
| 30 s H.264 and Opus export | 6.01 s | 5.29 s |
| Maximum speech and caption onset difference | 0.1 ms | 0.1 ms |

The browser video timing covers 900 frames with ten spoken cues. It is separate from the native two-clip test. The 250 MB absolute RSS goal remains open. The empty process tree alone exceeded that budget. The settled measurements improved against R3 but the sampled peaks rose. Two emulated touch drags fell below 50 fps. Investigate retained browser surfaces and input-to-paint delays on actual devices. Do not infer broad speedups from isolated runs.

Repeat with separate output directories per layout and run. Use the existing benchmark commands below with performance-home, performance, performance-reopen and performance-video.

## Sivora · 27 December 2026

The first Sivora ZIP (afe241de) and the R3 publishing build (be090106) ran on the same shared Linux x86-64 host. Chromium 158.0.8127.0 used software rendering, 1440 × 950 at 1× and a touch-emulated 360 × 806 at 2×. This is a browser benchmark. Running two layouts on a Linux server does not measure a physical phone.

### Ten visits to the same saved design

Open a five-page Coastal Forms project, go to Projects, return to Home and repeat. The initial visit and nine reopens use the same saved ID. Sample after each transition and again ten seconds after the final Home visit. Do not force garbage collection or restart the browser between visits.

| Whole browser RSS | Laptop layout | Phone layout |
| --- | ---: | ---: |
| First ZIP, largest sample | 956.5 MB | 668.7 MB |
| First ZIP, ten seconds later | 716.6 MB | 652.9 MB |
| R2 after preview changes, largest sample | 632.8 MB | 587.1 MB |
| R2 ten seconds later | 576.5 MB | 540.5 MB |
| R3 with social previews, largest sample | 616.3 MB | 580.7 MB |
| R3 ten seconds later | 572.9 MB | 538.4 MB |

These are sampled peaks for individual runs. Total RSS counts some shared memory more than once. The R3 settled private-memory readings were 234.8 MB and 202.3 MB. Each Home visit had four canvases and each editor visit had six. The new check keeps a reference across unmount and verifies that the detached artboard and Home canvases have released their bitmap storage. Counts alone do not detect retained pixels.

The current saved revision supplies a cover only when workspace, read permission, project identity, name, revision and save time match. Projects retains just the visible first pages and cancels unfinished reads. The preview test counted zero redundant full reads for a clean matching cover. A changed revision forced another request, opening still required a fresh read, and a denied read kept the editor closed.

### R3 after integrating the publishing previews

The Home runs overlapped other local tasks. The editor runs used the same build and overlapped parts of packaging. Results include both slow passes and faster ones.

| Check | Laptop layout | Phone layout |
| --- | ---: | ---: |
| Home p95 over 20 starts | 479.7 ms | 515.7 ms |
| Whole browser RSS at 60 seconds | 407 MB | 390.8 MB |
| Empty browser RSS at 60 seconds | 308.7 MB | 307.5 MB |
| Total proportional set size | 150.9 MB | 137.6 MB |
| Private memory | 90.9 MB | 84 MB |
| Edit p95 over 100 changes | 33.4 ms | 31.8 ms |
| Drag median across ten runs | 60.0 fps | 53.1 fps |
| Slowest drag | 51.1 fps | 36.3 fps |
| At or above 50 fps | 10 of 10 | 8 of 10 |
| Verified PNG | 218.3 ms | 205.8 ms |
| Verified ten-page PDF | 529.3 ms | 550.2 ms |

### Original Sivora build measurements

| Check | Laptop layout | Phone layout |
| --- | ---: | ---: |
| Home p95, 20 starts | 891.0 ms | 1,029.6 ms |
| Whole browser RSS at 60 s | 407.9 MB | 391.6 MB |
| Empty browser at 60 s | 309.3 MB | 306.6 MB |
| Renderer RSS | 169.0 MB | 161.0 MB |
| Total proportional set size | 128.7 MB | 117.5 MB |
| Private memory | 87.4 MB | 80.7 MB |
| Edit p95 over 100 changes | 31.6 ms | 23.4 ms |
| Median of ten drags | 60.0 fps | 53.1 fps |
| Slowest drag | 37.3 fps | 40.6 fps |
| Runs at or above 50 fps | 9 of 10 | 8 of 10 |
| Verified PNG | 220.7 ms | 263.5 ms |
| Verified ten-page PDF | 816.4 ms | 602.7 ms |
| 30 s H.264 and Opus export | 14.189 s | 10.090 s |

In the earlier owner package below, memory at 60 seconds was 420.1 MB and 407.3 MB. Drag checks use the same ten-page design and include a pixel comparison of a PNG plus a ten-page PDF check. The video exercise decoded all 900 frames. The maximum measured voice and caption offset was 0.1 ms. Other local tests ran at the same time as some measurements.

On the separate Wails desktop, the first Sivora ZIP ran on a 1380 × 900 virtual X11 desktop. At 60 seconds the three processes for Home totalled 424.6 MB RSS, 293.3 MB proportional and 228.4 MB private. Another run measured 491.0 MB summed RSS on Coastal Forms and 476.3 MB after returning to Home for 60 seconds. The desktop runtime and Chromium have different process models.

### Reproduction

After building the server and frontend, use disposable profiles and a new results directory. Save logs separately when repeating a run. The benchmark variant deliberately stays out of the default integration suite because each Home control requires two one-minute idle periods.

```sh
export STUDIO_RESULTS="$(mktemp -d)"
for layout in laptop phone
do
  STUDIO_BENCH_LAYOUT="$layout" bash packaging/acceptance.sh performance-reopen performance-home performance performance-video
done
```

**EW-041 remains in Review.** Retain the original 250 MB process-tree and 50 fps minimum criteria. The empty browser alone exceeds the RSS target. Repeat measurements on dedicated hardware with native graphics, actual touch and pointer input before drawing conclusions about device performance.

## Linux owner package · 27 December 2026

[Application revision 60f0410](alpha12-linux-verification.md) ran on the same shared x64 host, Chromium 158.0.8127.0 with GPU and accelerated video encoding disabled. These are browser processes at 1440 × 950 and 360 × 806, with scale factors 1 and 2. The phone layout uses touch emulation. Startup and idle samples overlapped other local verification. The final editor benchmarks ran sequentially after the focused regression sweep.

| Measurement | Laptop layout | Phone layout |
| --- | ---: | ---: |
| Home p95 over 20 starts | 1.038 s | 1.030 s |
| Browser RSS after 60 s | 420.1 MB | 407.3 MB |
| Empty browser RSS after 60 s | 308.3 MB | 305.9 MB |
| Renderer RSS | 181.3 MB | 174.7 MB |
| Total proportional set size | 163.0 MB | 148.7 MB |
| Private memory | 103.0 MB | 95.8 MB |
| Edit p95 over 100 edits | 32.8 ms | 26.6 ms |
| Drag median over ten runs | 57.5 fps | 53.1 fps |
| Drag minimum to maximum | 32.9–60 fps | 34.5–53.1 fps |
| Passes at or above 50 fps | 7 of 10 | 8 of 10 |
| Verified PNG | 0.246 s | 0.200 s |
| Verified ten-page PDF | 0.654 s | 0.525 s |
| Thirty-second MP4 | 6.129 s | 7.166 s |
| Maximum voice offset | 0.1 ms | 0.1 ms |

The eight large-project preview surfaces now allocate about 14.6 MB of RGBA buffers compared with 134.2 MB before resizing. This calculation covers the thumbnail pixels only. Home opens the complete project on selection. Lazy font loading, shared image decodes, bounded caches and buffer disposal reduce duplicate work.

An independent trace found automatic writes during long drags. A regression held a live preview for 870 ms, exceeding the normal 650 ms debounce. The old build submitted one write during the gesture. The current build submitted none, then saved the prior edit exactly once after Escape. On release a new document revision starts its own debounce. Explicit saves stay available. The display-sized buffer coalesces moves, reuses the underlay for a top vector and skips stationary text layout. Final output and undo use the full-resolution project.

**EW-041 stays in review.** The 250 MB whole-browser RSS limit was exceeded even in the empty control. RSS can count shared pages multiple times. The table retains the original budget metric alongside separate diagnostics. Five of 20 drag passes fell below 50 fps. A separate instrumented run under load recorded gaps in touch input delivery even when animation frames continued and no automatic write ran. Recheck physical mouse and touch devices, including native WebKit, before signing off.

## SS4 measurements · 27 December 2026

These are independent runs on a shared Linux x64 host using Chromium 158.0.8127.0 with GPU and hardware video encoding disabled. The two profiles used 1440 × 950 at scale 1 and 360 × 806 at scale 2. Their CPU and memory came from the same host. Some measurements overlapped other acceptance work. Treat them as engineering observations. The hardware budget still requires a controlled comparison on the named targets.

| Measurement | Proposed reference | Laptop viewport | Simulated phone |
| --- | ---: | ---: | ---: |
| Home p95 over 20 starts | ≤ 3 s | 0.650 s | 0.608 s |
| Idle browser RSS after 60 s | ≤ 250 MB | 426.1 MB | 404.6 MB |
| Renderer share of RSS | Included above | 184.8 MB | 173.0 MB |
| Edit p95 over 100 edits | ≤ 100 ms | 69.7 ms | 32.9 ms |
| Drag range over 10 passes | ≥ 50 fps | 16.7–31.4 fps | 33.0–50.8 fps |
| Verified PNG | ≤ 2 s | 0.190 s | 0.259 s |
| Verified ten-page PDF | ≤ 15 s | 0.606 s | 0.962 s |
| Thirty-second MP4 | ≤ 120 s | 8.111 s | 8.683 s |
| Maximum voice offset | ≤ 33.3 ms | 0.1 ms | 0.1 ms |

The initial comparison of an unmarked canvas to a marked PNG failed. The disposable preview now selects the allowed optional watermark setting before the timed steps. The comparison still requires every PNG byte to match. Required marks and downgrade behaviour remain covered by the separate watermarks suite. Both profiles passed the PNG, PDF and 900-frame video checks.

**EW-041 stays in review.** Both profiles exceeded idle memory and dipped below the drag target. Reproduce in a quiet session, separate browser overhead from renderer allocations and measure the cost of the stage repaint, page thumbnails and structure updates during a drag. Preserve text, layer position and export equality when optimising.

## Previous measurements

26 December 2026. These are browser test profiles of the same shared Debian 13 x64 host (kernel 6.18.64, AMD EPYC 7763, 9 logical CPUs, 9.7 GiB RAM). Headless Chromium 143.0.7499.0 ran with GPU and accelerated video encoding disabled. The laptop viewport was 1440 × 950 at device scale 1. The simulated touch phone used 360 × 806 at scale 2. The phone shares the host CPU and memory. Some timed runs overlapped other tests on this host.

The reference figures below come from the proposed desktop budgets on page 13 of the Social Studio product specification. Reference testing still requires Ubuntu 24.04 and Windows 11 with four cores, 8 GB and an SSD. Native apps, physical phones, macOS and hardware video encoding need their own measurements.

| Measurement | Proposed reference | Laptop viewport | Simulated phone |
| --- | ---: | ---: | ---: |
| Home p95 | ≤ 3 s | 3.191 s | 3.319 s |
| Idle browser RSS | ≤ 250 MB | 371.8 MB | 356.6 MB |
| Renderer share of RSS | Included above | 163.7 MB | 154.0 MB |
| Edit p95 | ≤ 100 ms | 244.2 ms | 169 ms |
| Drag range | ≥ 50 fps | 2.3–13.8 fps | 4.2–20 fps |
| Verified PNG | ≤ 2 s | 0.506 s | 1.882 s |
| Verified 10-page PDF | ≤ 15 s | 1.730 s | 2.155 s |
| 30-second MP4 | ≤ 120 s | 27.653 s | 44.430 s |
| Maximum voice offset | ≤ 33.3 ms | 0.1 ms | 0.1 ms |

Both profiles exceeded the launch, memory and input references. Drag rates fell short. The exports and voice timing fell inside the proposed bounds. The measurements include contention from other processes on the shared host. The drag result includes delays from automated input delivery. Repeat on an idle reference device before attributing a slowdown to the renderer.

A repeat of the laptop editor workload measured 348.9 ms input p95 and 5.0–16.5 fps while dragging. The verified PNG took 0.426 s and the PDF took 3.825 s. The edit and drag misses persisted.

## Video recheck · 27 December 2026

With all features enabled, the WebCodecs rehearsal encoded a 30-second vertical sequence at 1080 × 1920. FFmpeg decoded 900 H.264 frames and an Opus voice track for each layout. All nine cuts and ten caption entries matched the expected frames. The largest measured caption-to-voice offset was 0.1 ms. The laptop viewport took 13.512 s and the simulated phone took 12.658 s. Both ran on the same shared Linux host while other tests were active. The results verify the export and timing path only. They do not establish a phone performance baseline or close the Home, memory, input and drag checks above.

## Reproduce locally

Build the frontend and production loopback server as in [alpha testing](alpha-testing.md). This run used Node 24.24, FFmpeg 7.1.6 and Poppler 26.05. Use the project's installed frontend dependencies, Chromium with H.264 and AAC or Opus WebCodecs support, FFmpeg with the flite filter and slt voice, ffprobe and Poppler pdftoppm. Set STUDIO_BROWSER to the local browser executable if needed. From the repository root, run the profiles sequentially.

```sh
for layout in laptop phone; do
  STUDIO_BENCH_LAYOUT="$layout" bash packaging/acceptance.sh performance-home performance performance-video
done
```

Use a different absolute STUDIO_RESULTS directory for each repeat. The default is frontend/test-results. Each suite writes one JSON file per layout, including raw observations. The disposable host and browser profiles keep the test separate from personal projects. Network requests outside loopback are blocked. Correctness failures stop the suite. Record slow measurements even if outside the reference budgets.

## Method

- Home starts at navigation on a fresh Chromium profile with the loopback server already running. It ends when the Carousel control is actionable, fonts are ready and two animation frames have passed. Report the nearest-rank p95 across 20 cold profiles. This excludes browser process startup and OS cache eviction. On Linux sum RSS across Chromium processes reported by DevTools after 60 seconds on the final Home screen. This includes shared pages more than once and excludes the test harness and separate server.
- Import a 10-page English/French campaign. Every 1080 × 1350 page has 30 visible layers including a photograph. Time 100 keyboard headline replacements on each profile from beforeinput to two animation frames after the board canvas updates. Count distinct animation frames with canvas updates during each of ten 24-step mouse or touch drags. Check each endpoint, save locally and verify both languages.
- Time the final Save action through verification. Match the English PNG byte for byte against the canvas. Parse all ten PDF page sizes and independently rasterise each page in Poppler at thumbnail scale. Reject blank output.
- For video, call the production browser exporter directly. Encode ten three-second scenes at 1080 × 1920 and 30 fps with a spoken line and a burned caption starting 100 ms after every cut. Time through download. Then check H.264 metadata and decode all 900 frames plus audio separately. Verify nine cuts and ten caption onsets. Compare each onset to the first decoded voice sample reaching 1000 in absolute signed 16-bit amplitude, accounting for stream start times.

[Earlier Linux workflows](linux-acceptance.md) measured complete design workflows and a five-second silent clip. The [desktop encoder trial](desktop-encoder.md) measured a separate FFmpeg implementation. Neither gives a directly comparable baseline for these workloads.
