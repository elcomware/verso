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

## Private desktop integration

For constant-rate projects the Wails desktop editor supports a separately installed FFmpeg for silent and audible MP4 exports. The editor uses the same scene renderer and timed captions, streams each frame as ordered PNG chunks and waits for the native file commit. No FFmpeg or x264 binary ships in the app. Mixed-rate projects still require WebCodecs. Studio does not silently drop a soundtrack.

The private Linux x64 Wails run under Xvfb covered picker cancellation, cancellation during rendering and a retry. A 15-second portrait export produced 450 H.264 frames at 1080 × 1920, 30 fps, with no audio. The [native test](../packaging/linux-video.py) measured 197.74 seconds including the picker for timed captions and 601.61 seconds for animated artwork on a busy shared host. Decoded cues changed at frames 150 and 300. Each retry left the saved project intact. This is slow and needs work before release. No hardware compatibility or redistribution decision follows from this test.

Run `bash packaging/acceptance.sh desktop-video` against the built frontend for the simulated bridge. Run `STUDIO_FFMPEG_TEST=1 go test -race -tags server ./internal/adapters/native` for the native stream and file checks.

## Authorised stereo AAC · EW-038 · 27 December 2026

The editor checks the rights of each audible voice or soundtrack before requesting a destination. Explicitly muted tracks stay out of the mix. Portable archives check permission even for muted recordings. The build rejects unapproved public files, imports and embedded audio. Keep recordings local to the creator’s own profile.

The browser and desktop encoders share a [sample mixer](../frontend/src/features/video/audioMix.ts). The browser prefers AAC. For constant-rate desktop projects without browser H.264 or AAC support, an available local FFmpeg encodes H.264 and AAC. Other browsers can still use Opus when supported. A discovered executable may lack an encoder. An encode failure cancels the export without replacing the destination.

The desktop transport sends up to half a second of approved 48 kHz mono or stereo PCM at a time. Each signed 16-bit sample is interleaved in little-endian order. The host checks the block offset, alignment and total byte count against the video frame clock. Only the mixed samples cross the bridge. The adapter writes a private temporary input of at most 57,600,000 bytes for five minutes of stereo, then removes it on normal completion, cancellation or failure. An abrupt machine shutdown can leave temporary files. AAC priming is described by an edit list to preserve the first video frame.

### Evidence on Linux x64

- With both browser encoders disabled, the built editor refused each unapproved synthetic recording. With permission confirmed it mixed independently panned test noise at 80% and 40% gain, with start and end trims, 200 ms fades and a 200 ms voice offset. The desktop transport checks both channels for every sample. The separate browser test covers mute, backup and restore.
- An additional isolated replay routed 64 captured export calls from that UI through Wails 3.2.0 bindings and the actual FFmpeg adapter. The resulting 320 × 400 file decoded to 30 H.264 frames in one second and 48 kHz stereo AAC. Both streams started at zero. AAC packet duration included 21.33 ms of encoder priming. The left and delayed right channel levels measured 6,791 and 3,304 RMS over corresponding 50 ms windows. Fade and silent windows matched the configured timing.
- The [native AAC test](../internal/adapters/native/video_audio_test.go) verified two isolated test pulses. Channel onsets differed by one and two samples respectively. Invalid blocks, cancellation during PCM transfer and cancellation halfway through rendering left the existing destination untouched. A fresh export succeeded without residual temporary files.

Run the following against the full editor build with local Node, Chromium, FFmpeg and ffprobe. The browser and Go tests check the two sides of the bridge independently. The additional replay above was a one-off integration check. Windows, macOS, device codecs and distribution clearance remain separate checks.

```sh
(cd frontend && node --test tests/audio-mix.test.mjs)
bash packaging/acceptance.sh desktop-video audio-mix motion-audio
STUDIO_FFMPEG_TEST=1 go test -count=1 -race -tags server -run 'TestVideo' ./internal/adapters/native
STUDIO_FFMPEG_TEST=1 CGO_ENABLED=0 go test -count=1 -tags purego -run '^TestWailsBridge$' .
```

## Questions for distribution review

The local binary reports `--enable-gpl` and `--enable-libx264` in `ffmpeg -version`. Its own `ffmpeg -L` output identifies GPL version 2 or later. Record a distribution decision before considering shipment.

- Which obligations would apply to an independently installed executable, and which additional obligations would apply if Elcomware supplied a specific build?
- If distributing a build, which notices, licence texts, corresponding sources, build recipes and dependency records would be required for FFmpeg and x264?
- Do target markets, distribution channels or commercial uses require separate H.264 patent licences or other agreements? Would platform codecs change that assessment?
