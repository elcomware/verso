package video

import (
	"encoding/json"
	"fmt"
	"math"
)

// A comparable fixed-size value keeps exact audio settings comparable.
// The zero value denotes bypass and is omitted from legacy documents.
type EQBand struct {
	Hz float64 `json:"hz"`
	DB float64 `json:"db"`
	Q  float64 `json:"q"`
}
type Equalizer [3]EQBand

func (e Equalizer) Valid() bool {
	if e == (Equalizer{}) {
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
func (e *Equalizer) UnmarshalJSON(raw []byte) error {
	var bands []map[string]*float64
	if json.Unmarshal(raw, &bands) != nil || len(bands) != 3 {
		return fmt.Errorf("invalid equalizer")
	}
	var next Equalizer
	for i, b := range bands {
		if len(b) != 3 || b["hz"] == nil || b["db"] == nil || b["q"] == nil {
			return fmt.Errorf("invalid equalizer band")
		}
		next[i] = EQBand{Hz: *b["hz"], DB: *b["db"], Q: *b["q"]}
	}
	if next == (Equalizer{}) || !next.Valid() {
		return fmt.Errorf("invalid equalizer")
	}
	*e = next
	return nil
}
