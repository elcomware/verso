# Desktop encoder

## Reproduce privately

Use Go 1.26.x with FFmpeg and ffprobe available locally. The test selects libx264, two encoder threads, the veryfast preset and CRF 20. Run the opt-in measurement alone to isolate child memory. The test uses a temporary directory and removes its outputs.

```sh
CGO_ENABLED=0 go test -count=1 ./internal/domain/video ./internal/adapters/ffmpeg
STUDIO_FFMPEG_TEST=1 CGO_ENABLED=0 go test -count=1 -run '^TestDesktopProbe$' -v ./internal/adapters/ffmpeg
STUDIO_FFMPEG_TEST=1 CGO_ENABLED=0 go test -count=1 -run '^TestDesktopRestart$' -v ./internal/adapters/ffmpeg
```

## Private desktop integration

For constant-rate projects the Wails desktop editor supports a separately installed FFmpeg for silent and audible MP4 exports. The editor uses the same scene renderer and timed captions, streams each frame as ordered PNG chunks and waits for the native file commit. No FFmpeg or x264 binary ships in the app. Mixed-rate projects still require WebCodecs. Verso does not silently drop a soundtrack.

Run `bash packaging/checks/acceptance.sh desktop-video` against the built frontend for the simulated bridge. Run `STUDIO_FFMPEG_TEST=1 go test -race -tags server ./internal/adapters/native` for the native stream and file checks.

## Authorised stereo AAC

The editor checks the rights of each audible voice or soundtrack before requesting a destination. Explicitly muted tracks stay out of the mix. Portable archives check permission even for muted recordings. The build rejects unapproved public files, imports and embedded audio. Keep recordings local to the creator’s own profile.

The browser and desktop encoders share a [sample mixer](../frontend/src/features/video/audioMix.ts). The browser prefers AAC. For constant-rate desktop projects without browser H.264 or AAC support, an available local FFmpeg encodes H.264 and AAC. Other browsers can still use Opus when supported. A discovered executable may lack an encoder. An encode failure cancels the export without replacing the destination.

The desktop transport sends up to half a second of approved 48 kHz mono or stereo PCM at a time. Each signed 16-bit sample is interleaved in little-endian order. The host checks the block offset, alignment and total byte count against the video frame clock. Only the mixed samples cross the bridge. The adapter writes a private temporary input of at most 57,600,000 bytes for five minutes of stereo, then removes it on normal completion, cancellation or failure. An abrupt machine shutdown can leave temporary files. AAC priming is described by an edit list to preserve the first video frame.

## Questions for distribution review

The local binary reports `--enable-gpl` and `--enable-libx264` in `ffmpeg -version`. Its own `ffmpeg -L` output identifies GPL version 2 or later. Record a distribution decision before considering shipment.

- Which obligations would apply to an independently installed executable, and which additional obligations would apply if Elcomware supplied a specific build?
- If distributing a build, which notices, licence texts, corresponding sources, build recipes and dependency records would be required for FFmpeg and x264?
- Do target markets, distribution channels or commercial uses require separate H.264 patent licences or other agreements? Would platform codecs change that assessment?
