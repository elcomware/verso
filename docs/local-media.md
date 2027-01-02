# Local media setup

Open **Media library → Generate** for on-device cut-paper graphics, animated MP4 (when supported by the device encoder), or WAV ambience. These use procedural rendering without AI, accounts or downloaded weights. Voice requires a separately installed model. **AI providers** shows configuration, model details and the licence supplied by your host. A listed configuration does not establish that its service is running or that you have rights to a particular use.

**History** stores results and prompts in this workspace's local profile. The limit is 40 files or 128 MiB per workspace, with no automatic sync or eviction. Removing an item leaves existing project copies and provider data in place. **Refine** starts a new result with editable settings, without uploading the original. Review rights and credits before inserting. Existing audio tracks must be removed intentionally before adding another of the same kind.

## Voices

Open **Media library → Generate → Voice → Browse and download voices**. No terminal or configuration file is needed.

**Offline voices.** Each voice has **Preview**, **Select** and **Download**. Preview works before anything is downloaded. A downloaded voice is selected for the script when it is ready. Voices in one pack, such as Kokoro, arrive in a single download. The samples in `internal/infrastructure/generation/samples` were spoken by these voices through this engine and work offline. The samples published with Kokoro for this engine are in Chinese, so do not link to them. Verso fetches the speech engine once and only the chosen voices, checks every file against a fixed checksum, and resumes an interrupted download. Voices then speak on the computer without the internet. They live in the `verso/voices` folder of the user's configuration directory, or in `STUDIO_VOICE_DIR`, and are shared by the workspaces on that computer. Windows, macOS and Linux only; phones are not supported.

| Voices | Language | Licence |
| --- | --- | --- |
| Kokoro: nine English voices and Siwis | American and British English, French | Apache 2.0 |
| Piper: Siwis | French | CC BY 4.0, credit required |
| Piper: Jessica and Pierre | French | CC BY-SA 4.0, credit required |
| Piper: Cori | British English | Public domain recordings |

Do not add the Piper **Lessac** voices. Their recordings are licensed for [research only](https://www.cstr.ed.ac.uk/projects/blizzard/2013/lessac_blizzard2013/license.html), which rules out commercial work. The French **Tom** voice is AGPL and is left out too. Check the model card before adding any voice to `voice_catalog.go`.

The engine is [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 1.13.8 (Apache 2.0). It contains espeak-ng pronunciation code under GPL-3.0, so Verso does not bundle it: the user downloads it and Verso runs it as a separate program. Version 2 removed espeak-ng and with it French, so keep 1.13.8 until there is a replacement.

**Pauses and pace.** Type `[pause 0.5s]`, `[pause 800ms]` or `[pause 0.5 min]` anywhere in the script, up to two minutes each. `[pause]` alone waits one second, and `break` or `stop` work in place of `pause`. **Pace** sets the wait after commas, sentences and new lines, and the speed. *Natural* leaves the voice's own timing. **Pronunciation** lists names and words with a spelling that sounds right; `[Nguyen = win]` does the same at one place. `[speed 80%]` changes the speed from there until `[speed normal]`, from 70% to 120%. The timing panel is remembered per workspace, with separate English/French pronunciation rules, and typed marks override it. The downloadable Piper and Kokoro voices do not expose acting cues or direct pitch/emotion control; recognized emotion cues are refused rather than spoken as literal stage directions. The operator-configured Chatterbox Nano preview below handles the listed expressive cues. A typed pause replaces the automatic one beside it. Verso speaks the parts separately and joins them with silence of the exact length (`pacing.go`), so it works the same for offline, configured Piper and ElevenLabs voices. More pauses take longer to generate. A recording is limited to 16 MiB, about five and a half minutes including silence.

**Premium online voices.** A user can connect their own [ElevenLabs](https://elevenlabs.io/docs/api-reference/text-to-speech/convert) account with an API key. Each recording sends the approved script to ElevenLabs and uses that account's credits. Verso has no shared key and no pooled credits. The key is saved in a private file beside the voices, is never returned to the editor and is deleted by **Disconnect**. The free ElevenLabs plan is for personal use with credit; commercial use needs a paid plan.

## Optional operator configuration

Leave `STUDIO_LOCAL_ENGINES` unset to disable operator-configured local workflows. Configure only on a trusted private Verso host under the user's control. Configured engines use the host's own compute and are available across the workspaces it serves. There is no account-based metering. Do not configure an Elcomware-funded or shared paid service. Remote connections are opt-in. ElevenLabs and eligible Google Gemini connections use only the user’s own account; Gemini is disabled on unreviewed hosts.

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

### Expressive English preview (operator configured)

The actual [Chatterbox Nano model](https://huggingface.co/ResembleAI/chatterbox-nano)
is MIT-licensed and has explicit non-verbal/style tokens. The CPU preview uses
the [community Q8 conversion](https://huggingface.co/delebash/chatterbox-nano-GGUF/tree/e707626a9bb9d3cbb035abfaacb82616c4c3d2e7)
(616,250,532 bytes, SHA-256
`cb320915e43cf318a052392ed742504169886a3bcbf2b4871c0679aca73aee31`),
tested with the Apache-2.0 [audio.cpp fork release](https://github.com/delebash/audio.cpp/releases/tag/v0.9.0-jv.3)
source commit `3865d2456838fc1fad04176c754e2c3b1509ba57`. Build the
CPU-only `audiocpp_cli` with `AUDIOCPP_DEPLOYMENT_BUILD=ON`,
`AUDIOCPP_MODEL_SET=custom`, `AUDIOCPP_MODELS=chatterbox_turbo` and
`AUDIOCPP_BUILD_NATIVE_MODEL_MANAGER=OFF`; review upstream build instructions
and the platform runtime. This preview requires an independently reviewed
local Linux x86-64 executable and its exact digest, not arbitrary downloadable
code. It is not yet an app-distributed downloadable engine.

Example entry for the existing private configuration file (replace paths and
digest with the reviewed local build):

```json
{
  "id": "chatterbox_nano",
  "kind": "voice",
  "provider": "Chatterbox Nano",
  "model": "Expressive English · local preview",
  "licence": "MIT model weights; Apache-2.0 runtime; community Q8 preview",
  "format": "WAV",
  "language": "en",
  "localOnly": true,
  "program": "/absolute/private/path/audiocpp_cli",
  "programSHA256": "REPLACE_WITH_64_CHARACTER_LOWERCASE_SHA256",
  "voiceFile": "/absolute/private/path/chatterbox-nano-q8_0.gguf"
}
```

Verso checks the exact model length and pinned hash, the operator's executable
hash, and executes a fixed argument vector in a disposable directory with no
inherited provider credentials. In Voice Studio, expression controls insert
native cues such as `[sarcastic]`, `[chuckle]`, `[laugh]`,
`[whispering]`, and `[narration]`. Common aliases including
`[sarcastically]`, `[giggles]`, and `[whispers]` are mapped to these
actual tokens; the written script stays intact. Recognized unsupported
directions show a refusal instead of being spoken. Delivery varies by
voice and sampling, and these controls do not guarantee a particular emotional
performance. This particular preview supports English only, the built-in
voice, natural speed, explicit pacing/pauses, and passages up to 420
characters; other voices, variable speed and long passages remain separate
features. Model and executable are not auto-installed, and no external
provider request, fee, cloning or automatic fallback is made.

For more demanding bilingual expression, consider [Qwen3-TTS VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign)
and [VoxCPM2](https://github.com/OpenBMB/VoxCPM), both published as
Apache-2.0 models; hardware, asset licenses, actual samples and native
delivery require separate validation. ElevenLabs remains optional: its
[free output is non-commercial](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform).

## Search and verification

The online search tab includes **Images**, **Video** and **Audio**. Video and audio search send the query to Wikimedia Commons on explicit submission. Selecting a recording requests one original up to 16 MiB for review. Review attribution and licence links, then save to local History or start a video. No search automatically invokes a model.

Run `go test -race ./internal/infrastructure/generation ./internal/adapters/media`, `npm --prefix frontend test`, `npm --prefix frontend run build` and the private server build. Run `bash packaging/checks/acceptance.sh generation` plus the existing media, video and audio suites. Automated tests use local fixtures for Commons and model responses. They do not certify a particular model, voice licence, production provider or device.

## Installed assets and project copies

Open **Media library → Assets / Packs** to install or inspect a collection. Search by bilingual name, source, tag or license. Use the relevant editor for motion, sound and 3D. Expand an installed starter to check its provenance and preview, then choose **Use starter** to create a separate document. Opening a starter is not an edit to the pack.

For eligible personal uploads, include the original only if you may share the file **and its metadata**. Otherwise the design carries a working image and may require relinking for original quality. Changing a caption does not grant permission. Transfer confirmed photo originals via .verso rather than Drive. Keep your original media and project files: folder mirroring retains a device copy, and export of eligible packs is not a workspace backup. If an import was interrupted, keep the source and import a new copy instead of overwriting the old project.

### Five-family speech direction and provider alternatives

Voice Studio offers a compact cue catalogue: vocal reactions, volume and
projection, emotion and mood, tone and delivery, and pacing and rhythm.
The author's bracketed directions remain in the editable script and are compiled
for the selected engine. Unsupported directions are unavailable in the picker
and refused before generation, not spoken or silently substituted. Exact
`[short pause]`, `[long pause]`, and `[beat]` mean 400, 1200, and 250 ms.
The other cues are model-dependent performance directions, not guarantees of
emotion, voice quality, accent or precise rate. Audition important passages.

* Chatterbox Nano uses native English tokens; it is still an experimental
  operator-configured preview and does not provide arbitrary acting directions.
* [Qwen3-TTS 0.6B CustomVoice](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice)
  is Apache-2.0 and supports natural-language style instruction. Separate
  text turns are sent with their style, retaining the selected speaker.
  Actual Ryan/Serena English and French auditions were made locally; French
  is cross-lingual for those speakers and pronunciation is not certified.
  It does **not** accept vocal-event cues in this adapter; Chatterbox or a
  compatible online provider is preferable for acted reactions. The
  reviewed [community GGUF](https://huggingface.co/delebash/Qwen3-TTS-12Hz-0.6B-CustomVoice-GGUF/tree/5c14bf487cbb232c08ca8644e569984d9f653a39)
  is 1,710,423,328 bytes (SHA-256
  `e2ac7876efd8eb6407dd9e152999782167eea3b9e0362deb6f4c965c43f108f5`).
  Build the reviewed audio.cpp runtime with `qwen3_tts` and verify its executable
  digest; configure an individual voice as shown below. No auto-install or
  automatic voice cloning is claimed.
* [Google Gemini 3.8 Flash TTS](https://aistudio.google.com/docs/speech-generation)
  is an optional account connection, **disabled by default on every host**. Review Google's [additional terms](https://aistudio.google.com/docs/terms) and [available regions](https://aistudio.google.com/docs/available-regions): adult professional/business use only, no pupil-facing/mixed-age clients, and only paid services when offering clients in the EEA, Switzerland or UK. This optional preview does not support those mandatory-paid deployments. A private operator who has verified adult-only professional use and restricted availability to an eligible non-mandatory-paid region can explicitly start that host with `STUDIO_GEMINI_ACCESS=adult-professional-unpaid-eligible`; the flag is an operator assertion, not a substitute for real product-level eligibility verification. Leave it unset for general distribution, schools' pupil-facing/mixed-age clients, and unreviewed hosts. The operator gate cannot be overridden by an API key or user checkbox. The eligible adult user must then confirm their professional use. Its documented
  [free tier](https://aistudio.google.com/docs/pricing#gemini-3.8-flash-tts)
  is quota-limited; charges may apply depending on the user's account.
  Free-tier text can be used to improve Google's products; do not submit sensitive, personal or confidential information. The connection
  validates model metadata, not a speech generation. The private host stores
  the user's key in a 0600 file; Disconnect removes it. Each recording
  requires explicit online consent, and no previews or fallback calls are
  billed automatically. Known vocal events map to documented inline angle
  tags; sustained directions map to `speech_metadata.style`, never spoken
  as part of the transcript. Expressive voices require natural numeric speed in this preview: a 90% saved teaching preference is not silently reset; the user may select 100% for one audition only, or use an appropriate offline voice. English and French profiles set separate
  pronunciation defaults; the model determines spoken language from the
  supplied text. Eight documented prebuilt voices are available per profile.
  **Live Google generation is not certified without a real user's key.**
  The request/response contract is covered by a local synthetic HTTP test,
  not a provider audition. Obtain a key at [Google AI Studio](https://aistudio.google.com/apikey)
  and enter it only in Verso → Voice Studio → Browse and download voices →
  Expressive online voices · Google Gemini; do not paste keys in chat.
* ElevenLabs and existing offline Piper/Kokoro remain independent alternatives.
  No service is selected or contacted because another provider fails.

Example additional entry for an operator-reviewed Qwen CPU executable and
model, on a private Linux amd64 host:

```json
{
  "id": "qwen_ryan_en",
  "kind": "voice",
  "provider": "Qwen3 TTS",
  "model": "Ryan · English · directed local preview",
  "licence": "Apache-2.0 · experimental community Q8 conversion",
  "format": "WAV",
  "language": "en",
  "speaker": "Ryan",
  "localOnly": true,
  "voiceFile": "/absolute/path/qwen3-tts-12hz-0.6b-customvoice-q8_0.gguf",
  "program": "/absolute/path/audiocpp_cli",
  "programSHA256": "REPLACE_WITH_REVIEWED_EXECUTABLE_SHA256"
}
```

Use the same model and executable for Serena or another supported named
speaker and `language: "fr"` if auditioned for French. Keep the weights and
credentials outside source control. The configured preview requires natural
numeric rate (100%) and short turns; `[slowly]` and other supported styles
request model-dependent pacing. Numeric pause controls still work.

An operator can also configure a **synthetic-only Chatterbox preset** with
`syntheticReference` (absolute mono 24 kHz PCM16 WAV, 3–15 seconds) and
`syntheticReferenceSHA256` (reviewed exact digest), plus an optional
`gender` label. The private host verifies the reference bytes before each
render. A locally generated male synthetic reference was tested with native
sarcasm/chuckle/whisper tags; it is not a model of an identifiable person.
This is not an arbitrary voice upload or cloning feature. Do not reference
recordings of people without their explicit permission. The converted
runtime's watermark behaviour and public distribution are not certified.

### Fish Audio S3 Pro free audition (optional, online)

Fish Audio is an additional account-controlled expressive option in Voice Studio, not an offline engine or a free production service. Open Browse and download voices → Expressive online voices · Fish Audio. Create a dedicated scoped key using [Fish Audio's API key console guidance](https://docs.fish.audio/developer-guide/getting-started/api-keys-and-scopes) with only `models:read` and `tts:write` and a USD 0.01 cap as defence in depth. Prefer a test account without billing; an account spend cap is not a guarantee that charges can never occur. Enter the key in Verso, not in chat or project files. Key storage is private on the local host and disconnect removes it.

Connection checks only account metadata and retrieves a small, current catalogue of trained public licensed voices in English and French (gender is shown only when reported by the provider). Refresh the list after a restart or 30 minutes; unavailable or withdrawn voices are not assumed available. No voice is automatically cloned, downloaded or auditioned. The free model is pinned to the exact `s3-pro-free` request header, with no retry or fallback to the paid model. Selecting a voice and confirming the specific text explicitly enables one audition. The five editor direction families are passed as native known bracket cues; precise pauses still use Verso's timed silence. The provider's natural-language direction adherence must be auditioned; exact pitch/emotion/timbre are not guaranteed.

This model is for development, testing and prototyping under fair-use limits; do not use it as a production service. Free usage has no enterprise privacy or data retention guarantee; never send confidential scripts. See [model card](https://docs.fish.audio/developer-guide/models-pricing/models/s3-pro), [pricing and limits](https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits), [terms](https://fish.audio/terms/) and [privacy policy](https://fish.audio/privacy/). Live synthesis and available catalogue depend on the user's actual account; no API key or paid provider use is bundled with Verso.
