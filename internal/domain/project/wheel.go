package project

import (
	"bytes"
	"encoding/json"
	"errors"
)

// Wheel parameters belong to one scene. A cut keeps the original clock so
// that replay, export and recovery use the same point on the rim.
type Wheel struct {
	View   string   `json:"view"`
	Radius int      `json:"radius"`
	Turns  float64  `json:"turns"`
	Start  *float64 `json:"start,omitempty"`
	Span   *float64 `json:"span,omitempty"`
	Accent string   `json:"accent,omitempty"`
	Seed   *uint32  `json:"seed,omitempty"`
}

// Zero turns and seed zero are meaningful, and must survive a round trip.
// Match the frontend's exact key set and reject nulls on portable import.
func (w *Wheel) UnmarshalJSON(data []byte) error {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(data, &fields); err != nil {
		return err
	}
	var next Wheel
	mapping := map[string]any{
		"view": &next.View, "radius": &next.Radius, "turns": &next.Turns,
		"start": &next.Start, "span": &next.Span, "accent": &next.Accent, "seed": &next.Seed,
	}
	for key, raw := range fields {
		dest, ok := mapping[key]
		if !ok || bytes.Equal(raw, []byte("null")) || json.Unmarshal(raw, dest) != nil {
			return errors.New("invalid wheel property")
		}
	}
	if fields["turns"] == nil || fields["accent"] != nil && next.Accent == "" || !next.valid() {
		return errors.New("invalid wheel parameters")
	}
	*w = next
	return nil
}

func (w Wheel) valid() bool {
	switch w.View {
	case "ride", "unroll", "ratio", "turn", "gears", "loop", "slope", "area", "scatter", "spin", "orbit", "proof":
	default:
		return false
	}
	span := 86400.0
	if w.Span != nil {
		span = *w.Span
	}
	return w.Radius >= 10 && w.Radius <= 50 && w.Turns >= 0 && w.Turns <= 6 &&
		span > 0 && span <= 86400 && (w.Start == nil || *w.Start >= 0 && *w.Start <= span) &&
		(w.Accent == "" || hexInk.MatchString(w.Accent))
}
