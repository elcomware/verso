# Social Studio · product research and design decisions

**26 December 2026 · Elcomware · Engineering and design review**

The next release should make one task easy. A marketer should be able to correct one word on a finished design, make that word gold, adapt the post for a second placement, and see exactly what each audience will receive. If any step breaks the layout, the editor should point to the affected object and offer a reversible fix.

This review covers 12 products. It uses vendor documentation, publishing API references, W3C guidance, the [Elcomware brand pack](elcomware_brand_assets.zip) and the [existing Scrum stories](backlog.json). The comparison describes documented features. The recommendations and test cases are design decisions for Social Studio. No paid accounts, live campaigns, user studies or comparative performance measurements were used. Recheck eligibility and media rules when implementing each connector.

## What to build first

| Priority | User outcome | What to implement | Existing stories |
| --- | --- | --- | --- |
| 1 | Edit what I see | A selected object, a text caret, range formatting, named layers, precise positioning, keyboard and touch alternatives | EW-009, EW-011–012 |
| 2 | Keep Elcomware recognisable | Protected logo, restrained backgrounds, independent copy and ornament, contrast checks on the actual crop | EW-008, EW-014–020 |
| 3 | Adapt a campaign once | Linked sizes, editable overrides, contact sheet with warnings and per-account previews | EW-021–026 |
| 4 | Trust each publication | Explicit account and format, approved revision, local and server times, receipt or manual completion | EW-058, EW-060–075 |
| 5 | Scale a proven design | Batch creation from local data, reusable bindings, timed captions and per-item recovery | EW-025, EW-029, EW-032, EW-039, proposed batch work below |

The first two priorities address the current request. The rest belong to subsequent increments. The story references indicate a proposed implementation order. Existing release status stays unchanged.

## Twelve products and the decisions they inform

### Design and production

| Reference and documented workflow | Constraint or failure to anticipate | Decision for Elcomware |
| --- | --- | --- |
| **Figma** lets a user [double-click or press Enter](https://help.figma.com/hc/en-us/articles/360039956434-Guide-to-text-in-Figma-Design) to edit a text layer. [Text resizing](https://help.figma.com/hc/en-us/articles/27378154668951-Adjust-text-dimensions-and-resizing) separates box dimensions, reflow and type scaling. | A writer can unintentionally change font size when they meant to wrap a line. A fixed-height box can overflow after translation. | Make side handles change line wrapping. Expose font size as a separate command. Default to an automatically growing height with a visible boundary warning. |
| **Canva** changes the [toolbar by selection](https://www.canva.com/design-school/resources/using-and-customizing-templates/), supports [layer ordering](https://www.canva.com/help/finding-and-arranging-layers/) and permits [partial template locks](https://www.canva.com/help/brand-template-locks/). | A full lock prevents a useful copy change. An unrestricted layer lets an editor accidentally distort a logo. Locked templates require a deliberate update process. | Offer **Editable**, **Copy only** and **Locked**. Show what the lock protects in the layer list. Start branded templates with protected geometry and editable text. |
| **Kittl** makes [texture a separate layer](https://help.kittl.com/editing-and-design/adding-textures/) with opacity, blending and masks. Its [type effects](https://help.kittl.com/editing-and-design/text-shadow-effects/) expose offset, angle and blur. | A texture attached to the whole board can colour the wordmark or obscure small type. Too many independent effects make successive posts inconsistent. | Clip texture to ornament or background only. Show a small default adjustment set and put detailed controls in the inspector. Use high-contrast type before considering any shadow. |
| **Adobe Express** places [social safe zones](https://helpx.adobe.com/express/web/publish-and-share/share-to-social-media/optimize-your-design-for-social-media-using-social-safezones.html) over the working canvas. Its [scheduler](https://helpx.adobe.com/express/web/publish-and-share/schedule-manage-posts/media-specifications.html) lists different media limits by destination. | A file may export correctly yet end up behind a platform control or be rejected by a specific publishing route. The vendor's scheduler limits only describe its own service. | Show guides per placement, never burn them into an export. Validate against our connector and the selected account. Identify stale or unknown rules rather than silently accepting them. |
| **VistaCreate** [copies a design into several sizes](https://support.create.vista.com/hc/en-us/articles/360033989293-How-to-resize-designs-in-VistaCreate), opening each result in a separate tab. | Independent tabs multiply the places a typo must be fixed. Different aspect ratios require visual review. | Keep related outputs on one review sheet. Keep a shared headline, a local crop and a separate French override. Allow one placement to be detached explicitly. |
| **Penpot** uses [sets and themes of design tokens](https://help.penpot.app/user-guide/design-systems/design-tokens/) for reusable values. Later sets override earlier ones with the same names. | A small change in priority can silently alter the appearance of a whole campaign. | Show the active brand kit, version and resolved colour. Keep an approved project pinned to its original kit. Preview a proposed kit update before applying it. |
| **Creatomate** maps [spreadsheet columns to editable fields](https://creatomate.com/docs/fundamentals/bulk-generation/how-a-feed-works) and renders each row against a template copy. [Canva Bulk Create](https://www.canva.com/help/bulk-create/) also maps data, but previews freeze video at the first frame. | A single mismatched column can spoil a whole batch. A still preview can miss a clipped caption later in a clip. | Import a local CSV, bind fields once, inspect the longest entry and the first, middle and last video frames. Flag individual failures and retry only those rows. Keep every output a draft. |
| **Descript** provides [a separate composition for each caption translation](https://help.descript.com/repurpose/translate-captions) and [subtitle and video exports](https://help.descript.com/export-and-share/export-and-publishing-overview). | Translation length and scene timing may diverge. Subtitles embedded in pixels are costly to correct. | Keep language-specific caption tracks with shared scene IDs, independent timing corrections and a choice between separate subtitle files and captions rendered into the video. |

### Scheduling and approval

| Reference and documented workflow | Constraint or failure to anticipate | Decision for Elcomware |
| --- | --- | --- |
| **Buffer** starts with [one message and separate network versions](https://support.buffer.com/en-us/articles/scheduling-posts-4Qdld7giAZ). Its [queues have recurring times per channel](https://support.buffer.com/articles/setting-up-your-timezones-and-posting-schedules-P4iSag90Fl). | In the documented composer, several accounts on one network share a box and networks can receive different attachment counts. A company and its founder may need different copy. | Give every account its own final preview and exact media count. Offer linked defaults, then permit an individual override. Require a choice when a destination cannot take all the pages. |
| **Later** distinguishes [automatic posting and notification handoff](https://help.later.com/en/articles/14682177). It documents [expired connections and unfinished handoffs](https://help.later.com/en/articles/14689473). | A reminder can arrive even when nobody finishes posting. Credentials may expire after scheduling. | Identify who must finish the post, show what the host can currently do, provide the media and copy, and record a manual confirmation separately from a network receipt. |
| **Hootsuite** lets teams inspect a [calendar by status](https://help.hootsuite.com/s/article/manage-content-calendar). Its [approval workflow](https://help.hootsuite.com/s/article/ask-for-approval) expires scheduled posts that still need approval at the deadline. | A post can miss its moment while it sits in review. Publishing outdated material automatically can compound the error. | Show items awaiting approval before their deadline. Put expired items in a review list with a named owner and an explicit reschedule action. |
| **Planable** supports [ordered approval stages](https://help.planable.io/hc/en-us/articles/21715417710876-Multi-level-approvals) and can [unschedule a post when approval is revoked](https://help.planable.io/hc/en-us/articles/21715307378204-Schedule-posts-automatically-on-Approval). | One reviewer at a level can satisfy that level. A client may require a specific person. Approval of artwork alone does not settle the account, time or audience. | Show the exact reviewer rule. Bind sign-off to the rendered revision and destination. Keep publishing consent separate. Withdraw eligible outstanding jobs on revocation and surface any job already in progress. |

## The working canvas

### Selection and editing

Use one control surface per decision. A compact toolbar handles frequent edits. The inspector handles precise measurements. A resizable layer outline makes overlapping objects reachable. The desktop title bar keeps project, save, export and window actions steady while selection changes.

| User action | Visible response | Guard against errors |
| --- | --- | --- |
| Select an object once | Show an outline, resize handles, layer name and relevant tools | Selecting never moves an object. The first few pixels of pointer movement should not accidentally drag it. |
| Double-click a text object, press Enter, or tap Edit text | Place the insertion point inside the selected text. Offer family, weight, size, colour, emphasis, alignment and spacing | Keep the caret and selection when choosing a colour. Support accented characters and composition input. Never trigger object shortcuts while typing. |
| Highlight a word and change its emphasis | Apply the change only to the chosen characters. Show mixed values honestly when formatting differs | Bold, italic and colour survive save, import, redo and all export paths. Keep paragraph alignment at paragraph level. |
| Select an image or shape | Swap typography for crop, fit, fill, border, opacity or radius as appropriate | Restore the previous crop without rereading the original. Resetting a shape must leave unrelated layers untouched. |
| Select several objects | Offer align, distribute, group, move and lock | Use one undo step for one gesture. Keep original stacking order after ungrouping. |
| Clear selection or press Escape | End text editing first, return to the object next, then to the page | Preserve edits. Undo is the deliberate reversal command. A menu or colour picker should close before canvas selection changes. |

On a phone, keep the same selection semantics and show Apply, Cancel and text tools above the software keyboard. A tappable object list and numeric position fields should complement handles. Use the [W3C toolbar guidance](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/) for keyboard focus and offer [single-pointer alternatives to dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements). For example, a layer row can offer Move up and Move down.

The document should store editable runs and explicit layer geometry. Convert pasted text into the supported model, preserve paragraph breaks and discard unsupported formatting. Keep browser selection, hover, handles, tooltips and safe-zone guides out of the saved project. Preview and export should share font metrics and line-breaking rules. Verify this at two zoom levels and when text is edited during an autosave.

### Background art direction

The supplied archive defines the EW geometric interlock, dark and light surfaces, metallic accents, logo variants and minimum spacing. These proposals use that visual vocabulary. They need prototype review before any treatment earns approval.

| Composition brief | Treatment | Readability test |
| --- | --- | --- |
| Institutional announcement | One large folded plane at the far edge with a single lit bevel. Keep the shadow broad and the brass edge narrow. | The fold can leave the frame. It must never cross the name, date or mark. |
| Founder’s note | A quiet field resembling warm paper, with a restrained contour near the lower margin and a short editorial rule. | Squint at the phone proof. The quotation should attract attention before the rule. |
| Education or checklist | A fine technical grid fading into one corner. Align a small number with the text baseline. | No grid intersection should resemble punctuation, underline a word or compete with the list. |
| Impact figure | A large arc cropped beyond two edges. Give the number the highest contrast and the source a clear baseline. | A decorative curve cannot be mistaken for a chart, scale or data series. |
| Service spotlight | An architectural photo or a single precisely cut frame. Use a local darkening gradient behind the words. | Re-crop around the subject independently for portrait, square and wide. Keep faces clear of the text area. |
| Closing page | A quiet horizon, a short invitation and one accent. Allow more space around the mark than on an interior page. | The call to action and address stay legible when the post is reduced to a feed thumbnail. |

Produce **two genuinely different compositions in each of six families**, each with a light and a dark treatment. Review 24 options × 4 aspect ratios × 2 languages = **192 proofs** for EW-020. The full seven-size regression would produce 336 proofs. Changing the colour alone does not count as a different composition. Use original, editable geometry and save the seed, focal point, layer order and intensity. Keep grain and linework subtle enough to survive JPEG compression without moiré.

### Contrast decisions from Elcomware’s own colour values

These are calculated ratios for opaque, flat swatches in `brand_profile/brand_tokens.json` inside the supplied archive. The [W3C method](https://www.w3.org/WAI/WCAG22/Techniques/general/G18.html) uses relative luminance. The [minimum contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) gives 4.5 to 1 for normal text and 3 to 1 for qualifying large text, with exceptions including logotypes. Use 4.5 to 1 as the normal editorial target because social feeds often reduce text size.

| Foreground | Background | Ratio | Suggested use |
| --- | --- | ---: | --- |
| White `#FFFFFF` | Midnight Obsidian `#0F131B` | 18.60 | Dark headline |
| Obsidian Ink `#12161F` | Alabaster Mist `#F8FAFC` | 17.30 | Light editorial body |
| Antique Gold `#D4A853` | Midnight Obsidian | 8.43 | Short emphasis or section label |
| Obsidian Ink | Antique Gold | 8.21 | Primary button label |
| Titanium Silver `#C4CBD4` | Steel Charcoal `#181E2A` | 10.21 | Secondary copy on the dark shell |
| Burnished Bronze `#9E7328` | White | 4.25 | Avoid for normal body text |
| Antique Gold | White | 2.20 | Use for ornament only. Switch small copy to ink. |

A passing swatch pair does not certify a photo or gradient. Check the darkest and lightest patches directly behind the glyphs after cropping and after compression. Offer to move the ornament, darken the local image area, or change the text colour. Never alter the EW logo to fix an unrelated background. The supplied brand rules specify a minimum 16 px mark, 140 px horizontal lockup width and clear space of at least one quarter of the visible mark height on all sides.

## A campaign that exposes the differences

Use a five-page educational post about improving an institutional website. The pages carry the question, three checks and a closing invitation. Produce English and French versions, a square announcement, a portrait document and a short vertical teaser.

1. Start with the approved kit. Place one headline, one photo and one source line. Select a single word and give it emphasis. Lock the logo.
2. Link the headline across sizes. Recompose the French headline on the wide version, then change the English master. Confirm only the intended outputs change.
3. Inspect the whole campaign at thumbnail size. Open only the outputs flagged for a clipped line, conflicting emblem, low contrast or placement overlay. Inspect the middle of the teaser as well as its poster frame.
4. Give the company page a formal introduction and the founder a personal account of the problem. Show an independent caption, alt text, audience, page count, publishing route and local time for each destination.
5. Have a reviewer approve a specific version. Revise one caption. Hold that delivery for fresh review. Preserve the unaffected versions and their histories.
6. Simulate a network timeout after sending, a revoked account before sending and a manual mobile handoff. Only an actual remote receipt should count as verified publication. An uncertain send requires reconciliation before a second attempt.

### What the platform APIs change

| Channel | Primary evidence | Product consequence |
| --- | --- | --- |
| LinkedIn | The [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api?view=li-lms-2026-04) distinguishes organic multi-image posts, documents and sponsored carousels. | Name the actual route in the planner, including whether a company or person is posting. Let the user choose a document or image set where supported. Verify the current API version and account permissions when connecting. |
| Instagram | [Meta’s publishing guide](https://developers.facebook.com/documentation/instagram-platform/content-publishing) covers professional accounts, media containers and a public fetch requirement for URL-based media. | A local file path cannot satisfy that flow. Stage only the approved export for the required period with explicit authorisation. Check container status before publishing. Keep manual handoff available when the route is unavailable. |
| TikTok | [Direct Post guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines) rule out a private team uploader as the sole use case and restrict unaudited clients to private visibility. | Keep manual handoff for this internal tool. Revisit direct posting only if the product and audience qualify and the required review is complete. |

These checks complement the [current publishing guide](publishing.md). Competitors’ marketing claims do not establish Elcomware’s permissions. Keep the capability decision scoped to the account, placement, format, connection status and date last verified.

## Proposed work items and acceptance tests

The expanded plan includes the canvas and visual design changes under EW-091 through EW-100. CSV generation and recurring slots remain unestimated options. The remaining items refine the original backlog.

| Proposal | Backlog location | Demonstration required before acceptance |
| --- | --- | --- |
| Direct text editing and range formatting | Refine EW-009 and EW-012 | In “Travailler à Lomé”, emphasise only “Lomé”. Change the selection through the toolbar, type an accent, undo and redo. Save, reopen and compare the PNG, PDF and a video frame. |
| Addressable objects and keyboard parity | Refine EW-011 and EW-080 | Select a covered object from the layer list. Move it exactly 12 px using numeric input, undo the change, then reproduce it on a phone without dragging. |
| Protected kit fields | Refine EW-008, EW-015 and EW-059 | A writer can replace a headline in a protected layout. An attempted logo stretch fails. An authorised designer can issue a new version without silently rewriting an approved campaign. |
| Background quality and proofing | Refine EW-016–020 | Render the 192-proof set. Check the longest French copy, strongest pattern, darkest image, lightest image and a compressed phone preview. Record editorial sign-off by composition. |
| Linked formats with an exception list | Refine EW-021–023 | Change two linked outputs and leave a deliberate third override intact. Reset one local override. Confirm that all editing guides are absent from downloaded files. |
| Local CSV to draft campaign | New proposal after EW-021 and EW-025 | Map ten rows to two sizes. Include one missing image and one long title. Identify affected rows, fix those rows and regenerate only their outputs. Zero posts should be scheduled. |
| Caption timing and translation review | Refine EW-032 and EW-039 | Copy a scene with captions, lengthen one language and detect overlap. Review and export timed captions independently without changing audio. |
| Per-account publishing review | Refine EW-026, EW-058 and EW-061 | Give a founder and a company different copy on the same network. Show an omitted attachment before confirmation. Changing a destination invalidates the affected consent. |
| Recurring slots and missed approvals | New proposal alongside EW-027 and EW-062 | Define a weekly slot in Africa/Lome, preview the next three occurrences, reject a conflicting placement and hold expired approvals. No slot confers posting permission. |
| Recovery and manual completion | Refine EW-064, EW-065, EW-069 and EW-085 | Simulate an expired credential, interrupted send and unfinished mobile handoff. Show distinct actions and retain every confirmed receipt. No blind retry may duplicate a post. |

## How to judge the next build

Start from the same brief and device on each run. Capture the baseline before setting performance targets. Record time to first edit, time to produce three placements, selection mistakes, layout corrections, undo count and exports blocked by an unresolved problem. Compare desktop and phone separately.

For the release review, attach a project file, exported proofs, failed examples, target OS and version, and the exact code revision. Verify that editing, reopening and export work with the network disconnected. Keep automatic posting tests on fixtures until the owner approves the precise content and live destination. A feature comparison alone cannot close a Scrum story.

## Internal reference · Studiora

Studiora’s [editor description](https://github.com/elcomware/studiora/blob/main/README.md) and [release-readiness notes](https://github.com/elcomware/studiora/blob/main/docs/RELEASE-READINESS.md) informed EW-092 through EW-098. Its three working areas keep structure, a live canvas and selection-specific controls visible together. It updates a draft before autosave finishes, leaves the viewport stable and distinguishes a working preview from publication.

For social artwork, the left panel can switch between assets and the layer order. The inspector follows the active object. A text selection stays available when a user presses a formatting button. The renderer reads the in-memory project for the canvas and exports. Text, media and brand elements are addressable without rebuilding the entire application. A completed render does not authorise posting.

Test this by placing an image behind a headline, selecting a word, applying a second colour and waiting for autosave. The text selection should still refer to the same word. Select the covered image in Layers, move it 12 px and undo. Verify the previous layout, including the text styling, after reloading. This adapts interaction patterns only. No Studiora application code is required.
