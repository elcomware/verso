#!/usr/bin/env bash
# Run after building the editor and loopback host. Never open a real profile.
set -euo pipefail
cd "$(dirname "$0")/../.."
base="$(mktemp -d)"
pid=""
cleanup() {
  if [[ -n "$pid" ]]; then
    kill "$pid" || true
    wait "$pid" || true
    pid=""
  fi
}
trap 'cleanup; rm -rf "$base"' EXIT
export STUDIO_PORT="${STUDIO_PORT:-7891}"
results="${STUDIO_RESULTS:-$PWD/frontend/test-results}"
if [[ $# == 0 ]]; then
  set -- diagnostics folio home-routes home-search home-projects writing-actions file-intake media-intake media-details brand-library writing-review writer-offline-isolation article-outline-reference writer-theme brief-review writing-proof writing-language writing-planner-colour book-review book-spread-fit illustrated-book book-matter-contents chapter-move caption-review scene-review timeline-review animation-review stage-articulation teaching-scene trim-review roll-review subtitle-review voice-review mixer-review preview-monitor-graph model-review model-materials authored-3d-scene video-relink video-output starter-access starter-shelf device-history backup-history backup-calendar automatic-recovery-reset current-workspace-copy local-restore-stage workspace-media-restore recovery-snapshot device-storage device-drive trash-confirm intro-tour welcome-states welcome-web guest-project guest-isolation guest-auth-recovery expired-account-local-copy workspace-revocation-search administration-boundaries local-profile-language contextual format-chooser blank-video-modes mockup project-library favourite-cover browse-cover document-import creative-library official official-offline shared-engines model-editor teaching-templates wheel-control cue-recording carousel-editions indigo-reuse template-colours poster-art design-proof gallery-filters content-art reel wizard-ranking wizard-library typing-flow writing-blocks writing-table page-search vocabulary grammar-context schedule-browser document-structure wizard wizard-fit wizard-documents wizard-lifecycle wizard-whiteboard campaign-source draft-set campaign-edit-cancel shared-controlled-source controlled-source-apply spelling spelling-rich viewport-rulers writing-flow cover-authoring caption-workflow caption-formatting-persistence caption-formatting-sync ribbon-locales checkout-profiles workspace-guidance workspace-help home-releases agenda-review release-setup planner-views delivery-evidence reviewed-release-recovery carousel-production carousel-reference graphics-reference poster-catalog-reference video-landscape-review blank-design canvas-review text-gallery canvas-font-copy recover-project canvas-dialogs canvas-arrange publish-studio canvas-type poster-output channel-center settings-health canvas-guides page-groups studio-board canvas-phone canvas-sources data-graphics document-inspector stage-dock output-header-actions panel-dock settings-design landing-page account-menu google-settings plan-dialog plan-routes art-access doodle-access access-catalogue workflow social-post article-social planner-preview preview-delivery brief-rehearsal stage-access ribbon-actions galleries article-flow command-bar editor-fit workspace-fit book-layout drag-preview home-memory preview-reuse sample-clips editor-roundtrip trash article-bilingual local-spaces fonts pattern-proofs public unified android desktop-video responsive phone-paint geometry text-box-width text-frame-fit text-fit-surface-proof numeric-controls photo photo-proofs folders group-inspector layer-properties element-replacements layer-alpha publish-from-blank animation-engine group-drawing moon-film video-first-use h264-export mp4-preflight video-object-motion creation destinations custom-size copy-variants personal-template post-copy export-queue watermarks timing scene-clock review-comments brand-motion clip-edit timeline-edit long-video video-modes guided-video photo-movie illustrated-cast character-library stage-film documentary decoder clip-preview audio-mix audio-polarity music-ducking master-limiter audio-tracks audio-cuts spectral-noise parametric-eq master-eq live-track-eq gain-automation pan-automation live-track-eq-sync timeline-resize video-editor captions artwork page-layouts glyphs brand-checks editorial precision pack-store sector-carousels design-ideas elements pack-media campaigns pack-proofs legacy-marks pack-offers pack-recovery creative-packs image-originals media-library media-preview sources generation voices provider-fr guided desk carousel portable portable-offline browser-drafts access studio editor-acceptance editor-keyboard pack-acceptance planner planner-fr social-profiles articles article-rich delivery-approval review-inbox touch-approval offline-review private-reviews review-lifecycle workspace-actions organisations member-directory-review preferences display-mode google-account installed-google web-google drive-files drive-complete canvas lettering kits brand-selection brand-guards phone-image window layouts accounts account-devices account-draft account-handoff workflows motion-audio
fi
for suite in "$@"; do
  echo "Checking $suite"
  case "$suite" in
    image-originals|accounts|account-devices|account-draft|expired-account-local-copy|workspace-revocation-search|administration-boundaries|caption-formatting-sync|live-track-eq-sync|offline-review|private-reviews|review-lifecycle|workspace-actions|organisations|member-directory-review|preferences|window|desktop-video|layouts|motion-audio|mp4-preflight|h264-export|portable-offline|official-offline|shared-engines|preview-monitor-graph|recovery-snapshot|automatic-recovery-reset|signed-release-review) ;;
    *)
      if curl --connect-timeout 1 --max-time 1 -s "http://127.0.0.1:$STUDIO_PORT/" -o /dev/null; then
        echo "Port $STUDIO_PORT is already in use. Set STUDIO_PORT to an unused port." >&2
        exit 1
      fi
      env -i PATH="$PATH" HOME="$base" bin/verso-server -port "$STUDIO_PORT" -data "$base/$suite" >"$base/$suite.log" 2>&1 &
      pid=$!
      for i in {1..100}; do
        kill -0 "$pid" || { cat "$base/$suite.log"; exit 1; }
        if curl -fsS "http://127.0.0.1:$STUDIO_PORT/" -o /dev/null 2>/dev/null; then break; fi
        sleep 0.1
      done
      kill -0 "$pid"
      ;;
  esac
  ( cd frontend && STUDIO_RESULTS="$results/$suite" node "tests/e2e/$suite.e2e.mjs" )
  cleanup
done
