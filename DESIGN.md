---
version: alpha
name: Verso
description: Quiet, precise creative atelier for coordinated work across Write, Design, Video and Publish.
colors:
  visual-light-panel: "#ffffff"
  visual-light-workbench: "#e8ebe7"
  visual-light-ink: "#212a28"
  visual-light-accent: "#105e4a"
  visual-light-line: "#dce1dc"
  visual-dark-panel: "#232727"
  visual-dark-workbench: "#141717"
  visual-dark-ink: "#e4e7e4"
  visual-dark-accent: "#92dfbd"
  visual-dark-line: "#393e3d"
  workspace-light-background: "#fafaf7"
  workspace-light-panel: "#ffffff"
  workspace-light-ink: "#212a28"
  workspace-light-accent: "#105e4a"
  workspace-dark-background: "#191d1d"
  workspace-dark-panel: "#232727"
  workspace-dark-ink: "#e4e7e4"
  workspace-dark-accent: "#92dfbd"
typography:
  utility:
    fontFamily: "Inter, system-ui, sans-serif"
  navigation:
    fontFamily: "DM, Inter, sans-serif"
omitted:
  - section: spacing
    reason: "Existing runtime values audited before shared spacing changes; no invented scale."
  - section: rounded
    reason: "Existing control recipes own radius; consolidate by evidence."
components:
  editor-titlebar: {}
  stage-dock: {}
  panel-dock: {}
  inspector: {}
  step-control: {}
  preview-device-control: {}
  dialog: {}
  asset-gallery: {}
---

# Verso design system

## Creative North Star

A well-made working studio: a calm neutral desk, precisely arranged instruments and an expansive, honest view of the authored work. The interface is the frame, not the artwork. Bring the control and legibility of mature professional editors to everyday creators without technical intimidation. The distinctive move is an editable, linked content workbench that follows one idea across formats, not an ornamental dashboard.

Desktop-first but genuinely usable on a laptop, tablet and phone. EN/FR and light/dark/system. Marketing may be expressive; workspaces, account, store, settings and inspectors are product UI. Customer art and Elcomware private assets remain separate; projects own their own typefaces, palettes and rights.

## Token ownership

Existing runtime CSS remains canonical (model B). Values above mirror the single semantic palette in frontend/src/app/verso.css. Do not create another token namespace. The neutral workbench, cream/graphite workspace surface, navigation rail, raised paper and input elevations share ink, accent and state roles. Folio and editor/portal styles alias those roles rather than redefining palette values. The legacy dark palette compiler consumes the same semantic aliases. Audit sibling screens and theme adapters before changing durable global colors. Keep authored paper, colors and imagery independent of chrome. The shared CategoryIcon uses the semantic --sv-category-* roles for content and navigation categories: emerald for posts/home, indigo for carousel/planning, ochre for infographic/projects, mineral teal for diagram/media, rose for video, plum for article/brand, clay for book/packs, slate for support/settings. Dark variants come from the same palette. Category colour never encodes disabled, selected, warning, success, rights or authorship; those retain separate controls and labels. Subtle two-tone SVG fill and optional existing icon badges are restricted to explicit category glyphs, never artwork or every command. Shared ActionIcon resolves approved Lucide tool identities and explicit category-role props through the same palette; cached glyph, ribbons, outlines, inspector disclosures, guide and settings rows use it. Object glyphs have secondary filled planes; geometry and text-control symbols remain precise slate/line glyphs, and unknown or status/permission/close/delete/playback controls retain inherited neutral/intent colour. Selected, disabled and strong-action foregrounds remain authoritative. No ribbon color is assigned by position or ordinal group. frontend/src/style.css and frontend/src/app/shell.css own Inter and DM declarations; authored typefaces remain a separate domain.

| Semantic role | canonical runtime |
| --- | --- |
| Visual surface, text, line, action | app/verso.css semantic roles; editor visualChrome.css and detached overlays alias elevations |
| Workspace surface and action | app/verso.css, folio aliases |
| Numeric control | ui/NumberField.tsx, StepControl.tsx, RepeatStepButton.tsx, numericStep.css/stepControl.css |
| Desktop titlebar | app/WindowControls.tsx, app/titlebar.css |
| Workspace rail and panel adjustment | editor/StageDock.tsx, PanelDock.tsx, persisted workspaceLayout |
| Inspector structure | editor/InspectorFold.tsx, ProjectOutline.tsx, feature panels |
| Preview/export and theme | editor/EditorOutputActions.tsx, workspace/EditorTheme.tsx |
| Preview device | publishing/PostPreviewDevices.tsx; output resolution separate |
| Overlay frame/focus | ui/UI.tsx Dialog, useModalFocus.ts, ExitPrompt.tsx |

Runtime remains authoritative. Change durable values and mapping together. No duplicate raw HEX sets for equivalent portals; migrate the correct mode aliases, never authored content.

## Visual rules

- Compact mature flat navigation and plain names. Underlined selected tabs, appropriate focus/pressed state, no filled pill navigation. Actual segmented edit choices are distinct. Compact icon commands, localized accessible labels and tooltips. Native desktop divider separates real minimize/maximize/restore/close; document exit is different. Web/mobile never fake OS chrome.
- Shared workspace rail with movable documented positions and label preference; thin visible splitter with honest larger hit area and recognizable grip. Independent resizing and fold/search. Artwork Focus option rather than stretching artwork/copy.
- One command owner: ribbon global; context quick; inspector detailed; timeline transport/edit. One common Brand treatment route, no duplicate controls.
- Body utility Inter, DM titles/navigation, project-authored typefaces. Stable control fonts/weights and aligned inputs; vertically stacked up/down step controls, hold repeat/cancel, direct keyboard entry and coherent Undo. No hover-only mutation.
- Restrained neutral surfaces, fine dividers, light elevation only for overlays/paper; dark near charcoal, readable contrast. No over-fat controls, needless empty areas, heavy draggers, repeated cards or decoration.
- Editable physical canvas coordinate space. Tight text by default, genuine Auto/Fixed sizing, side handles reflow and corner handles proportionally scale; preserve frame aspect and data. True guides, zoom, active layers and snapping.
- Four preview devices, desktop/laptop/tablet/mobile, one mobile icon. Viewport does not change authored or output dimensions. Audit 1920/2560 desktop, 1366×768 laptop, 768×1024 and short landscape tablet, 320/360/390 mobile and compact landscape. No hidden controls or page horizontal overflow; keyboard and genuine touch targets.
- Actual playback and compact timeline, not decorative animation. Keep approved 26/37/48px caption/audio lanes and thin grips; 12 actual audio tracks. Respect reduced motion for decorative UI; retain user-controlled animation editing.
- Audio track names and mute controls stay fixed at left; the real source filename occupies the upper band of its actual duration clip, above the waveform. Elide short clip labels, keep the whole source name in the accessible label and tooltip. Semantic category tints are distinct in both themes; empty time remains neutral. The standard Write, Design, Produce and Publish side panes use EditorSidePanel and PanelDock; when a header is available, the outline grip sits at the outer end of that row and the inspector grip at the leading end. The shared InspectorFold is the default for property disclosures, including Fill and Style; workspace-specific controls are passed as content. No duplicate docking strips or duplicated control authority. Preserve floating and touch behavior. Editing headers show the Verso symbol only (Home retains the wordmark); use one compact command rhythm with a visible divider. Peak and RMS wave contours come only from decoded samples on the same relative scale.
- Real loading, empty, denied, offline, conflict, failure, cancellation, completion and focus restoration. No invented artwork, counts, receipts, entitlements or connected states. See UX-CONTRACT.md.

This records accepted owner preferences and canonical implementation, not a claim every screen meets them. The premium-screen register requires individual actual interaction and current light/dark proof. Keep old approved refs versioned. Native, provider, performance and output proofs remain distinct.

### Living studio refinements
Editor-level project navigation uses the same mature folder artwork and a compact icon-only command with its localized accessible name/tooltip; the Home navigation remains labeled. Introduce colour through real content and category roles (native artwork, semantic audio lanes, media kind badges and task-specific destination icons), not arbitrary decoration. Maintain legibility and stable target geometry in both themes.

The contextual text command bar groups compact font, size, emphasis, alignment and paint controls; its vertical stepper retains direct entry and repeat behavior. At constrained widths the redundant quick controls yield to the full Type inspector rather than overflowing the canvas. The layer inspector has purposefully coloured, flat underlined tabs on the shared semantic palette; Arrange alone owns editable dimensions, each property group can fold independently, and the text width choice is named “Fit text” (content-driven) versus “Fixed” (explicit width).

Canvas rulers use real authored dimensions and independently measured displayed board width and height. Origin stays on the document during panning; units, major divisions and physical-unit conversion PPI are workspace display preferences, not project size or export settings. Open the shared ruler settings through the unit corner or View, and change dimensions through the existing canonical size tool. Major ticks use the selected interval while labels skip overlap at low zoom; percentage uses 100% of each axis. Print units use an explicit conversion, never guessed screen DPI. On wide video navigation, an expanded scene/layer heading retains its count and accessible collapse control but does not repeat the active navigation label.

The shared FontPicker is an app-rendered face selector with a quick recent list and searchable full library. The selected label, row names and configurable specimens use the actual installed/bundled typeface, never a system-font imitation. Curated display, lettering and general text groupings improve discovery; the search/import route uses the same library and respects workspace permissions. Native project identifiers, licensing and glyph coverage remain authoritative across save, import and export.

Browse cards in Home, My projects and official starter shelves are full-bleed excerpts of actual source artwork, never fabricated or stretched images. Use adequate thumbnail render resolution and real document artwork when available; a truthful title/excerpt fallback is appropriate without a source image. Opening, read-only viewing, selected starter detail, editor canvases and delivery preview retain every authored edge and actual dimensions.

Static starter proof crop metadata is generated from the editable source layers, so unselected proof images use the same authored focus without fetching all masters. Regenerate with `cd frontend && node tools/starter-proof-focus.mjs` when proof masters change; ordinary unit tests check all proof metadata against the source. Compact mobile pack rows rely on artwork and text hierarchy rather than colouring the full row label.
