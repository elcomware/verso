# Browser comparison for EW-049

27 December 2026 · Private Linux x64 rehearsal, Debian 13, Node 24.24.0 and Playwright 1.66.1.

The English and French portrait test opened the full editor at 1400 × 900, edited a title in each language, checked the preview language and downloaded four PNG files. Chromium ran with GPU and accelerated canvas disabled. Firefox requested software WebRender with accelerated layers disabled. Both engines refused WebGL and WebGL 2 contexts. Neither browser needed an account. All editor traffic stayed on the loopback host.

## Reproduce

Run from a fresh source checkout with Node, Go and Playwright's Linux system libraries. The browser downloads are a setup step. The test runs locally.

```sh
npm --prefix frontend ci
export PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/social-studio-browsers"
(cd frontend && ./node_modules/.bin/playwright install chromium firefox)
npm --prefix frontend run build
bash packaging/build-server.sh
STUDIO_RESULTS="$(mktemp -d)"
export STUDIO_RESULTS
bash packaging/acceptance.sh engine-rehearsal
printf '%s\n' "$STUDIO_RESULTS/engine-rehearsal"
```

To use a separately installed Chromium executable, set `STUDIO_BROWSER` to its absolute path. Firefox always uses the Playwright build. Both launches are mandatory. Each run saves editor screenshots, PNG downloads and `comparison.json` outside the source checkout.

## Findings

| Engine | Design title | Bright pixels in title area, x and y inclusive | PNG bytes |
| --- | --- | --- | ---: |
| Firefox 162.0.1 | Created in Lomé | 5–774, 3–79 | 1,130,887 |
| Chromium 158.0.8127.0 | Created in Lomé | 5–774, 3–78 | 2,161,969 |
| Firefox 162.0.1 | Été à Lomé | 7–515, 3–79 | 1,131,233 |
| Chromium 158.0.8127.0 | Été à Lomé | 7–514, 3–78 | 2,166,478 |

All four downloads decoded at 1080 × 1350. Both editors reported the same title rectangle, starting at (86.4, 472.56) and measuring 929.6 × 106.82 pixels. The table uses the rounded rectangle origin and a red channel threshold of 190 for the light lettering on this dark starter. The bright edges varied by at most one pixel. Inter Regular, Montserrat Bold and Liberation Serif Regular loaded in each engine. No horizontal page overflow or uncaught browser errors appeared.

Mean absolute RGBA channel differences across each pair of downsampled 108 × 135 images were 2.99 for English and 2.72 for French on a 0–255 scale. These measurements help spot changes between runs. They are specific to this starter and browser combination. PNG file sizes differ despite matching geometry.

## Still open

The rehearsal covers bilingual content in the desktop portrait editor. Some surrounding controls still display English when the design is in French. The checks leave missing-font behaviour, other layouts and physical-device rendering unverified. EW-049 remains open until the same actions and exported results have been checked in actual Safari. Record the operating system, Safari version, layout differences and any export or font problems.
