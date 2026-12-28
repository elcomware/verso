# Testing a campaign from an empty workspace

Start with a clean local workspace. Do this first so that recent projects, saved styles and existing templates cannot hide problems with the first action. Leave social accounts disconnected. Use the English and French [quickstart](verso-quickstart.md) instructions ([Français](verso-quickstart-fr.md)).

## Steps to repeat

| Task | Friction found | Expected result after the change |
| --- | --- | --- |
| Start a poster | Opening in Write added a detour to the canvas. | Blank poster opens Design. Add a headline immediately, then add a rectangle from Shapes. |
| Style an object | Some properties were hard to locate across Inspector tabs. | With the rectangle selected, use Ctrl + / to find corner radius, gradient or send to back. The result takes you to the relevant control. Check keyboard focus and active states in both themes. |
| Create a group and add a row | Inserting a nested container and changing the parent layout were easy to confuse. | Add a child row inside an empty group. Check the hierarchy in Layers and edit the parent layout separately. In a large design, search for a hidden child and clear the search. The selected layer stays in view. |
| Place a transparent cutout | Conversion to JPEG flattened transparent areas. | Place a transparent PNG and a transparent WebP over a coloured rectangle. Save, reopen and import the backup. The colour still shows through. This applies to placed layers. Large working copies may shrink to fit 4 MiB. |
| Animate the campaign | Importing the first media could leave an empty lead-in. It was hard to start playback at one object. | Start a blank video and place media. The first scene contains the import. Find an animated layer, choose Play from layer and scrub backwards. Check the drawing against its presenter and cue. |
| Prepare a five-page carousel | Page navigation made it unclear which text was shared. | Give the post one caption and each slide a different description. Switch pages, languages and channels. Verify the channel overrides and slide descriptions independently after reopening. |
| Export seven sizes | Wide output could stretch artwork. | Preview the widest and tallest versions. With Keep proportions on, circles stay round and the page colour fills unused space. With it off, review each layout. Save the ZIP and check all 35 files. Cancel and retry a second batch. |
| Reopen an existing design | A fix for first-time use can change template behaviour. | After the blank checks, open Violet Grid and Coral Noir. Check brand colours, individual colours, groups and editable text. |

## Scope of the local exercise

The example campaign follows a school book request from a teacher to the office. Its poster, five-page carousel and five-scene explainer use native editable layers. The exercise included importing 21 bilingual projects, checking 12 channel previews at six viewport widths, and sampling explainer frames. The previews and stills do not verify recording, movie encoding or delivery to a social network. The visual planner takes a single current-page JPEG. Deliver full carousels and videos manually.
