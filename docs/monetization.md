# Social Studio plans

## Private alpha.9 · 26 December 2026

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

## Earlier market comparisons for review

These are public price snapshots. Taxes, markets and billing periods vary.

| Reference | Observed offer | Implication for Studio |
| --- | --- | --- |
| [Adobe Express](https://www.adobe.com/express/pricing) | Free includes design and scheduling to one account per network. The regional Premium quote was €11.89/month including VAT. | Scheduling alone is a weak upgrade. Demonstrate a complete branded campaign with reusable layouts, extended carousels and motion export. |
| [Buffer](https://buffer.com/pricing) | Free allows 10 scheduled posts per channel. Essentials starts at $60/year for one channel. | A creator managing several channels can predict the cost of one creator subscription. |
| [Later](https://later.com/pricing/) | Starter costs $18.75/month billed yearly for one person and a set of eight profiles, with 30 scheduled posts per profile. | Reserve the higher-priced Team offer for genuine collaboration. |

Annual Pro costs $7.50 per month equivalent, saving $18 against twelve monthly charges. Show **$90 billed yearly** prominently and offer monthly payment alongside it. Avoid lifetime promises while network integrations need continuing maintenance.

For the first paid cohort, measure conversion after a successful free export, renewal, refunds, support time and delivery costs per subscriber. Separate failed checkouts from decisions to stay Free. Test checkout with creators in Togo in French and English before expanding distribution. Collect aggregate counts with permission and exclude designs, captions, keys and social credentials.

## Shared plan

The optional [account service](accounts.md) links a verified owner to one subscription and allows independent device sessions. Production clients need the same [service origin](account-host.md). Its server checks the provider rather than relying on a local purchase flag. The single-installation pilot below remains available when no account origin is configured. Shared accounts use a separate grant model and require the seller to confirm licensing terms. Cross-store receipt support and webhooks remain open.

## Direct sales through Freemius

Freemius acts as [merchant of record](https://freemius.com/help/documentation/getting-started/) for direct checkout. Its [published App pricing](https://freemius.com/pricing/) has no setup or monthly fee. The [fee schedule](https://freemius.com/help/faq/pricing/) lists **3.8% plus $0.50 per USD transaction, plus gateway fees**. Check the actual contract in **Earnings → Payouts Information → Fees Breakdown**. The percentage applies to the charge including taxes.

| Illustrative charge without tax | Freemius fee alone | Balance before gateway fees and operating costs |
| --- | --- | --- |
| $9.00 monthly | $0.84 | $8.16 |
| $90.00 annual | $3.92 | $86.08 |

These rounded examples exclude processing, currency conversion, refunds, chargebacks, payout costs and hosting. Model store receipts separately. [Freemius lists Togo](https://freemius.com/help/documentation/selling-with-freemius/supported-countries/) with at least one payout option. Confirm the actual bank route and settlement currency. Country listing alone does not establish XOF checkout or local mobile money support.

### Dashboard setup for the owner

1. Sign in to the [Freemius Developer Dashboard](https://dashboard.freemius.com/login/) as the business owner. Complete the business and verification details requested. In **My Profile → Payout Method(s)** choose a valid USD payout route. [Eligible balances](https://freemius.com/help/documentation/selling-with-freemius/your-earnings/) of at least $100 are processed on the 10th after the eligibility delay. January sales, for example, can first pay out on 10 March.
2. [Create an App product](https://freemius.com/help/documentation/saas/app-integration/) named **Elcomware Social Studio**. Supply support contact details, branding, terms, privacy and refund information. Keep licence keys visible to buyers for the initial direct activation flow.
3. In [Plans → Add Plan](https://freemius.com/help/documentation/saas/saas-plans-pricing/), prepare separate sandbox plans for Mini, Max and Ultimate. Free is local. Confirm prices, renewal periods, supported currencies and licence terms with the owner before any sale.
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

## Optional packs for every plan

Start with a free sampler and an approved one-time price for an original themed pack. Offer four examples, the file count, supported aspect ratios and commercial-use terms before purchase. Buyers keep the files if they cancel a subscription. A separate licence for the pack should allow publishing finished posts and explain limits on reselling source files. Obtain rights to redistribute every font, photo and design before putting them on sale. The [pricing page](https://freemius.com/pricing/) lists an extra 2.3% for the WordPress and Templates category. Confirm how Freemius classifies the pack before forecasting its margin.

1. In **Packs** create and export the collection. Test its JSON in a second empty installation. Check the exported carousel and an offline reopen. Keep the product version and source artwork in your own release records.
2. Create a separate [Templates & Kits product with one-time pricing](https://freemius.com/help/documentation/selling-templates/templates-plans-pricing/). Put the JSON, usage terms and installation instructions in a ZIP. [Upload it as an unreleased version](https://freemius.com/help/documentation/selling-templates/deployments/). Use a sandbox purchase to check customer access before releasing any paid file.
3. Add the customer instructions to Freemius. After purchase, download the ZIP, extract it, open Studio and choose **Backgrounds → My background packs → Import pack**. Select the JSON and choose a background. Check the [confirmation email and Customer Portal download](https://freemius.com/help/documentation/selling-templates/distribution/) with a test buyer.
4. After commercial sign-off, configure direct desktop and web builds with the approved product and plan IDs described in [the operator guide](freemius-adapter.md). Billing and each pack purchase are independent. Studio can open a [hosted checkout](https://freemius.com/help/documentation/checkout/integration/hosted-checkout/). The price and charge are confirmed on Freemius. Importing a file does not grant Pro.
5. Keep purchases out of the mobile alpha. Add verified ownership records, restores, refund reconciliation, entitlement checks and store-specific purchase flows before launching an in-app library of paid packs. The current JSON files are portable. The app does not restrict copying by a buyer or check ownership of an imported file.
