# Online images in Social Studio

Use the bundled image library or local files offline. Online image search sends the words and selected filters to the selected enabled providers. Each provider receives only the parameters it supports. Choosing all sources runs those queries in parallel. It does not transmit project files, captions, branding or account credentials to photo providers.

Review the source page before publishing. A licence label comes from catalogue metadata and cannot establish the rights of a model, property owner or trademark holder. Keep the attribution with the design. Include the author, source, licence link and description of changes with published adaptations where required. A search match is not rights clearance.

## Choose the service

From **Home** choose **Find free images**. In either editor choose **Free images** on the tool rail. In **Media library** use **Find free images** to save a copy for later. In the workspace, Ctrl+K or ⌘K can prefill a service and query, such as `Openverse beach`. Search starts only after you submit.

Clear **All available sources** to pick one provider. Tick more boxes for a combined search. Each provider shows its own result count or reason it could not be searched. An unavailable provider does not remove previews from another service. Review the credit and source link before using a photo. The library saves a local copy. Using an image in a project adds its credit to the English and French captions.

An Openverse result can originate on Flickr, Wikimedia Commons, WordPress Photo Directory or StockSnap. For instance, **Flickr via Openverse** means the app used the Openverse API to find a photo hosted by Flickr. Selecting **Wikimedia Commons** queries the Commons API directly. The same photo found twice can be returned once.

## Sources

| Source | Access | Scope |
| --- | --- | --- |
| [Openverse image API](https://api.openverse.org/v1/images/) | Anonymous trial quota or operator-supplied bearer token | Flickr, Wikimedia, WordPress Photo Directory and StockSnap records marked CC0, public domain or CC BY. Sensitive results disabled. |
| [Wikimedia Commons](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia) | No key | Bitmap files with usable licence metadata, an attribution for CC BY and no declared restrictions. |
| [Art Institute of Chicago](https://api.artic.edu/docs/) | No key | Public-domain works with image identifiers and dimensions. |
| [Pexels](https://www.pexels.com/api/documentation/) | Optional operator API key | Use as part of a design under the [Pexels licence](https://www.pexels.com/license/). Never resell or redistribute standalone images. |
| [Pixabay](https://pixabay.com/api/docs/) | Optional operator API key and a writable cache | Photos only, with SafeSearch enabled. Use in a new creative work under the [Pixabay terms](https://pixabay.com/service/terms/). |

Social Studio uses Openverse. Openverse has neither endorsed nor certified Social Studio. Review its [terms](https://docs.openverse.org/terms_of_service.html) and [consumer API](https://api.openverse.org/v1/) before distribution. For production, register with Openverse and supply its current bearer token as `STUDIO_OPENVERSE_TOKEN` to the Go process. Operators must rotate expiring tokens. Anonymous search has a small daily allowance. Do not ship a shared key inside desktop or mobile binaries. Set `STUDIO_PEXELS_API_KEY` only on an installation authorised to use that account. Pexels integrations must show a prominent link to Pexels and credit the photographer with a link to the photo. No provider credentials are required to open Studio or to use local assets.

The editor uses the same native bridge and HTTP requests for these routes. Every workspace has a new catalogue instance. No third-party URL is loaded in the webview. Imported pixels are portable JPEG data URLs. No stock download is available by passing an arbitrary remote URL.

## Pixabay setup

Pixabay is off by default. Review the [API documentation](https://pixabay.com/api/docs/), [content licence](https://pixabay.com/service/license-summary/) and [terms](https://pixabay.com/service/terms/) before enabling it. Set `STUDIO_PIXABAY_API_KEY` in the Go host environment for an authorised installation. Use a dedicated key for each independent host cache. Keep it out of builds and client settings, and redact outbound API query strings from logs. The provider requires the key in the HTTPS search URL. The app never sends it to image hosts or the editor.

- Submit searches manually. The picker identifies Pixabay on results, links to the photo and licence, and carries the contributor credit into the design. API source identification applies even when credits on a finished design are optional.
- Each search requests photos with SafeSearch and applies orientation and licence filters. Square crops are not inferred. Only square originals pass that filter. Preview URLs stay in Go. Selecting an image downloads the scaled version, up to 1280 pixels on its longest side, and stores a JPEG in the design. No hotlinks, bulk downloads or automated polling.
- Search metadata, including empty results, is cached for 24 hours per API key in `social-studio/pixabay` under the host OS user cache directory. The SQLite cache uses digests for keys and queries and excludes raw search strings, profile photos, project data and import IDs. Matching queries share results across workspaces and restarts. Expired records are removed on subsequent use. Use persistent local cache storage on servers. If storage is unavailable, the app declines the request.
- The host allows up to 100 new searches per rolling minute per key. It observes exhaustion and reset headers, including HTTP 429, and serves cached searches during a pause. At 1,024 cached result pages, new searches wait for an entry to expire. Independent hosts cannot coordinate these limits.
- Use photos in original compositions. Resizing, cropping or applying a filter alone does not permit redistribution. Check recognisable people, trademarks, commercial use and other restrictions before publishing. Never bundle standalone photos in a paid or free pack.

## Contract

- `GET /api/media/sources` returns a sources list with id, name, website, enabled state and accepted licence classes. It omits credentials.
- `GET /api/media/search?q=coast&source=all&license=all&orientation=any&page=1` returns items, page, more, warnings and sources. Each selected provider reports an id, status, usable result count and optional message. The only required parameter is q, up to 100 characters. Use all, one ID or a comma-separated set, for example `source=openverse,artic`. Available IDs are openverse, wikimedia, artic, pexels and pixabay. Licences are all, public, by and stock. The stock filter includes enabled Pexels and Pixabay sources, each with its own terms. Orientation is any, portrait, landscape or square. Page numbers run from 1 to 20.
- Each result carries id, source, sourceUrl, title, author, license, licenseUrl, attribution, width, height and a JPEG thumbnail data URL. Source filtering can leave a page empty while more results exist. Failures on one source leave other sources available with a warning.
- `POST /api/media/import` takes `application/json` with `{"id":"<result-id>"}`. The response adds dataUrl and reports actual output dimensions. IDs expire after 20 minutes, 192 newer selections or a workspace change. Search again after expiry.
- Search fetches up to four records per source or ten from a single source. No subsequent pages are requested automatically. Image responses must decode as JPEG or PNG. Import accepts at most 12 MiB and 16 megapixels, scales down to a maximum edge of 1920 pixels, removes metadata and flattens transparency over white. Preview limits are 2 MiB and three megapixels. Redirects are rejected. Network operations have deadlines. Unavailable or unsupported media is skipped.

## Verification

Run `go test -race ./internal/media/...` for offline provider fixtures, filtering, native transfer, attribution, isolation, media bounds and error handling. Use `STUDIO_TEST_IMAGE_SOURCE=openverse go test -count=1 -run TestOnlineImage -v ./internal/media` for one explicit live search and import. That check uses real provider quota. It neither stores a library item nor publishes a post.

Pixabay verification used simulated responses for query filters, attribution, selected JPEG import, cache reuse, expiration, concurrent requests and quota handling. A live Pixabay check still requires an authorised key. Set `STUDIO_TEST_IMAGE_SOURCE=pixabay` in the same command for a single manual trial.

### Alpha.9 live check

On 26 December 2026, **beach** returned usable previews and one successful import from each unkeyed service via the native Go request handler. Openverse returned 9 previews and a 1024 × 768 import, Wikimedia Commons 5 and 1920 × 1532, and the Art Institute of Chicago 10 and 1686 × 1246. This was a test host. Results change with network conditions, image availability and provider limits. A physical Android test is still due.

If some providers fail, keep browsing the results already available. On the first page, retry failed sources independently. With no online results, switch to the device library. On narrow screens expand Sources to choose services, then collapse the list for more room. Opening a preview shows the photo, origin, usage details and import action. The editor retains the credit.

The service starts previews per provider as results arrive. Where supported it tries another size for the same work. A busy Commons search can use a first-page filename-prefix query with narrower coverage. No secondary provider is substituted for a selected service. Pexels and Pixabay still need operator keys.

### Linux alpha.6 live check

On 26 December 2026, an Openverse-only browser search for beach returned three usable Flickr previews and a partial-preview warning. Import saved a 1024 × 768 CC BY 2.0 photograph. Both captions retained its credit after reopening. Direct Commons and Art Institute searches were unavailable from the test host. The UI and provider fixtures cover partial failure, no results and offline use. Pexels and Pixabay require operator credentials for live testing.
