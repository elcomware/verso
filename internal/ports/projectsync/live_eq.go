package projectsync

import "github.com/elcomware/verso/internal/domain/video"

// Keep the existing source manifest name while sharing one validator with
// the project-wide mix. No wire-format change to existing tracks.
type TrackEQ = video.Equalizer
