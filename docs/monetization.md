# Social Studio plans

## Next phase · owner requirements for M27–M33

The target is a single Social Studio product with Free, Mini, Max and Ultimate plans. Use annual terms for paid plans **and** separately sold packs. A top tier at $500+ per year is a value target. Prices, included features and live products still need approval. The [board](pro-sprint.md) tracks these requirements separately from completed work.

### M27 · Make access configurable

Give authorised operators a plan matrix. One row represents a tool, inspector control, collection, export format, quota, network, publishing action or scheduling rule. Columns represent the four plans. Support explicit on/off values and validated limits. Keep manual sharing, posting now, automatic scheduling and each destination separate. Plan access never replaces consent, provider credentials or the user's approval of the content.

Store versioned policy and approved offer mappings on the server. Include draft preview, change summary, validation, audit history, rollback and a decision on existing subscribers before publication. Allow edits to existing capabilities without rebuilding. Prevent arbitrary checkout URLs, duplicate mappings, unauthorised edits and blank or inconsistent limits. Clients render the same decisions and explain what unlocks a feature. Recheck server operations at request, queue and dispatch. Test offline expiry with bounded cached access, a usable Free fallback and intact drafts.

### M28 · Give each collection a reason to buy

Review all 24 background options across six families, then inspect all 13 industry packs. Start with technology, education and NGOs. Give each a distinct art direction using photography, typography, material detail, diagrams and generous space for text. Provide light and dark options, adjustable colour, crop, focal point, texture and contrast where appropriate. Preserve saved style IDs. Avoid repeating a layout with different colour swatches.

Show the actual editable designs before purchase. Pair backgrounds with coordinated posts, carousel sequences, data graphics, procedures, workflows and short video covers. Include a free sample, inventory, formats, offline size, usage rights, updates and annual terms. Check real exports at 1:1, 4:5, 9:16 and 16:9, including longer French text, logos and readable previews on phones. Record source rights for every asset before redistribution. Evaluate whether each collection saves work for a non-designer while retaining precise controls for experienced users.

### M29 · Give Elcomware its own optional pack

Use the same builds per platform for Elcomware and customers. Provision access at no charge through an explicit, revocable server grant for authorised Elcomware accounts. Keep new documents neutral, including for owners. Let an eligible user install the pack, choose it per project and reopen authorised work offline. Never use an email-domain shortcut, a hard-coded owner key or a client-side switch to award access.

Review the original rebrand archive in the private repository for approved logo variants, colours, type, imagery and licences. Build service announcements, case studies, carousels, process diagrams and video covers for Brand & Identity Systems, Custom Software & Digital Workflows and Ergonomic Hardware & Spaces. Include a Discover → Develop → Deploy series. Use approved copy and examples cleared for distribution.

Inspect legacy references, including `frontend/public/assets/{ew,ink,light}.png`. Provide a migration for existing projects before withdrawing private assets. Keep restricted files, names, thumbnails, manifests and downloads out of unauthorised responses and public bundles. Authorise downloads server-side, verify pack integrity and scope offline storage to the account. Test cross-account access, shared devices, sign-out and revocation. Preserve customer work and explain any missing private resource.

### M30–M31 · Annual checkout, activation and restore

1. Map each paid plan and separately available pack to a verified Freemius product, plan and annual price. Confirm the product type supports the intended licence and renewal model in sandbox. Keep Free usable without checkout. Only show an active purchase action when the offer, price, rights, channel and fulfilment are approved. Keep unapproved mobile purchase links off while allowing eligible signed-in users to restore access.
2. Show the annual total, renewal terms and included rights before opening the matching hosted checkout. Configure customer-visible keys. Follow the [app integration guide](https://freemius.com/help/documentation/saas/app-integration/) and [activation settings](https://freemius.com/help/documentation/saas/integrating-license-key-activation/). The buyer receives a key by email, signs in and chooses Activate in Social Studio. Provide a recovery path for lost email. Keep credentials, keys and provider secrets out of logs, analytics and client bundles.
3. Verify payment, licence, product, plan, customer binding, environment and expiry on the server before awarding access. A return page, local import or typed key alone grants nothing. Store independent account records for the plan and each purchased pack. Avoid selling access twice. Show what is included, purchased separately or granted privately and when each expires.
4. Reconcile verified events and provider state with retry-safe processing. Follow the [renewal lifecycle](https://freemius.com/help/documentation/selling-with-freemius/license-renewals-mechanism/). Preserve access through the verified paid term when renewal is cancelled unless the licence is revoked. Extend on verified renewal. Remove only the affected grant on expiry, refund or revocation. Preserve independently valid access, saved projects and previous exports.
5. Exercise fixtures before using an authorised Freemius sandbox. Test wrong product, account mismatch, repeated activation, delayed or duplicate events, offline restart, plan change, cancellation, renewal, expiry, refunds and restore. Keep live products, purchases and public deployment disabled. The current [pilot](freemius-adapter.md) still has a single checkout selection and one-off offer labels.

### M32–M33 · Verify continuity

Verify the same signed-in project, media, editable layers and active rights on Android, Linux and web, with a separate offline and account-switch pass. Local media IDs alone cannot restore the image on another device. Check each screen in English and French on phone, tablet, laptop and desktop, including keyboard, touch, focus and both editor modes. Record simulated checks separately from real hardware, sandbox transactions and live channel approval. Do not close blocked stories on fixture results alone.

## Historical baseline · private alpha.9 · 26 December 2026

One account should restore the same verified plan on each device. Free includes a complete image workflow. Paid tiers add features and template collections. Standalone packs are separate from subscriptions. Prices and payment activation require owner approval.

| Plan | Access added at this level |
| --- | --- |
| Free | Free packs, image search, core editing, up to five pages, image export and manual sharing |
| Mini | Mini packs, up to twenty pages, PDF and ZIP export for longer designs |
| Max | Max collections and MP4 export on supported devices |
| Ultimate | All built-in industry packs and automatic posting to authorised accounts |

Private guests can try the plan comparison from Home. The unconfigured pilot opens with Ultimate preview for continuity. Preview changes last only for that session. Signed-in access follows the account service. Commercial builds default to Free without a verified paid plan. Existing Pro plan IDs keep Ultimate benefits. Keep original projects and editable backups available on downgrade.

Automatic delivery of single images requires provider credentials, per-destination approval and an online host. Never present a preview as a paid licence or a completed purchase. Paid app-store activation, verified restore and standalone pack fulfilment need separate acceptance. The mobile client does not open a direct purchase flow.

Show the upgrade offer when someone needs page six, MP4 or automatic posting. Offer a free alternative at that point. Keep local drafts and editable backups accessible after expiry. Never delete extra pages. Offer to copy up to five pages into a new free project. Keep the ability to inspect and cancel queued jobs.

Describe current limits beside the offer. [Automatic publishing](publishing.md) currently targets **single images** on Mastodon, Bluesky, LinkedIn and Facebook Pages. Each destination needs separate approval. The host must stay awake and online. Test codec support before offering MP4 on a device. Do not advertise unattended cloud delivery or automatic video and carousel publishing yet.

For the first paid cohort, measure conversion after a successful free export, renewal, refunds, support time and delivery costs per subscriber. Separate failed checkouts from decisions to stay Free. Test checkout with creators in Togo in French and English before expanding distribution. Collect aggregate counts with permission and exclude designs, captions, keys and social credentials.

## Shared plan

The optional [account service](accounts.md) links a verified owner to one subscription and allows independent device sessions. Production clients need the same [service origin](account-host.md). Its server checks the provider rather than relying on a local purchase flag. The single-installation pilot below remains available when no account origin is configured. Shared accounts use a separate grant model and require the seller to confirm licensing terms. Cross-store receipt support and webhooks remain open.

## Direct sales through Freemius

Use annual pricing for Mini, Max, Ultimate and individual paid packs. Confirm the checkout amount, provider fees, payout eligibility and refund terms before setting any price. Keep sales disabled during tests.

### Dashboard setup for the owner

1. Sign in to the [Freemius Developer Dashboard](https://dashboard.freemius.com/login/) as the business owner. Complete the business and verification details requested. In **My Profile → Payout Method(s)** choose a valid USD payout route. [Eligible balances](https://freemius.com/help/documentation/selling-with-freemius/your-earnings/) of at least $100 are processed on the 10th after the eligibility delay. January sales, for example, can first pay out on 10 March.
2. [Create an App product](https://freemius.com/help/documentation/saas/app-integration/) named **Elcomware Social Studio**. Supply support contact details, branding, terms, privacy and refund information. Keep licence keys visible to buyers for the initial direct activation flow.
3. In [Plans → Add Plan](https://freemius.com/help/documentation/saas/saas-plans-pricing/), prepare separate sandbox plans for Mini, Max and Ultimate. Free is local. Confirm prices, annual renewal terms, supported currencies and licence terms with the owner before any sale.
4. Record the numeric product and distinct paid plan IDs. Choose **Plans → Get Checkout → Sandbox** and a controlled inbox. Test each tier and confirm the receipt and licence email. Keep sandbox links and credentials private.
5. Configure the test host using the [direct installation settings](freemius-adapter.md) or [shared account settings](accounts.md). Keep sandbox mode enabled. Verify each purchase, refresh, restore on another client, expiry, invalid credentials, refunds, upgrade and downgrade. Ensure a failed checkout grants no access.
6. After acceptance and owner approval, use the dashboard's production checkout link on the website and in the system browser for directly distributed desktop builds. Make billing management, cancellation and recovery easy to find. Confirm renewal terms and total price before payment.

## One subscription across platforms

**First milestone — direct licence activation.** Freemius creates an installation and increments the activation count. Protect the installation ID and licence key. The local adapter keeps the key in memory by default. Re-entering the original key after restart should reuse the activation. Keep master API credentials and the product secret on trusted servers only. A checkout redirect, a plan name or a client-side flag grants no rights. Activation validates an installation. It provides neither account identity nor project sync.

**Next milestone — shared account access.** Link each verified purchase to an authenticated Studio account. Store the provider, external purchase ID, plan, validity and renewal state. Enforce unique ownership and check existing purchases before offering another subscription. A creator who signs in elsewhere should regain their verified tier without a second charge. Keep project sync a separate service.

| Distribution | Purchase and restore path |
| --- | --- |
| Web and direct desktop | Freemius hosted checkout. In the hosted service, verify purchases on the server and isolate each account. Keep the current single-user loopback server private. |
| iOS and Mac App Store | Offer equivalent paid subscriptions via StoreKit, restore purchases and recognise verified account access. Omit key entry and external checkout by default. Review [Apple guidelines 3.1.1 and 3.1.3(b)](https://developer.apple.com/app-store/review/guidelines/) before submission. |
| Google Play | Use Play Billing for in-app upgrades and restore verified purchases. A [consumption-only build](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en) can allow sign-in to existing access with purchases disabled. Avoid external checkout prompts unless an applicable [payments programme](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en) permits them. [Togo supports developer and merchant registration](https://support.google.com/googleplay/android-developer/answer/9306917?hl=en). |

### Release checks for shared access

- Verify [Freemius webhook signatures](https://freemius.com/help/documentation/saas/events-webhooks/) against the raw request body with the product secret. Reject mismatched products and environments. Deduplicate events, reconcile out-of-order updates against provider state and test renewals, cancellations, refunds and revocations. Verify Apple and Google transactions independently.
- Keep the same capability rules in Go across hosts. Gate paid operations at the service boundary, including scheduled dispatch. If access lapses, hold the job for review and offer manual handoff. Never silently publish a delayed job after renewal.
- Test paid-through cancellation, loss of connectivity, account switching, device replacement and purchase restoration on each target. Confirm an existing subscriber can use their paid plan on another platform without rebilling. Check that every store build excludes direct activation and payment prompts intended for other channels.
