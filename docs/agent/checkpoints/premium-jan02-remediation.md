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
