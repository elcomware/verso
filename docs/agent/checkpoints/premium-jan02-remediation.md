# Premium remediation: 2 January 2027

The immutable 228-pair baseline remains recorded in `premium-exact-jan02-pairs.tsv`. The exact 106-suite browser replay finished with 102 initial passes and four initial reds (see replay TSV). Each red was investigated and independently rerun on the unchanged application: graphics-reference, drive-complete and text-gallery passed after explicitly choosing the correct fixture in My projects; voice-production-offline passed on its required isolated host with installed Cori and Siwis, mandatory opt-in flag, no provider traffic, and exact 2960×1920 setup captures. Initial red records remain intact.

The remediation register retains 228 distinct reference IDs. Of the 59 initial findings, nine are reconciled within scope by additional real, previously available populated or selected-state companion screenshots and browser assertions, and one is fixed and retested on a new build. 35 visual and 14 capability findings remain open. Native/provider/policy requirements are not silently discarded; comparable within scope is not complete premium sign-off.

## 06.12: Voice library navigation

Before: with the previously collapsed online provider panel the actual title bounding box lay above the visible dialog, and Back was inaccessible without scrolling. The new browser assertion failed on the prior exact runtime.

After: sticky theme-surface heading and footer keep Back and Done visible and leave scroll padding for focused search. The real voice-review browser suite passed in both themes with all three online alternatives expanded, viewport 1480×960 and 390×844, and the offline French filter/search. Native consent, licences, download review, microphone check and distinct recorded takes still work in the isolated browser fixture. Both final screenshots were inspected. Frontend build, exact embedded host inventory, and 904/904 frontend tests passed.

New server SHA-256: `b1d3ce2bc620a216ae226b0b257a3280803351b19e48241320750c04fa7545e7`.
Frontend index SHA-256: `7882fd481b83054cc7cfe1d8532a87de8e59dda36f6de9c00a680ec77e057bab`.

This is a limited correction, not a claim of provider availability, physical microphone fidelity or subjective voice naturalness.

Full tagged Go tests and Go vet also completed with exit status zero.

## 15:03 UTC: Favourite previews, mobile navigation and fitted text

A second source correction replaces generic favourite shortcut bookmarks with actual authorised rendered poster or book artwork when available, shared through RecentCover. The fallback is intentionally retained when artwork is not available; the app does not read private manuscripts solely to decorate a shortcut. Favourite names remain accessible, and folded navigation retains the thumbnails. A dedicated regression test failed against the old generic bookmark and then passed with the actual two saved examples in both themes. The mobile test exposed the shared compact drawer's 39px touch target; its canonical specificity was corrected to preserve 44px targets. Both-theme actual mobile and Home drawer captures inspected, including scrollable Help & support. Favourite grid artwork gutters remain open; the sidebar fix is not a closure of the entire card presentation requirement.

The actual production-style frontend/server build and embedded inventory passed. Full favourite-cover, home-routes, project-library and member-directory-review browser checks passed, including four accepted isolated role-bearing accounts and one pending recipient. The full frontend suite passed 904/904 after registering both new E2E tests. The text-fit-surface-proof uses a disposable official starter copy, switches Fit text through the real UI, then verifies no changes to font size or other authored layers in Effects, loaded Elements, View/grid, layer menu and laptop. Both themes' screenshots were inspected. Independent workspace-media-restore, current-workspace-copy, backup-calendar and book-spread-fit companion checks passed; native, closed-app scheduler and broader physical/provider capabilities remain separate.

Current remediation: 169 baseline comparable, 19 additional scoped companion reconciliations, 2 source corrections verified; 26 visual and 12 capability findings remain. These are reference-row statuses, not independent defect counts or release approval.

Current server SHA-256: `71b7ad1908b11876749240bd1c3ac33f8ce8b11b7eb8da09ad6894d759de826c`.
Current frontend index SHA-256: `402f9a61c324b66e3eb863f474406565797aa2271e73c77290edd51dd2229ba8`.

## 15:20 UTC: Author-preserving browse artwork

The previous app failed the focused full-bleed browse thumbnail check. Home and My projects now draw actual higher-resolution source previews in a full-width frame without distortion, using authored headline coordinates to keep titles visible. Books use their genuine stored cover when present; the title/excerpt remains an honest fallback for documents without a cover. Full project preview and export still preserve the original art and aspect; the focused test compares the unchanged source project JSON. The final collection jacket correction removed an obsolete inset and drop-shadow; complete preview remains separate.

Actual 15 newly corrected screen rows were inspected in both themes, with source and screenshot hashes in the register. Home, guest menu, folded rail, project menu, mobile, laptop, French, calendar and empty schedule use the first source build (`cbe46a80bd094a01fe2836da2419663d92280b285dc9af20ac2299a0ea2f9602`, index `6e89314b7e39bd387e1e5d757607c95f9f06007b8c6f7bd363d4c317f783ce57`). My projects, list, Campaigns, mobile and Favourites use the final source build below. The Home empty starter and official/page templates remain open: static proof images and some writing samples still need focal treatment to prevent cropped headlines or interior matting. Search text-row preview and signed-in greeting also remain open; no fabricated source or identity.

First build: focused browse test passed, 906/906 frontend tests passed, home-routes, home-projects, agenda-review and account-menu passed. Project-library exposed an obsolete wait predicate missing real book-cover images; starter-shelf exposed an actual inset on book art. On second build, focused browse and starter-shelf passed. Project-library then exposed a reload timing race in the Starred test; its wait now observes the exact saved book before the existing identity assertion. Full second-build project-library replay passed both themes. Exact outputs remain retained privately. The newer build passed embedded linked-notice inventory; no Go source was changed.

Final server SHA-256: `80e0eb2f36b246b49085e4d5dad3d0f3c5f607daa1ff84461e8fa9c456f86092`; frontend index `4c56c631e09f6db66eff1fb00d90b5bdff62e89765490eaeec47d6a1867c8c3c`.

Current register: 169 initial scoped comparisons, 19 reconciled companions, 17 source-fixed scoped rows, 11 visual and 12 capability findings still open. This is not complete premium readiness or J01 closure.

## 15:30 UTC: Static starter focal metadata and compact pack rows

Three new assertions failed on the prior exact executable: starter poster crop cut off the headline, an article sample retained interior matting, and compact pack title rows had wide coloured backing. Each failed test now passes after source correction. A deterministic generator derives all 66 static proof crop metadata values from the real authored preview layers, without loading the editable masters for every unselected gallery tile. A test checks every packaged static proof against its original source. Browsing artwork is corrected while the independent full preview remains intact. Actual Home empty, New content poster gallery, and phone pack rows inspected in both themes. Desktop category accents remain; the phone titles use a plain panel background. Starter collection article sample and poster artwork are improved, but 03.15 remains open until the landscape film crop preserves the leftmost headline.

A separate actual Poster catalogue test now provides the correct selected Page templates state for 04.33 instead of the duplicate Official projects screenshot. Two genuine reusable page recipes, explicit selected full preview and separate editable-copy action are verified in both themes, with Official projects and Design ideas distinct. This is scoped evidence, not a claim that the two page recipes equal the nine complete official projects pictured in the earlier mock. Catalogue breadth remains a product improvement.

Actual full server build and linked notice inventory passed. Home-routes, starter-shelf, file-intake and poster-catalog-reference browser suites all passed; 907/907 frontend tests passed. Server SHA-256: `7d62311678cb9e835e5d88abe73bd03927db7b3ef5e1bc483286fa3525af38b6`. Frontend index SHA-256: `fec797f4b10031fb8c350518f364971fa76e3a23246b767f08ac4049759cefbd`. No Go source changed. Current register: 169 initial scoped comparisons, 20 reconciled companions, 20 source-fixed scoped rows, 7 visual and 12 capability findings still open.
