# Provider marks in the private build

The editor, home, planner and account chooser share `ProviderMark`. A preset selects a design size and the account chooser can hold a local reminder profile. Neither promises a verified API connection. Keep marks out of user artwork, downloadable packs and exports. The artwork is bundled locally. Exact sources, copyright notices and upstream Git blob IDs are in [provider-notices.txt](../frontend/public/provider-notices.txt).

## Current uses

- [Sign in with Google](https://developers.google.com/identity/branding-guidelines) uses the gradient G, a white outlined button, a local Google Sans Medium subset for English and French and the full action label. Separate account linking uses text.
- [Google Drive](https://developers.google.com/workspace/drive/api/guides/branding) uses the full-colour logo with localised labels and tooltips for opening and connecting Google Drive.
- [Mastodon](https://joinmastodon.org/trademark) identifies the destination service using the logo from its project. Studio does not use this mark to name or endorse the application.
- [Bluesky](https://bsky.social/about/support/trademarks) section 4.1 covers a profile link or a non-interactive display next to the account handle. The butterfly appears only beside a domain-shaped Bluesky handle in saved manual profiles. The general chooser has no such handle.

## Where labels stay in place

These are decisions for this build. Review the exact placement again when provider permissions or integrations change.

| Network | Reason for the neutral treatment |
| --- | --- |
| [WhatsApp](https://www.meta.com/brand/resources/whatsapp/whatsapp-brand/) | Meta requires assets from its own resource centre. No verified download from that kit is bundled. Use the full name and a generic message symbol. |
| [Instagram](https://www.meta.com/brand/resources/instagram/instagram-brand/), [Facebook and Threads](https://developers.facebook.com/docs/app-review/resources/logos/) | No approved official resource kit verified for these placements. Do not recreate glyphs with type or a gradient. |
| [LinkedIn](https://brand.linkedin.com/in-logo) | No approved API client or qualifying profile link has been established for these surfaces. |
| [TikTok](https://developers.tiktok.com/docs/en/getting-started-design-guidelines) | Written permission is required. |
| [YouTube](https://developers.google.com/youtube/terms/branding-guidelines) | The labels do not link to YouTube content or an active YouTube integration. |
| [Pinterest](https://business.pinterest.com/brand-guidelines/) | The badge requires a call to action and profile context absent from the size selector. |
| [X](https://about.x.com/content/dam/about-twitter/x/brand-toolkit/x-brand-guidelines.pdf) | No express authorization established for this product placement. |
| [Snapchat](https://www.developers.snap.com/snap-kit/app-review/brand-guidelines) | No reviewed Snap Kit placement or approved brand assets. |

Google and Bluesky vectors are sourced through the repositories in the notices. Check them against the providers’ current download kits during release review. Inclusion in a graphics library alone does not establish trademark permission.
