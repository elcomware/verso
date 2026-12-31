# Creative resources

The [private build inventory](builtin/manifest.json) maps stable IDs to source bytes and SHA-256. It is **not** a redistribution grant. Keep the [rights review](../docs/asset-review.md) current. Register a new file only after review. Vite validates the inventory and stages just the legacy static URLs plus interface files in a temporary public directory. Lazy imports still go through the feature and audio guards. No symlink is required; an optional frontend/public/assets link is not followed by staging.

- builtin/images: studio (legacy /studio URLs), photographs, creative, plates and preview. Editorial and abstract candidates remain outside the build.
- builtin/fonts, licenses: legacy /fonts URLs including OFL notices.
- builtin/animations: whiteboard and 2d artwork. builtin/audio: film masters. builtin/videos: firstline footage, metadata and moon captions. builtin/templates: editable carousel recipes.
- Reserve builtin/backgrounds, illustrations, icons, patterns, shapes, voices, models, materials, components, animations/3d and audio/music and audio/effects for reviewed resources. Keep optional downloads out of this tree.
- Shell marks, workspace showcase, procedural renderers, executable sample generators and existing in-code recipes remain in their modules. Do not put runtime code in packs.
- packs/ is for reviewed pack sources; schemas/ describes portable formats. Private owner handoffs belong only in ignored .local/assets/ at repository root.

See [portable storage](schemas/versopack.md) for runtime locations and recovery.
