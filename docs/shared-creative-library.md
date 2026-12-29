# Verso shared creative library

## What belongs in the gallery

New content lists only projects authored for the shared system. A new profile
starts with no saved projects. Blank starts, the content wizard, design ideas,
private work and imported files remain separate from the built-in catalogue.
Previous starter artwork can supply an individually reusable asset. Do not
register a previous starter project as a new template.

## Adding an asset or template

1. Look for an existing key in `frontend/src/features/creative/catalogue.ts`.
   A different colour, number, size or radius belongs on the instance. Use
   a new key only for a different component. Keep both English and French names.
2. Add component recipes to `parts.ts` or register a reusable vector, a motif
   or a photo with the appropriate source catalogue. Keep one original per
   photo and a light preview. A saved project can embed a copy to remain
   portable. Keep licences and source records with each original.
3. Set the pack rule on the entry and its native layers. Free elements can
   omit it. A pack is a grouping of references. Scope names in `buildAccess.ts`,
   `features.json`, the Go policy and the plan editor must agree. Read the
   active account policy at use time, including after an asynchronous load.
   Never grant use on the basis of a pin, a bookmark or a previous preview.
4. Use `instantiate` when adding catalogue entries. Preserve group structure
   and assign new IDs. Reuse already-placed work through the page's Used in
   this design list or the workspace's local My elements store. The latter
   uses IndexedDB and is scoped to the browser profile and active workspace.
5. For a carousel, register the page recipe and previews in `collections.ts`,
   `templateLibrary.ts` and `PageLayouts.tsx`. All three use native page
   JSON with references to media. Use native editable shapes for grid lines,
   halftones, curved edges, gradients and other decoration. Only the replaceable
   photos and portrait placeholder use image slots. Exclude screenshot marks.
6. Supply a list of labelled steps to `flow.ts` for a process. Each step has
   two localised strings, a note in both languages and a vector ID. Two to
   five steps fit the present layout. The video version adds entrance times,
   connectors, temporary focus rings and a line reveal. Narration can be
   added separately. Automatic synchronisation is future work.

## Indigo Wave · Carousel 03

Open **New content → Templates → Indigo Wave → Open a copy**. The reference
established five squares, a gold lower edge, an indigo background and a
conversation shared between two pages. The smaller text was illegible.
Both languages use original copy with one post caption and five descriptions.
The editable Speakwell wordmark is sample content.

The typed registry distinguishes the display name from the access rule.
This private branch uses the existing Violet Grid rule for the new recipe,
its parts, the photos and saved layers. It introduces no checkout offer or
new tier. Confirm the intended access with the owner before release.
The dictionary's Spoken English topic supplies a café exercise using the
same parts. Other education briefs rotate the second layout.

| Key | Editable properties | Used for |
| --- | --- | --- |
| part/wave | Path bounds, orientation, fill and stroke | Rolling lower edge |
| part/swell | Path bounds, orientation, fill and stroke | Higher second-page crest |
| part/orbit | Ring thickness, scale, colours and marker | Circular image framing |
| part/lesson | Number, label, type, radius and fill | Timed exercise prompts in Design ideas |
| part/soundwave | Five separate bars, spacing and colour | Voice signature |
| leftHalf and rightHalf | Source, trim, focus, zoom and mask | Paired photo across pages 3 and 4 |

Both image halves use one square source frame, each trimmed by 50% on the
opposite side. To change the conversation, put the same photo in both
layers and match zoom and focus. These are independent copies after import.
Keep the masks and trim intact. The semicircular gold edges are separate
native shape layers. The left and right wave endpoints meet at y = 954.

A copy gets new page, layer and folder IDs. The ID prefix identifies the
palette role and the suffix belongs to the copy. The earlier albums keep
their legacy IDs for colour compatibility. Keep unknown album keys closed.
The SS5 reader is needed for the new mask and contour names.

For the reuse exercise, bookmark **Gold rim and line** under **Used in this
design**. Open a blank poster and insert the saved group from **My elements**.
Resize the rings together and recolour them individually. The Low Tide
poster turns these rings into a record with the waves as a seascape.

## How colours work

In New content, open Templates and choose Set brand colours. Saving sets the
workspace kit. The checkbox above the gallery controls the palette for future
copies and design ideas. The browser remembers that preference per workspace.
Switching the preference does not rewrite saved work. A locked carousel uses
its original public cover until the user has permission to open its artwork.

Use the same palette mapping for the gallery, the page picker and copies.
Give each new template a mapping in `brand/templatePalette.ts`. Test dark and
light accents, the original colours and a second application. Keep gradients,
line colours and fills available to the inspector. Avoid changing photo or
logo data when applying only colours. Keep the typefaces of the template.

Select an item and open Colours in the right inspector. Select a swatch to
edit it. A group lists distinct colours. Editing one replaces all its uses
inside that selected group. Locked groups are read-only. For a whole page
or design, open Brand and use Apply colours. Individual page themes can be
preserved when applying to every page.

## Preview and delivery

See [plan policy](plan-policy.md) for tier defaults and the older hosted-policy
case. The internal build deliberately embeds the artwork. Hiding a button
cannot protect an original distributed with the application. For public sale,
serve controlled originals only after the host confirms access, configure
the corresponding offers, and test renewals, expiry and offline use before
making a paid listing available. This build publishes no listings.

## Checks

Run `npm test` and `npm run build` from frontend, and `go test -tags server ./...`
from the root. Start the server with a temporary empty data directory and the
local Ultimate preview. Run `node tests/e2e/creative-library.e2e.mjs` from
frontend, with STUDIO_PORT and STUDIO_BROWSER if necessary. The browser test
opens eight independent designs in that temporary profile. Keep it away
from a working profile. Update the tested gallery inventory when admitting a
new design. Check colour changes, portrait and landscape shapes, duplicate
groups, font availability, plan locks, both languages, mobile layout and
media before approving a new collection. Run
`bash packaging/checks/acceptance.sh creative-library indigo-reuse template-colours kits brand-selection`
against the newly compiled server for the gallery, brand and colour paths.

## Layer properties

Template recipes, pasted objects and library assets resolve to the same seven
layer kinds. The capability table in `frontend/src/features/layers/properties.ts`
controls which properties apply. A dot is an ellipse with equal axes. A square
is a box with equal sides. Rectangles and ellipses can change corner radius
without changing identity. Containers organise layers through paths and store
their own layout data. A group background is an editable child layer.

When adding a property, keep the validator, the Inspector setting index, the
renderer and the Go storage model in sync. Optional fields preserve the
unmodified appearance when omitted. The Go and TypeScript tests both read
`internal/domain/project/testdata/layer-properties.json`. Include a round trip
and a rejected example for new fields. Colour channels also belong in the
selection and template palettes.

Resize limits are fractions of page width or height. They constrain the size
handles and numeric resize actions, including proportional group transforms.
A content edit or an explicit shape preset can change the starting bounds.
Padding scales with text frame width. Frame border and corner values are
percentages of the shorter edge. Shadow offsets and blur use the 1080-unit
reference canvas. Entrance delay and duration use milliseconds within the
layer's scene window. Frame progress is transient and never saved.

## Replacing a page or scene

**Templates** starts in the current project's category. You can switch
between posts and posters, carousel slides, infographics, diagrams and
video scenes. Search applies to the selected category. In Video, selecting
a scene template replaces only the current scene's visuals. Verso keeps
the scene duration, caption cues, project audio and other scenes in place.
Use **Undo** to restore the previous visuals.

## Video starters and reusable recordings

Open **New content → Video**. **Blank video** starts with an empty scene.
**Doodles → Doodle animation** opens a nine-second lesson with one drawing
and handwriting. **Explainers → The Moon That Almost Missed Class** opens
twelve editable 15-second scenes at 60 fps. The gallery previews one silent
scene at a time. Opening a copy creates a new project with independent
controls. The full template requires room for twelve scenes. The gallery
identifies when a plan cannot use audio.

The board text has English and French variants. The recording and 50
editable timed caption cues are English. Caption burning is off by default.
The native template adapts the original film for the editor. It retains
scene timings, art and sound while simplifying some scripted marks and
hand movements. The original film remains the visual reference.

| Material | Where to find it | What is stored |
| --- | --- | --- |
| Thirteen drawings | Design → Elements, or Video → Draw an illustration. Search for Room Four. | Shared vector IDs 232–244, editable palette and motion on each layer |
| Finished English voiceover | Add audio → Voiceover → Use voiceover | Recording reference `moon.voice.1`, independent volume, offset, fades and trims |
| Instrumental score | Add audio → Music → Use music | Recording reference `moon.score.1`, reusable without the voiceover |
| User recording | Import audio → Save to My audio | Device and workspace scoped recording, retained until unpinned and no longer referenced by a track |
| Portable project | Export → Portable backup | Editable document, original recordings and mix controls in one `.ewstudio` archive |
| Editable JSON | Export → Editable project | Document and artwork references only. Transfer audio using the portable backup. |

Drag the divider above the playback controls up or down to resize the
timeline. Scene thumbnails and waveforms scale with it. Horizontal zoom
and playback time stay in place. Scroll through larger mixes below the
pinned scene cards. The device remembers the height. Double-click the
divider to return to automatic sizing. With the divider focused, use
**↑** or **↓** to adjust, **Shift** for larger steps, **Home** or **End**
for the limits and **Enter** to reset.

The timeline shows a waveform for each recording. Double-click a scene
card to edit its title. Select a waveform to open that recording in
**Audio**. The speaker on its row toggles mute for playback and export.
**Audio source** lets you hear the original file, save it for reuse or
replace it. Use **Volume & playback** and **Track timing** to edit the mix.

Choose **Add audio** to layer recordings. You can add four tracks each of
**Music**, **Voiceover** and **Sound effects**. Effects start at the
playhead when it is inside the video. Music and voiceovers start at zero.
Change **Start at playhead** before adding or edit **Start at** afterwards.

Use the bin beside a track in the Audio inspector and confirm **Remove
track**. This removes that recording from the current project, including
when it came with a template. The original Moon recordings and files
saved to **My audio** stay available.

To transfer all 12 tracks, enable project sync, then choose **Sync project
→ Video and audio files → Upload all audio**. Review the list and confirm.
Open the synced project on the second device in the same account and
workspace. The editor restores the recordings and their independent mix
settings together. Use **Upload all audio** again after changing the list
of recordings. A portable backup also works without an account server.
See [account transfers](accounts.md#video-and-audio-originals).

The private preview bundles the two original, edited recordings from the
Moon production. The instrumental already dips during spoken passages.
The build checks the exact MP3 digests in `frontend/tooling/audioAssets.mjs`.
An imported file with the same name receives no automatic approval.
Neither recording is a voice model. No user recordings or generated voice
models ship with the catalogue. Review distribution rights for release
separately from in-app plan access.

The media store holds the built-in references and project-specific controls
in IndexedDB. Personal imports use content hashes within the local workspace
when Web Crypto is available. Without it they receive random per-import keys.
Removing a bookmark leaves linked projects intact. Older local recordings
remain readable. Portable restores treat the supplied audio as local media
and keep the filenames when available. The receiving app needs the matching
vector catalogue and supporting layer schema.

## First-use verification before Carousel 3

1. Create a blank video. Select **Draw an illustration**, search for
   **teacher**, and select the teacher with a pencil. Check the completed
   drawing appears. Play it, then try the short and standard sleeves.
2. Shorten the scene to one second. Preview must flag unfinished work.
   Fit the animation, extend the scene or explicitly keep the cut. For
   grouped portraits, select the group and choose **Draw whole group**.
3. Import a six-second recording as a voiceover on a five-second timeline.
   Check the one-second loss. Extend the video, then add and trim music.
   Confirm both track names survive switching to Design and returning.
4. Export an MP4. Inspect scene count, duration, dimensions, frame rate,
   actual encoder route and audio format. Confirm that missing permissions
   stop export and every intentional cut requires a decision.
5. Open the Moon template. Scrub all twelve scenes. Reuse each track on a
   new doodle and confirm the original mix stays unchanged. Restore a
   portable backup in a fresh profile and compare the scenes and media.

Browser coverage lives in the `timeline-resize`, `audio-tracks`, `video-first-use`, `moon-film`, `group-drawing`,
`video-object-motion`, `video-editor`, `motion-audio`, `mp4-preflight` and
`h264-export` acceptance suites. These tests establish functionality.
Observe first-time users finding the tools without hints to assess ease of use.

For Carousel 3, first map the reference into reusable pieces. Search the
existing catalogue before drawing anything new. Register only missing
geometry. Put per-slide typography, colour, dimensions and grouping in the
recipe. Check reusability in a second design and test the same parts as
animation targets, with no screenshot text, preview marks or baked-in audio.
