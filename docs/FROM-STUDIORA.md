# Studiora references for the Verso editor

On 27 December 2026 the owner directed Verso to reuse the applicable editor patterns in [elcomware/studiora at b0650e102f93d5d57bd185b622ac35b523e1530f](https://github.com/elcomware/studiora/tree/b0650e102f93d5d57bd185b622ac35b523e1530f). The pinned files were reviewed in a separate read-only source snapshot. This is the implementation record for that revision. The website builder, its document model, package tree and example material stay outside Verso.

Each row below records the reference and the locally written adaptation. Source paths are relative to Studiora’s `frontend/src/studio/`. Destination paths are relative to Verso’s `frontend/src/`.

| Source files | Destination | Changes for Verso |
| --- | --- | --- |
| `NodeOutline.tsx`, `structureDescription.ts`, `dragMove.ts`, `outline.css` | `features/editor/LayerOutline.tsx`, `features/layers/LayerPanel.tsx`, `features/layers/layerPanel.css`, `features/layers/GroupControls.tsx`, `features/layers/folderTree.ts` | Nested disclosure, naming, keyboard selection and permitted drop targets operate on layer IDs and folder paths. A dropdown offers the same move by keyboard. Paint order and visibility remain in the project. |
| `Outline.tsx`, `outlineItems.ts`, `OutlineSplitter.tsx`, `InspectorResizer.tsx` | `features/editor/SidePanels.tsx`, `features/editor/sidePanels.css`, `features/articles/Articles.tsx` | Search page or scene names and translated text, filter content, preserve the active page through reordering and resize panels. The owner’s later layout puts properties on the left and structure on the right. Grip directions follow those edges. Only widths and heights persist as device preferences. |
| `Inspector.tsx`, `InspectorFind.tsx`, `SettingsTabs.tsx`, `PropertySection.tsx` | `features/editor/InspectorTools.tsx`, `features/canvas/CanvasView.tsx`, `features/video/MotionView.tsx` | Filter applicable sections and inspect or reset explicit local values. Identity is scoped to the current workspace, project and page. Active groups, layer controls, scene timing and playhead retain their existing owners. |
| `Ribbon.tsx`, `RibbonTips.tsx`, `Studio.tsx` | `features/canvas/CanvasView.tsx`, `features/editor/commandBar.css`, `features/video/MotionView.tsx` | Share command lists across the top bar, keyboard lookup and narrow touch navigation. Show relevant actions for the selected object. Keep the platform, size and zoom controls tied to the real document. |
| `TextWriting.tsx`, `richtext.tsx`, `wordStyle.ts`, `WordStyleForm.tsx` | `features/canvas/rangeKeys.ts`, `features/canvas/CanvasView.tsx`, `features/video/MotionText.tsx`, `features/articles/ArticleBody.tsx`, `features/articles/RichField.tsx` | Match shortcuts and selection scope. Convert initial grapheme selections to UTF-16 offsets. Preserve the existing bilingual model, local history, text ranges and validated article blocks. |
| `PrecisionColour.tsx`, `MeasurementInput.tsx`, `SpacingBox.tsx`, `GradientField.tsx` | `ui/PaintField.tsx`, `ui/ColourSpectrum.tsx`, `ui/NumberField.tsx`, `features/editor/InsertBlocks.tsx`, `features/layers/GroupControls.tsx` | Control references only. Existing paint and numeric controls remain responsible for saving changes. Group spacing and arrangement use the artwork’s coordinates. No new gradient schema or CSS values enter portable files. |

The review included the donor’s repository instructions, architecture, roadmap, status, contract overview and third-party notices. The frontend still uses one React 19 runtime and the current Wails 3.2.0 bridge. Verso’s scene renderer drives the Canvas and Video output. Articles and Books share the existing Go validator, safe renderer and block editing tools. No website HTML pipeline, direct posting service, template catalogue, paid fonts or donor runtime was imported.

The following Lucide and Feather notices are retained from the pinned `docs/THIRD-PARTY.md`. The paths in the notice refer to Studiora. Verso uses its own existing lucide-react dependency. No Studiora icon data was copied.

## Lucide icons

`internal/domain/design/icons.json` holds drawings from
[Lucide](https://lucide.dev) 1.96.0, except the 22 icons listed as `firstIcons`
in `icons.go`. The line weight is Studiora's own.

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
