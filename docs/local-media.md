# Local media setup

Open **Media library → Generate** for on-device cut-paper graphics, animated MP4 (when supported by the device encoder), or WAV ambience. These use procedural rendering without AI, accounts or downloaded weights. Voice requires a separately installed model. **AI providers** shows configuration, model details and the licence supplied by your host. A listed configuration does not establish that its service is running or that you have rights to a particular use.

**History** stores results and prompts in this workspace's local profile. The limit is 40 files or 128 MiB per workspace, with no automatic sync or eviction. Removing an item leaves existing project copies and provider data in place. **Refine** starts a new result with editable settings, without uploading the original. Review rights and credits before inserting. Existing audio tracks must be removed intentionally before adding another of the same kind.

## Optional operator configuration

Leave `STUDIO_LOCAL_ENGINES` unset to disable AI providers. Configure only on a trusted private Verso host under the user's control. Configured engines use the host's own compute and are available across the workspaces it serves. There is no account-based metering. Do not configure an Elcomware-funded or shared paid service. Remote adapters are disabled pending verified personal billing, consent, provider approvals and protected storage.

1. Install and license a local engine, model and any voice separately. Verso includes no model weights. Use an offline host with networking disabled for the engine except local loopback. Check each workflow and the provenance, restrictions and attribution rules of every model before enabling it.
2. Create a private JSON file outside your repository and exported projects. Set `STUDIO_LOCAL_ENGINES` to its absolute path before starting Verso. Restart Verso when the file changes. The entire list is rejected if a configuration is invalid. Use at most 24 unique IDs of 1–60 letters, digits, underscores or hyphens.
3. For [Piper](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/CLI.md), adapt this example to an existing executable, a licensed model and its adjacent `.onnx.json` configuration. The CLI reads the script from standard input and writes a temporary WAV. Replace the illustrative model and licence.

```json
[
  {
    "id": "voice_en",
    "kind": "voice",
    "provider": "Piper",
    "model": "English · installed voice name",
    "licence": "Replace with the exact voice licence and required credit",
    "format": "WAV",
    "localOnly": true,
    "program": "/opt/studio-tools/bin/piper",
    "voiceFile": "/opt/studio-tools/models/en.onnx"
  }
]
```

4. For [ComfyUI](https://docs.comfy.org/development/comfyui-server/comms_routes), use a dedicated installation without custom nodes. Set `provider` to `ComfyUI`, `kind` to `image`, `audio` or `video`, and keep `id`, `model`, `licence`, `format` and `localOnly`. Replace `program` and `voiceFile` with a numeric `port` such as 8188, the string `output` node ID, and a `workflow` object containing the exported API graph. Verso only contacts literal 127.0.0.1.
5. Set the positive `CLIPTextEncode` node's `inputs.text` to the literal string `"$prompt"`. Optionally use `"$seed"` for a random sampler seed. Use a single matching `SaveImage`, `SaveVideo` or supported `SaveAudio` node. Verso supplies its own output prefix. See [supported native nodes](../internal/infrastructure/generation/engines.go). Only the first output file is read. Test your workflow before enabling it. Disable embedded prompt metadata in the engine and check saved outputs before sharing.
6. In **Generate**, select your model, review the destination and approve the text before submitting. A local provider may keep text, outputs and metadata. Cancel stops Verso waiting and discards its job. A ComfyUI render already queued may complete and stay on that host. There is no automatic retry or provider fallback.

One active request per mounted workspace, up to 1,500 characters, 10 minutes and 16 MiB per returned file. Abandoned results expire two minutes after completion. The local service accepts JPEG/PNG, WebM/MP4 and WAV/FLAC/Ogg/MP3 subject to device support and editor limits.

## Search and verification

The online search tab includes **Images**, **Video** and **Audio**. Video and audio search send the query to Wikimedia Commons on explicit submission. Selecting a recording requests one original up to 16 MiB for review. Review attribution and licence links, then save to local History or start a video. No search automatically invokes a model.

Run `go test -race ./internal/infrastructure/generation ./internal/adapters/media`, `npm --prefix frontend test`, `npm --prefix frontend run build` and the private server build. Run `bash packaging/checks/acceptance.sh generation` plus the existing media, video and audio suites. Automated tests use local fixtures for Commons and model responses. They do not certify a particular model, voice licence, production provider or device.
