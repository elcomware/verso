# Media search and generation

**Private design review · 26 December 2026.** The owner wants to see the screens before implementation. No AI account is connected and no paid request is authorised. The design examples use fictional identities and media metadata.

## Cost and access

Elcomware will fund no generation. Only show a compatible local workflow or an explicitly connected user account. No pooled keys, bundled credits, free daily promises or silent changes of provider. Missing access, insufficient balance and unknown billing ownership must stop submission. Never reuse Studio sign-in, a publishing grant or an ordinary chat subscription for provider billing.

- **Sign in through the provider** where it supports this use. The [Hugging Face OAuth documentation](https://huggingface.co/docs/hub/oauth) lists the inference-api scope. Confirm [billing](https://huggingface.co/docs/inference-providers/pricing) on an authorised test account before enabling an adapter. Request no repository access. A connection should be revocable independently of Studio.
- **Personal key** only when a provider permits it and the device has appropriate protected storage. Do not embed it in frontend code, projects, sync data, backups or diagnostics. Leave key entry unavailable in unsupported deployments.
- **Local engine** only after the user selects it. [ComfyUI](https://docs.comfy.org/development/overview) and [Piper](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/VOICES.md) are candidates. Inspect each workflow for remote calls and check model and voice permissions separately. Keep software distribution rights and output permissions distinct. Do not ship large weights with Studio.
- Before a request, show the active provider, model, account, exact prompt, attachments, destination, estimated cost and any known limits. Default to blocking an unpriced request. Do not report an estimate as an invoice or charge. A second attempt or refinement requires another confirmation. Never send the entire project by default.

## Placement and scope

1. **Media library** opens on device. Keep one picker for Home, Canvas, Video and Planner. Keep imports, backgrounds, collections and saved items. Search and Generate are separate actions. A failed search never submits a paid request.
2. **Search** defaults to the verified, available subset of the [existing services](online-media.md). Candidate sources are Wikimedia Commons, the Art Institute of Chicago and anonymous Openverse when quota permits. Hide key-only services from the default results and shortcuts. The current product supports online images. Proposed audio and video routes require their own format, preview, quota, licence and attribution checks.
3. **Generate** offers images, clips, sound effects and voice when supported. Select aspect ratio, visual style, motion, duration, language, voice and destination as relevant. Use only licensed voice profiles. Keep the original result and show edits as versions. Preserve the provenance and any required disclosures through placement and export.
4. **Review and insert** offers a page background, layer, scene, audio track, voice track or post. Save a local copy and show rights and credits. Records of generation or search do not confer commercial clearance. Failed or interrupted work must retain the draft and must never charge again automatically.
5. **Purchases and publishing** remain independent. See [optional pack downloads](media-pack-downloads.md) and [connected accounts](connected-accounts-design.md). No new plan benefits or prices were approved.

Next review should test provider cancellation, cost visibility, missing accounts, lack of connectivity, unavailable models, insufficient space, accessibility, both editor languages and mobile handoff before changing the board.
