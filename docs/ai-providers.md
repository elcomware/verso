# Choosing a media provider

Open **Media library → Generate → AI providers**. The account choices also appear in **Provider & model** for the selected media type. The image picker shows only compatible image options.

## A provider website

1. Pick a provider and media type. Check the allowance, available models and usage terms for your own account. Open **Plans** to check prices. Free credits belong to the provider account and can change. They do not carry over to a Studio subscription.
2. Write the prompt. For images, video or sound, optional style and format controls append editable directions. For speech, enter only the script. Choose an authorised voice and language on the provider site.
3. Check the text, then choose **Copy text**. It goes to the system clipboard. Keep account secrets, private client information and restricted material out of it. **Open** leads to the provider’s public website without sending the prompt. On installed mobile builds the command shows the address to copy into your browser.
4. Sign in there, paste only what you intend to share, choose a model and check the final price and privacy settings. Any generation, token deduction or purchase happens there. The website may keep inputs and outputs under its own terms.
5. Download the result and use **Choose result file** in the same Studio workspace. Preview the local file, enter any credit to include, confirm the rights for your intended use, then choose **Import result**. Check rights again before insertion. **Refine** starts another version and preserves the earlier result.

The Studio app does not submit a hosted inference request or receive an API key, password or provider session. There are no pooled credits or automatic retries. If a provider is unavailable or over quota, choose another one explicitly. The [optional local models](local-media.md) still run through the existing operator-configured route. The local procedural tools require no AI service.

## Web accounts reviewed on 27 December 2026

| Provider | Options in Studio | Offer shown by the provider at review | Check before use |
| --- | --- | --- | --- |
| [Adobe Firefly](https://www.adobe.com/products/firefly/) | Image, video, [effects](https://helpx.adobe.com/firefly/web/work-with-audio-and-video/work-with-audio/text-to-sound-effects.html), [speech](https://helpx.adobe.com/firefly/web/work-with-audio-and-video/work-with-audio/generate-speech-from-text.html) | Limited free daily image and video generation | Availability, audio credits, selected model and partner terms |
| [Leonardo.Ai](https://leonardo.ai/pricing) | Image | 150 Fast Tokens daily on Free | [Ownership and use](https://intercom.help/leonardo-ai/en/articles/8044018-commercial-use-and-ownership) and public visibility of free generations. Exclude confidential material |
| [Runway](https://help.runwayml.com/hc/en-us/articles/50404627334547-Free-plan-details) | Image and video | 125 introductory credits, once | Check available models, watermarks, source-image needs and [usage rights](https://help.runwayml.com/hc/en-us/articles/18927776141715-Usage-rights) |
| [ElevenLabs](https://elevenlabs.io/pricing) | Sound effects and speech | 10,000 credits monthly on Free | Free is personal only. [Credit ElevenLabs](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform) in the title on publication. Client work needs commercial rights. Check the voice and tool. |

The figures describe the provider websites. Studio does not read balances or guarantee eligibility, availability or API quotas. [Hugging Face Inference Providers](https://huggingface.co/docs/inference-providers/pricing) currently lists no included credits for free accounts. Do not advertise a monthly free allowance for its hosted API.

## Local files and checks

Each import is limited to 16 MiB. Supported formats are JPEG, PNG, WebP, MP4, WebM, WAV, MP3, FLAC and Ogg, subject to device decoders and editor limits. The preview is local. Only a confirmed import writes the result, prompt, credit and provider label to the current workspace’s local History. The usual limit is 40 results and 128 MiB. Rights are user-confirmed. A credit line or a website membership does not establish permission to publish.

Run `bash packaging/acceptance.sh generation` with a built frontend and server. The test checks provider choices, the exact copied prompt, absence of external traffic, rejected files, local previews, consent, credit retention, refinement, mobile layout, the local model route and media insertion. No actual provider account, payment, API grant or real generation on the provider sites was tested.
