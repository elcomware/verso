package projectsync

import (
	"encoding/json"
	"fmt"
	"math"
)

type PanPoint struct {
	At  float64 `json:"at"`
	Pan float64 `json:"pan"`
}
type PanCurve struct {
	Points [maxGainPoints]PanPoint
	Count  uint8
}

func (c PanCurve) Valid() bool {
	if int(c.Count) > len(c.Points) {
		return false
	}
	last := -1.0
	for i, p := range c.Points {
		if i >= int(c.Count) {
			if p != (PanPoint{}) {
				return false
			}
			continue
		}
		if math.IsNaN(p.At) || math.IsNaN(p.Pan) || p.At <= last || p.At < 0 || p.At > maxAudioSeconds || math.Abs(p.Pan) > 1 {
			return false
		}
		last = p.At
	}
	return true
}
func (c PanCurve) MarshalJSON() ([]byte, error) {
	if !c.Valid() {
		return nil, fmt.Errorf("invalid pan curve")
	}
	return json.Marshal(c.Points[:c.Count])
}
func (c *PanCurve) UnmarshalJSON(raw []byte) error {
	var rows []map[string]*float64
	if json.Unmarshal(raw, &rows) != nil || len(rows) < 1 || len(rows) > maxGainPoints {
		return fmt.Errorf("invalid pan curve")
	}
	var next PanCurve
	next.Count = uint8(len(rows))
	for i, row := range rows {
		if len(row) != 2 || row["at"] == nil || row["pan"] == nil {
			return fmt.Errorf("invalid pan point")
		}
		next.Points[i] = PanPoint{At: *row["at"], Pan: *row["pan"]}
	}
	if !next.Valid() {
		return fmt.Errorf("invalid pan curve")
	}
	*c = next
	return nil
}
