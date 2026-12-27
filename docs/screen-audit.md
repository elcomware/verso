# Social Studio screen review

## Linux owner build · 27 December 2026

The [verification record](alpha12-linux-verification.md) covers the integrated sweep and targeted checks against the application revision used for the ZIP. The 433 workspace cases cover 17 routes and 19 secondary views at representative sizes from 320 to 1920 px. They exercise fit and navigation. Native hardware, assistive technology and human visual acceptance are separate checks.

| Screen | Change or verification |
| --- | --- |
| Landing and Home | Checked the entry path and project grid. Reopen a full four-page 4096 px project from a bounded thumbnail. |
| New design and Quick create | Templates, Carousel, Infographic, Diagrams, Video, Articles and Books in order with the full feature set. Narrow layouts keep the active choice accessible. |
| Infographic and Diagrams | Check starter grids, toolbar actions and element editing. Visual editor properties remain on the left and the structure stays on the right. |
| Video | Show a single accent on the selected scene. Fit the index, contained thumbnail, title and time in 44 px. Desktop uses 172–194 px of timeline space. Keep save messages off the tracks. Restore Clips at tablet sizes. |
| Articles and Books | Check writing language, templates, writing controls, responsive outline, print preview and wraparound cover panels. Numbering includes articles, laws, points and sections. |
| Projects and Trash | Check filters, saved designs, move to Trash, empty state, restoration and client isolation. The list contains only hidden saved projects in the local workspace. |
| Media and Brand | Check uploads, saved items, collections, backgrounds, voice, permissions and usage rules. The Samples picker supports local MP4 files in video projects. |
| Packs and Planner | Check storage, purchases, media packs and the calendar using local data. Real transactions remain off. |
| Settings and Help | Check account, preferences, publishing settings and help navigation without a live provider. |

Editor fit ran at 22 sizes each for Canvas, Video, Articles and Books. Additional book checks covered 33 manuscript layouts and 76 cover panel configurations. The native School code journey included 1380 × 900 and 820 × 530 windows. Neither the two school references nor owner-only assets are part of the samples.

## SS4 editing and recovery · 27 December 2026

The [current verification record](alpha12-verification.md) supersedes the editor positions in older comparisons. The owner put the inspector on the left, the pages or scenes and structure on the right, and the most common actions above the desktop canvas. Video keeps its timeline. A phone uses a compact tool rail. The writing view uses the same panel directions with block, chapter and publishing actions appropriate to the document.

| Surface | Checked | Result |
| --- | --- | --- |
| New design | Touch and pointer centres at 320, 360, 768, 1024, 1366 and 1440 px | All seven destinations in order. The reduced build hides Articles and Books, including search and direct navigation. |
| Canvas and Video | 1101, 1280, 1366 and 1440 px, keyboard, search, zoom and grip changes | Properties left and outline right. Fixed clipping at 1101 px by placing selection controls above the artwork. Even with both side panels expanded, the edit and cancel buttons were reachable. |
| Nested layers | Keyboard, mouse drag, touch, lock, reparenting, restart and undo | Parent and single-member operations are distinct. Mouse drops verified at 860 and 620 px heights. |
| Documents | English and French, 1480 px desktop, 360 px phone and 820 × 530 native window | Two-chapter French manuscript printed as two A4 pages. Close and reopen, inspector, chapter jump, focus return, linked HTML and separate import routes passed. |
| Projects and Trash | 1360 px and 320 px, persistence after a full browser restart, same ID in another client, storage failure | Only saved designs deliberately moved to Trash appear. Moving hides the design locally. Restore retains the revision. Scheduled items stay unchanged. |

The private review PDF uses synthetic examples. No owner kit is present in those screens. No participant or physical-device observation was inferred from the automated checks.

## All-feature private check · 27 December 2026

UX-11 compared the seven 3200 × 2000 references against the working editor at 1600 × 1000 and reviewed the corresponding 390 × 844 layouts. The Chromium public walkthrough also checked the other five navigation views on a narrow viewport. No document overflow or script errors were reported. These are engineering observations. Owner review, physical hardware and the full release checklist are separate.

| View | Desktop comparison | Narrow layout |
| --- | --- | --- |
| Landing | Retains the hero, navigation and illustrated workspace. Company links have changed. | Content stacks and the main action remains available. |
| Home | A guest greeting replaces the named sample user. New shortcuts include carousels, infographics, diagrams and media search. | Shortcuts wrap before recent work. |
| Templates | New design combines the original gallery with creation tabs and photo search. | The smaller gallery uses the same workflow. |
| Canvas | Layers and properties flank the artwork. Inline text tools and mode switching add controls to the reference. | Controls reflow around the working area. |
| Motion | The editor follows System, Light and Dark. The original reference is dark. The timeline has straight ends and does not invent an audio waveform. | The timeline and controls fit beneath the preview. |
| Brand kit | Editable examples are marked as examples. | Cards stack. |
| Planner | The selected date, example labels and Articles action differ from the reference. Example posts do not confer permission to publish. | The narrower planner keeps manual handoff available. |

The walkthrough exported a PNG, five-page ZIP and nine diagram examples. The appearance regression test now types into the current rich paragraph field at 360 px and checks dark contrast. System changes and manual overrides followed the selected preference without changing canvas pixels. English keyboard and French touch checks covered inline editing, preview, focus return and export.

A private x64 ZIP passed its integrity check. Both extracted executables matched the full local binaries byte for byte. The Wails application ran under Xvfb with a disposable session bus and a WebKit sandbox exception limited to the test environment. It reopened the edited campaign and produced independent English and French 1080 × 1350 PNGs. The extracted loopback server passed the [SQLite recovery rehearsal](restore-rehearsal.md). See [Linux packaging](linux-upgrade.md) for the additional three-campaign upgrade and rollback trial. No new archive was distributed.

## Previous checks · 26 December 2026

This is an engineering record. Hold new Android, desktop and web test distributions until the full Scrum plan is complete. Keep accounts, purchases and publishing private. The alpha.10 release record remains separate.

## Phone templates and photos

The 360 × 806 touch simulation opened a two-page personal template at Story size, edited the headline, applied the kit paper colour and changed kits on the unlocked page. A locked logo or linked text layer preserves the page's theme during bulk kit application. A creator can still unlock a personal copy intentionally. This flow uses the existing New design gallery. Approval by a team brand manager remains separate.

The Media library offers camera capture on supported small screens and file selection. The system picker controls the available sources. Eight synthetic JPEG orientations, denied permission, a cancelled selection and a quota failure were checked in local Chromium. The project uses a reduced working copy without GPS metadata or the source filename. The original remains in the selected local profile. Reopening preserved the focal point. Physical Android camera, storage and keyboard behaviour remain open.

## Shared review access

Two local installations at 1366 and 360 px confirmed recipient-only previews, per-page full-size downloads, revocation, expiry in the client and account isolation. Caching is optional and cleared on loss of access or sign-out. With the option enabled, a second view checked the grant again without downloading the preview. Temporary refusal hid it and a refresh restored it. Native lifecycle testing remains open.

## Planner review inbox

Pending named reviews appear in deadline order. The preview resolves the exact saved project ID, page and revision. A later edit holds the request and removes the outdated preview. The language buttons change only the review copy, including the captions. Horizontal swipes, arrow keys and page controls preserve page order. Video uses muted local playback. On a short landscape screen the controls sit beside the video.

Local Chromium opened an immediately due request, played a generated MP4 and checked both caption tracks. The stored project remained byte-equivalent after review. Tested 320 × 640, 390 × 844, 800 × 380, 768 × 1024 and 1440 × 900. The landscape test checks that the controls remain visible. This is a private local review queue, without external invitations or physical phone sign-off.

## Voice and soundtrack

Video → Audio keeps voice and soundtrack separate. Each recording has a permission check, volume, mute, placement, source trims and fades. A local recording without permission cannot enter an audible mix. Portable backups preserve both tracks and their settings. Local tests used generated noise, including at 360 px. This Chromium build handled Opus. AAC decoding passed with a test-only FFmpeg encoder. Native AAC remains unverified.

## Browser drafts

On localhost or HTTPS in an unconfigured guest web workspace, Project options offers an independent offline copy. The separate editor page at `/offline/studio.html#canvas` can be bookmarked. A service worker restricted to that directory caches only the built editor, local fonts and static artwork. Photos in the project and transferable video and audio use the existing portable copy path. The editable document and its summary commit together in IndexedDB. The browser may remove data when storage is temporary. The dialog offers a persistence request and a portable backup. Shared browser profiles share these drafts.

Local Chromium opened a fresh tab offline, changed the headline and simulated a quota error on the second write. Both existing records stayed intact. The downloaded backup contained the unsaved headline, retry succeeded and a reload showed the correct text. After reconnection the local editor issued no project API requests. Importing the backup into Projects created a separate design. The original on the host remained unchanged. An account fixture did not expose guest copying.

A second tab saved a newer revision. The older tab showed both first-page previews at 320 × 640 and the stored time. With connectivity disabled, Keep both drafts restored the older tab’s edits into their own project. A subsequent edit changed only that new project. This guest comparison omits author history and server replacement. Account conflict resolution remains open under EW-054. Physical storage exhaustion, WebKit and Firefox offline behaviour remain unverified.

## Editorial gallery

New design and the Canvas template picker share a category selector, English and French copy, light and dark artwork and searchable descriptions. Case studies, data stories, checklists, events, recruitment, product demos, carousels and vertical covers each add two structures. The portrait check disregards colours, typefaces, words and photograph identity when comparing layer geometry. All 24 had unique arrangements. The first render pass exposed collisions between type and ink circles in two wide formats and the portrait rings on a square. The corrected set passed. A single diagram can have many editable shapes. Changing a text value does not recalculate a bar or a dot count.

The touch simulation covered 320, 360, 768, 1280 and 1920 pixel widths. A French dark design retained its Pinterest format after saving. Starting the illustrated walking route together at 320 pixels saved two distinct pages in the expected order. Canvas kept single-page replacement. Data and vacancy cards carry pre-publication notices. All reused photographs remain provisional.

## Desktop window and close protection

The shared title bar uses the account language. The close warning puts keyboard focus on keeping the window open. Enter and Escape kept the editor open with a pending delivery. A failed queue read after saving produced a separate warning. Repeating the operating system close request did not trigger a second confirmation or mutate the queue. The French prompt fit an 820 × 530 window. These checks used the Chromium mock window adapter. The phone and browser continue to use their system controls.

On Linux x64 a private Wails 3.2.0 build with CGO disabled opened the actual editor under Xvfb. The window started at 1380 × 900 and resized to 820 × 530. A read-only check found revision 1 with a non-empty page list in the temporary SQLite database. Clicking Close in the compact title bar exited normally. The separate Wails smoke test also observed the first autosave through the bridge.

A second run used the pencil control for direct text editing. Keyboard input replaced the headline with “Meet the team”. Ctrl+Enter committed it and Ctrl+S saved it. The single SQLite document advanced to revision 2. After a normal close and a new Wails process, the canvas and database both retained the edited headline. The first compact run required scrolling to reach Save. The revised export dialog kept Save visible, opened the GTK file picker and wrote a 695,966-byte 1080 × 1350 PNG. Visual inspection confirmed the edited text. A separate picker cancellation returned to Studio without ending the process.

Chromium measured Save and Close bounds at 320 × 640, 806 × 360, 820 × 530 and 1280 × 800 with the format list scrolled to its end. The active choice received keyboard focus, Escape restored focus to the launcher and cancelling the nested size queue preserved the parent dialog. Separate checks opened and decoded the browser outputs. These checks do not measure physical touch latency or establish cross-platform pixel parity.

The isolated test host could not initialise the nested WebKit sandbox. The test process used an exception confined to that process with a disposable profile and local content. No application or packaging setting changed. No system or session bus was available. Normal sandbox startup on the laptop, window-manager drag, minimise and restore, sleep, theme changes, Windows and macOS are still pending.

## Annual purchase and restoration follow-up

The private fixture opens all three paid plan reviews and an individual pack. It inspects the requested destinations locally without leaving Studio. The six keyboard profiles are 320 × 640, 390 × 844, 806 × 360, 768 × 1024, 1280 × 720 and 1920 × 1080. English and French review copy now includes operator-supplied usage, inventory and refund terms. Those fields are mandatory in both languages.

Escape previously dismissed both the terms and the underlying account. The terms dialog now handles its own dismissal and returns focus to the plan. A separate scroll area keeps the total and checkout action visible when landscape height is limited. Pack and plan terms share the same layout. The fixture covers masked key submission, clearing the key, restoration of an individual pack on Free and timed withdrawal. It also rejects an altered destination and checks that mobile hides the action. Physical touch, assistive technology, real checkout and a complete translation review are pending.

### Account language and private access

The account selector follows the current design by default. Choosing English or French saves a device preference for the account, plan comparison and purchase terms. It leaves the creation language and project content alone. A 320 × 640 Chromium touch fixture switched with a partially completed email form, reloaded the preference and exercised a simulated fourth-device refusal in French. It checked the rejected code was cleared, the email form reopened and the stale error disappeared. The comparison omits synced project limits when transfer is disabled. Other workspace screens and the owner administration still need language review.

The guest Pack store previously requested an unavailable private catalogue. The guest store test now fails if that request occurs. The account service continues to enforce access for signed-in profiles. The private archive test exercised denial, grant, installation, offline reopening and connected revocation. The client bundle scan used synthetic marks for the legacy project checks.

## Interaction decisions

One workspace owns the current design. Start a project in **New design**, choose a destination independently, then use Canvas for composition or Video for timing. Both editors share project history and file actions. A label needs a separate affordance when touching it could change modes or open a file.

| Screen | Finding and change | Local evidence | Open check |
| --- | --- | --- | --- |
| Landing | Keep public discovery on the web. Native startup goes directly to Home. | public, android, unified | Review a signed launch on each native platform. |
| Workspace shell | The large title bar and repeated phone heading used space needed for tools. Compact commands remain beside a draggable desktop area. Narrow screens show the Studio mark above one page title. | window, responsive, desk | Verify real title bar drag and system shortcuts across desktops. |
| Home | A person needs one place to resume a design, use a quick tool or find an image. Personal settings stay separate from workspace actions. | desk, unified, access | Check first-use comprehension with new users. |
| Projects | Opening a video in Canvas forced another mode switch. Projects created in Video now preserve that preference. Keep the legacy film detection for older projects. | film-starters, accounts, studio | Project data travels through a configured account host. Local clip and audio files may need relinking. |
| New design | Two starting menus separated similar choices. Old template links now open the same gallery. The five choices are Templates, Carousel, Infographic, Diagrams and Video. | creation, collection, guided | Native keyboard and screen reader review. |
| Template gallery | A design can use the same collection from New design or replace just one page through Canvas. A page replacement keeps the project size, page ID, duration, timing and neighbours. Editors can undo it. | page-layouts, editorial, collection | Check the original and resized variants on physical screens. |
| Carousel | A compact content form, line editing, preview and draft recovery precede the full editor. A pinned pack is local to the current profile. | carousel, guided, creation | Verify actual phone keyboard and long pasted lists. |
| Infographic and diagrams | Steps, workflows, data and comparisons belong to Infographic. Nine diagram starters are grouped separately. An existing post can also accept eight individual editable graphics. | guided, precision, visualObjects.test.mjs | Check very long labels in real layouts. |
| Campaign series | Technology offers an editable device chart, Education a timed programme and Nonprofit a stepped field procedure. Open the whole series in Canvas or Video, or take a single cover. The language switch affects the design. | campaigns, pack-store, film-starters. Chromium at 320, 390, 768 and 1366 px. 144 decoded PNGs in portrait, square, story and landscape. | Physical screens, video export per design and final commercial rights remain open. |
| Pack store | Search by industry including Technology and Nonprofit / NGO. Preview a pack, install a permitted style, save it or open its items. A plan downgrade preserves existing work. Individual offers have separate terms and gates. | pack-store, pack-offers, kits, pack-acceptance | No approved paid sales channel, receipt validation, paid restoration or refund processing. |
| Portable backup | Export the editable design and permitted video and audio originals. Import the .ewstudio file as a new copy. | portable, portable-offline | Maximum 256 MiB including metadata. Only built-in font names are recorded. Private campaigns stay in the authorised workspace. Cross-OS tests remain open. |
| Platform and size | Select a preset or enter dimensions in Canvas or Video. Swap width and height, inspect safe margins, then apply or cancel. The offline guide records a monthly check date and warns on expiry. | custom-size, destinations, carousel | Whole pixels from 128 through 4096 per side, up to 4 to 1. Studio editing guides require separate native preview checks. |
| Campaign copy | Use Edit only this size on a selected text field, caption or alternative text. Restore shared text to rejoin the master independently for each language. | copy-variants | Existing exceptions remain readable after a plan change. |
| Channel captions | Choose a destination in Edit caption. Approve and insert reusable terms manually. Read the selected language and character count before opening Planner. | post-copy, planner | Writing targets are editorial suggestions. No live delivery was attempted. |
| Personal templates | My templates keeps locked elements by default. Choose the format and explicitly unlock a separate personal copy when needed. | personal-template, pack-acceptance | The 320 px check used a browser viewport. |
| Multiple sizes | Select a still output and queue one page at several sizes. Cancel and retry individually, then save finished files. | export-queue | Saving as a ZIP requires archive access. A browser download does not verify native sharing. |
| Media | Import PNG, JPEG, WebP or simple static SVG. Edit tags, source and rights, search metadata, and relink missing originals. Search remains available from Home and both editors. | media-library, sources, unified | Originals stay local. Project copies flatten transparency onto white and use JPEG up to 1920 px. Quotas, network errors and individual licences need checks for real use. |
| Brand kits | Start neutral, preview an example explicitly and apply the chosen identity deliberately. Personalise the workspace independently of exported artwork. | brand-selection, kits, pack-acceptance | Redistribution approval is outstanding for sample photography. |
| Canvas | Selection exposes commands and a single inspector. Phone controls use a bottom tray. Tablet controls can sit beside the artboard. The filmstrip keeps page actions visible. | canvas, geometry, folders, phone-paint, precision | Continue checking all commands with keyboard, assistive tools and touch. |
| Photo and backgrounds | Drag one crop edge or drag a feather from the transparent side to the solid side. Adjust strength, reverse direction, change focal point or reset. Six quieter backgrounds have their own seed and optional size overrides. | photo, artwork, phone-paint | Layer photo controls apply to selectable images. Page backgrounds have their own crop, mask and overlay tools. |
| Typography | Direct editing, alignment and numeric steps share the inspector. Overflow and missing-character warnings lead to the affected layer in both languages. | glyphs, precision, editor-acceptance | Fonts outside the bundled set depend on device fallback. |
| Video | The same file header surrounds a dark monitor and timeline. Tapping a scene selects it. The Text command edits it. Selecting a title never opens another project. Preview, clip controls, trim, sound and transitions stay in Video. | video-editor, clip-edit, timing, motion-audio, film-starters | Check hardware codecs and sustained playback on the target Android device. |
| Video motion | Choose Still, Fade, Line reveal, Slide or Focus shift for a headline. Saved whole-frame effects remain available for older designs. | brand-motion, scene-clock, film-starters | Body and logo bounds checked on 120 synthetic frames. Hardware decoding remains pending. |
| Captions | In Video → Text, pick English or French. Open Timed captions to enter or import a track, check the two-line area and overlaps, adjust times in seconds and export SRT or VTT. Enable burn-in to include the track in a movie. | captions, captions.test.mjs | Tracks use absolute film time. Recheck timing after changing scene lengths or order. Input styling and rich subtitle markup are reduced to plain text. |
| Planner | Show the original account, approved media and delivery outcome. A rate limit starts a stored cooldown. A timeout requires a matching receipt before any duplicate handoff. Inconclusive results stay on hold. | planner, internal/publishing/reliability_test.go | Test accounts, permissions, real transport and pilot approval remain outstanding. |
| Settings and plans | Keep profile, workspace appearance, publishing and plan access separate. Free, Mini, Max and Ultimate preview states never establish ownership of purchases. | accounts, access, desk | One live cross-device subscription still requires a service and approved billing setup. |

The names in the evidence column refer to the browser suites in `frontend/tests` unless a file is named. The local acceptance runner starts each suite in an isolated profile.

## Coverage and limits

The workspace and editor pass captured **102 views** across 320 × 640, 360 × 806, 806 × 360, 768 × 1024, 1280 × 720, 1440 × 900 and 1920 × 1080 CSS pixels. The desktop inspector shares the canvas view. The smaller layouts also have a separate open-inspector capture. The shell, editor and content suites include additional 1024 and 2560 widths. Horizontal scrolling is intentional for recent work and long timelines. The test matrix checks reachable controls, and separate content proofs check artwork at export dimensions.

- Eight graphic components were checked in 672 combinations of destination size, placement, theme and language. The result is a group of ordinary editable layers. Updating a label after insertion does not recalculate a chart.
- The 24 editorial layouts produced 672 bilingual light and dark proofs across seven sizes. Checks cover text and image bounds, both copies, blank fields, saving and resizing. Content is illustrative. Check sample dates, commercial terms, names and image rights before publishing.
- Twenty-four background choices produced 192 proofs across four sizes and two languages. No sampled contrast or overflow checks failed. These samples provide no guarantee for other fonts, colours or images.
- Two caption exports were decoded and checked across 120 frames. The film starter check also covered 42 scene and language combinations, closing actions, cover export and reopening a saved film.
- All payment and delivery tests used controlled fixtures. No account activation, messages, live charges or social posts were requested from external providers.

Chromium viewport checks cannot establish physical Android behaviour, native window behaviour, Safari parity or complete visual approval. The remaining review is tracked in [the board](backlog.json). See also [publisher readiness](publishing-readiness.md) and [the Freemius adapter](freemius-adapter.md).


## Verification record

[Source checkpoint 4e62d09](https://github.com/elcomware/social-studio/tree/4e62d09445b848e73ae498b92dadac3da5b6ab75) includes the following local checks.

| Check | Outcome |
| --- | --- |
| TypeScript and Vite production compilation | Passed. The main bundle still exceeds the Vite chunk-size warning threshold. |
| Node tests | 34 passed. |
| Browser acceptance | 40 suite names passed across the private builds. The initial combined run caught a 320 px overflow after adding time steppers. After the CSS correction the caption suite passed twice on a rebuilt host. |
| Go | Module verification, vet, race-enabled server tests, commercial server tests and the pure Go suite passed. |
| Scrum evidence | The JSON board, generated Markdown report and zipped workbook XML passed validation. |

The tests used a disposable data directory on the loopback host. No desktop or phone package was built for distribution. The native window bridge, mobile routes and hosted account network were exercised with local test doubles or an isolated service. Private results do not establish paid access, platform approval or real-world publishing.

## Scheduling and role changes

The private pilot checked local delivery times, rescheduling and cancellation against returned server receipts. The reviewer view renders a saved proof and comments without opening the editable project. Removing membership leaves the account controls available. Chromium tested layouts from 320 to 1600 px, including phone landscape. The role test changed the existing account's permissions on the local service. A shared team workspace and real phone validation remain separate.

### Offline editor restart

In a 360 px Chromium touch profile, the editor lost contact with the private account service. Saving kept the new background and held the previously approved job. Project options showed **Saved locally · Sync pending** before and after restarting the installation with the account service still stopped. Upload, sync and scheduling controls remained hidden. The other installation then changed the same project. Keep both preserved the separate local copy, the edited JPEG matched after reopening, and only a fresh approval could release the new proof. This runs in `offline-review` with local services.
