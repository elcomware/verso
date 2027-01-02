package projectsync

import (
	"encoding/json"
	"fmt"
	"math"
)

// Fixed comparable storage preserves existing source-manifest and version
// comparisons. The zero value is the legacy bypass and is omitted on wire.
const maxGainPoints = 32

type GainPoint struct {
	At   float64 `json:"at"`
	Gain float64 `json:"gain"`
}
type GainCurve struct {
	Points [maxGainPoints]GainPoint
	Count  uint8
}

func (c GainCurve) Valid() bool {
	if int(c.Count) > len(c.Points) {
		return false
	}
	last := -1.0
	for i, p := range c.Points {
		if i >= int(c.Count) {
			if p != (GainPoint{}) {
				return false
			}
			continue
		}
		if math.IsNaN(p.At) || math.IsNaN(p.Gain) || p.At <= last || p.At < 0 || p.At > maxAudioSeconds || p.Gain < 0 || p.Gain > 1 {
			return false
		}
		last = p.At
	}
	return true
}
func (c GainCurve) MarshalJSON() ([]byte, error) {
	if !c.Valid() {
		return nil, fmt.Errorf("invalid gain curve")
	}
	return json.Marshal(c.Points[:c.Count])
}
func (c *GainCurve) UnmarshalJSON(raw []byte) error {
	var rows []map[string]*float64
	if json.Unmarshal(raw, &rows) != nil || len(rows) < 1 || len(rows) > maxGainPoints {
		return fmt.Errorf("invalid gain curve")
	}
	var next GainCurve
	next.Count = uint8(len(rows))
	for i, row := range rows {
		if len(row) != 2 || row["at"] == nil || row["gain"] == nil {
			return fmt.Errorf("invalid gain point")
		}
		next.Points[i] = GainPoint{At: *row["at"], Gain: *row["gain"]}
	}
	if !next.Valid() {
		return fmt.Errorf("invalid gain curve")
	}
	*c = next
	return nil
}
