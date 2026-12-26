# Desktop encoder measurement · EW-005

On 26 December 2026 the isolated Linux x64 development host encoded a five-second, silent 1080 × 1920 portrait sequence. The file plays at 30 fps. The measured run produced **16.84 frames per second of wall time**, below real-time rendering speed on this host.

| Measurement | Observed value |
| --- | --- |
| Generate pixels, stream, encode, sync and rename | 8.906 seconds |
| Peak resident memory of Go test process | 26,576 KiB |
| Peak resident memory of FFmpeg process | 207,932 KiB |
| Encoded output | 211,826 bytes, H.264, YUV 4:2:0, fragmented MP4 |
| Decoded duration and cadence | 5.000000 seconds, 150 frames, 30/1 fps |
| Lost, repeated or out-of-order frames | 0 |
| Cancellation after eight full writes | Returned context cancellation in 11.99 ms, preserved the existing file byte for byte, left no partial file |

## Method

The [application port](../internal/application/video.go) requests one opaque RGBA frame at a time. The [desktop adapter](../internal/adapters/ffmpeg/encoder.go) reuses an 8,294,400-byte buffer and passes the pixels through a pipe to the local encoder. Backpressure pauses generation. A successful run commits a temporary file in the destination directory after the encoder has exited. Cancellation stops the child and waits for cleanup.

The [Linux measurement](../internal/adapters/ffmpeg/probe_linux_test.go) uses synthetic gradients, a moving stripe and high-contrast bits identifying each frame. It checks every presentation timestamp against the frame index divided by 30, within one microsecond. A separate decode reads all 150 identifiers in order. Both checks run after the timed region.

The test reads Linux process high-water marks with `getrusage` immediately after the encode. The Go figure includes the test harness. The only child at that point is FFmpeg. Peak times can differ, so the two measurements are reported separately. Host load and source complexity affect results. No physical laptop, WebView or GPU performance is inferred from this run.

## Cancellation and restart · EW-034 and EW-035

The original five-second measurement above used an eight-bit marker. The extended test uses nine bits to distinguish all 450 frames. A repeat of the short run took 4.697 seconds with zero lost or repeated frames. These timings reflect changing load on the development host.

On the same Linux x64 host the long fixture cancelled after 225 writes. The encoder returned in 12.69 ms, left the existing target unchanged and removed the temporary file. Restarting to that path encoded 450 frames in 13.928 seconds and wrote a 635,545-byte silent H.264 file. The decoded duration was 15.000000 seconds at 30 fps, 1080 × 1920. All 450 frame identifiers and presentation timestamps matched. At frames 0, 149, 150, 299, 300 and 449 the reference pixel matched RGB (200, 100, 120) within eight units per channel. Those samples straddle the two stripe resets. These checks exercise a synthetic source on one system. They do not establish another system’s output, installation or performance.

## Reproduce privately

The test used Go 1.26.10 and the existing local FFmpeg and ffprobe 7.1.6 Debian tools. It selects libx264, two encoder threads, the veryfast preset and CRF 20. Run the opt-in measurement alone to isolate child memory. The test uses a temporary directory and removes its outputs.

```sh
CGO_ENABLED=0 go test -count=1 ./internal/application ./internal/adapters/ffmpeg
STUDIO_FFMPEG_TEST=1 CGO_ENABLED=0 go test -count=1 -run '^TestDesktopProbe$' -v ./internal/adapters/ffmpeg
STUDIO_FFMPEG_TEST=1 CGO_ENABLED=0 go test -count=1 -run '^TestDesktopRestart$' -v ./internal/adapters/ffmpeg
```

The adapter remains separate from shipped builds and the Wails bridge. The editor continues to use its existing export path. No codec binary was installed or bundled. This measurement covers fixed-rate silent frames. Audio, variable-rate sources, distribution and real-device compatibility remain separate work.

## Questions for distribution review

The local binary reports `--enable-gpl` and `--enable-libx264` in `ffmpeg -version`. Its own `ffmpeg -L` output identifies GPL version 2 or later. Record a distribution decision before considering shipment.

- Which obligations would apply to an independently installed executable, and which additional obligations would apply if Elcomware supplied a specific build?
- If distributing a build, which notices, licence texts, corresponding sources, build recipes and dependency records would be required for FFmpeg and x264?
- Do target markets, distribution channels or commercial uses require separate H.264 patent licences or other agreements? Would platform codecs change that assessment?
