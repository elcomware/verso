package projectsync

import (
	"encoding/json"
	"fmt"
	"math"
)

// A comparable fixed-size value keeps legacy AudioMix comparisons exact and
// omitzero omits the field from all old, bypassed track manifests.
type EQBand struct {
	Hz float64 `json:"hz"`
	DB float64 `json:"db"`
	Q  float64 `json:"q"`
}
type TrackEQ [3]EQBand

func (e TrackEQ) valid() bool {
	if e == (TrackEQ{}) {
		return true
	}
	for _, b := range e {
		if math.IsNaN(b.Hz) || math.IsNaN(b.DB) || math.IsNaN(b.Q) ||
			b.Hz < 20 || b.Hz > 20000 || math.Abs(b.DB) > 12 || b.Q < .2 || b.Q > 8 {
			return false
		}
	}
	return true
}
func (e *TrackEQ) UnmarshalJSON(raw []byte) error {
	var bands []map[string]*float64
	if json.Unmarshal(raw, &bands) != nil || len(bands) != 3 {
		return fmt.Errorf("invalid track equalizer")
	}
	var next TrackEQ
	for i, b := range bands {
		if len(b) != 3 || b["hz"] == nil || b["db"] == nil || b["q"] == nil {
			return fmt.Errorf("invalid track equalizer band")
		}
		next[i] = EQBand{Hz: *b["hz"], DB: *b["db"], Q: *b["q"]}
	}
	if next == (TrackEQ{}) || !next.valid() {
		return fmt.Errorf("invalid track equalizer")
	}
	*e = next
	return nil
}
