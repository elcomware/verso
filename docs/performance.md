# EW-041 · Browser measurements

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
