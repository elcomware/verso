# Sivora browser rendering checks for EW-049

27 December 2026 · Sivora 1.0.0-alpha.12-R3 · Linux x86-64

**Chromium passed with the bundled fonts. EW-049 remains open.** The local Playwright Firefox 1589 executable was unavailable. The [earlier Firefox and Chromium comparison](engine-rehearsal.md) predates R3. A matched R3 Firefox run and testing on Safari on Apple hardware are still required.

## Tested build

The browser connected to the loopback server extracted from the Linux R3 bundle. Its source revision was `be090106094dc29f9b5b93ef229d9d2586bd9a48`. The server SHA-256 was `a5913b618c45ec79c9798c9bbbf06aa709538a1f5edd06e018d73b0cdb091dc6`.

The run used the Chromium portion of [engine-rehearsal.e2e.mjs](../frontend/tests/engine-rehearsal.e2e.mjs) with the browser list narrowed in memory. The two-browser assertions were omitted. The checked-in test still requires both browsers. Chromium 158.0.8127.0 ran at 1400 × 900 with GPU acceleration, accelerated 2D canvas and WebGL disabled. Neither WebGL nor WebGL 2 returned a context. Requests were confined to the local server. The browser profile and exported images were temporary.

## English and French exports

The test edited the portrait starter in each language, confirmed its rendered preview language, downloaded a PNG and decoded it in Chromium. Both title rectangles started at (86.4, 472.56) and measured 929.6 × 106.82 design pixels.

| Language | Title | PNG dimensions | Bytes | Bright title pixels, x | Bright title pixels, y |
| --- | --- | --- | ---: | --- | --- |
| English | Created in Lomé | 1080 × 1350 | 2,163,962 | 5–774 | 3–78 |
| French | Été à Lomé | 1080 × 1350 | 2,168,564 | 7–514 | 3–78 |

Coordinates are inclusive and relative to the rounded title rectangle. The red-channel threshold was 190. Both titles matched the earlier Chromium bounds. Inter Regular, Montserrat Bold and Liberation Serif Regular loaded. Each 108 × 135 decoded sample was opaque and the two languages produced distinct pixels. There were no uncaught page errors, external requests or horizontal page overflow in the normal run.

## Missing-font recovery

A separate fault-injection run deliberately aborted the local request for `/fonts/Montserrat_700Bold.ttf` before opening the starter. The editor showed “Could not render this page.” Selecting **Save PNG** displayed “A network error occurred.” No download started. The app provided no usable fallback in this condition.

After allowing the original font request and reloading the same page, both language checks passed again with the dimensions, byte counts and title bounds above. This failure required an intentionally blocked font. The R3 bundle served that font successfully in the normal run.
