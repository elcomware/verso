# Verso Animation Engine

## Editing the same object in Design and Video

In Design, choose Elements and search for **Idea presenter**. Select the illustration, open Motion in the Inspector and enable **Animate object**. Try Draw on, a three-second animation, a scribble fill and the marker. Preview animation opens a silent scene viewer. Step forward and backward or drag the playhead to inspect a frame.

In Video, open **Effects → Motion → Layers** or select **Animate layer** in the object controls. Choose the same layer and adjust its start against the waveform or a timed caption. Click an animation track to select its object and seek to the start. Setting After previous starts it after the preceding animated layer's stroke, fill and pause in back-to-front layer order. The full Video workspace handles sound. Saving, copying and reopening preserve the same object settings. A normal poster, image or PDF export shows the completed artwork.

## Choose a drawing hand

In Design, select a layer and click **Animate** on the side toolbar. You can also use **Inspector → Motion** or **Video → Animate**. For a layer with no animation yet, **Draw by hand** starts an outline drawing or a scribble reveal for a photo. For an animated layer, select **Draw on** or **Scribble reveal** under **Effect**, then turn on **Show hand**. Click **Choose hand** to reopen the picker.

- Choose a marker, pen, stylus, chalk or pointing finger. All four writing tools share one photographic hand. Doodle and Moon keep the same right hand and marker for writing and drawing throughout. Choose **Left** to mirror the hand around the tip on a selected layer. Moving across the canvas keeps the selected hand. The thumbnail shows the selected hand as it appears in the animation.
- Pick a skin tone, choose left or right and set the size from 60% to 140%. The hand and forearm move together at a fixed size. The wrist turns around the tip as it moves down the canvas. The sleeve fades at its far end when it falls inside the picture. Use **Hand adjustments** for tip offsets or wrist movement.
- **Direction → Automatic** brings the hand in and out through the nearest side for upper strokes, using the chosen hand to break a tie. Lower strokes use a diagonal path through the bottom. **Enter from** and **Leave to** let you override those paths independently.
- **Slide by hand** and **Place by hand** use the pointing pose. **Erase by hand** adds an eraser. Switching between drawing and placement keeps your choice of drawing tool.
- Turn off **Show hand** to keep the motion and hide the hand. Use **Preview animation** in Design or **Play from layer** in Video to check timing.

## Eight property categories

| Category | Data and behaviour |
| --- | --- |
| Identity and hierarchy | The layer already owns the id, name, kind, folder path, visibility and lock. Its array position determines stacking. A dot is an ellipse, and an equal-sided box is a square. Groups retain their hierarchy. |
| Transform | The ordinary layer has page-relative bounds, angle and opacity. Animation adds signed scaleX and scaleY and a fractional anchorX and anchorY. The default pivot is the centre. |
| Stroke geometry | The asset's original path groups, or local paths, supply drawing data. strokeOrder and reversePaths use zero-based indices. Each part is measured in the displayed frame. strokeWidth, strokeColor, lineCap, lineJoin, dashArray and penLiftThreshold control the tool. |
| Fill and raster reveal | fillMode supports no fill, immediate colour, fade or hand scribble. fillDelay and fillDuration follow the outline. Photos can use a generated sweep or a custom revealMaskPath and revealBrushWidth. The mask editor gives an approximate framing preview. |
| Typography | Text keeps its actual font, spacing, runs and line layout. writeMode chooses characters, words or a line wipe. Character tracing measures contours from rendered glyphs. Hand-authored glyphPaths can supply single-stroke writing. |
| Presenter | presenterEnabled, handAssetId, skinTone, handSide (left or right, default right), handSize (60–140%, default 100%), toolTipX, toolTipY, entryDirection, exitDirection, handJitter and jitterHz control the optional hand. The built-in tools have calibrated tips. Each hand is drawn above the artwork, facing the screen. |
| Timing and sync | interactionType selects show, fade, rise, slide, pop, draw_trace, scribble_reveal, hand_slide_in or hand_place. startTime, afterPrevious, voiceoverAnchorId, drawDuration, pauseAfter, easingCurve, exitEffect, exitStart and exitDuration run on the scene clock. clipOffset preserves elapsed time across a split. |
| Camera | cameraAction can hold, pan, frame a specific object or return to the full scene. cameraTransitionDuration and cameraPadding adjust framing. Panning from the full page adds a small zoom to keep the board edges outside the view. A source video stays behind the animated overlay. |

## Authoring and playback rules

- Layer.motion is optional. All timing fields use milliseconds relative to the scene. The visibility window is a separate gate. Screen geometry uses the existing 1080-unit board width. Explicit paths fit a 1000 × 1000 local square, which scales with the object.
- Voiceover anchors use the one-based position of the timed caption in the selected language. Retiming that cue moves the animation. Reordering captions can change the referenced text. Missing cues show a warning and use manual timing. The engine does not transcribe speech.
- One presenter can be active at a time. The Inspector flags overlaps. The later active start takes precedence, with stack order breaking ties. No cue is automatically rescheduled to fix a conflict.
- The shared library supplies measured geometry. Idea presenter has independent strokes and colour fills. A closed outline from another illustration may draw its perimeter. To direct the pen, import a path-based SVG in Stroke sequence or provide ordered paths manually. SVG import accepts a limited drawing subset, up to 512 KB. Stored stroke data accepts up to 256 paths, up to 8,192 characters per path and up to 65,536 characters in aggregate. No embedded code or external resources are needed.
- The browser samples the same project state for playback and export. It caches curve measurements and derives a temporary frame for each timestamp. Saved projects contain no generated frames or pen positions. The application uses the existing browser and desktop video encoders. Playback performance depends on the device and path complexity.
