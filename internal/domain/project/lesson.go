package project

import (
	"bytes"
	"encoding/json"
	"errors"
)

// Lesson is the portable set of parameters for one diagram. The zero value
// means an ordinary scene. Existing projects omit the field entirely.
type Lesson struct {
	Topic string `json:"topic"`
	Step  string `json:"step"`
	Value int    `json:"value"`
	Total int    `json:"total"`
}

// A required zero total (pendulum, tissue) must not be inferred from a
// missing or null property. Apply the same closed set of keys on all imports.
func (l *Lesson) UnmarshalJSON(data []byte) error {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(data, &fields); err != nil {
		return err
	}
	var next Lesson
	expected := map[string]any{
		"topic": &next.Topic, "step": &next.Step,
		"value": &next.Value, "total": &next.Total,
	}
	if len(fields) != len(expected) {
		return errors.New("invalid lesson fields")
	}
	for key, dest := range expected {
		raw, ok := fields[key]
		if !ok || bytes.Equal(raw, []byte("null")) || json.Unmarshal(raw, dest) != nil {
			return errors.New("invalid lesson property: " + key)
		}
	}
	if !next.valid() {
		return errors.New("invalid lesson parameters")
	}
	*l = next
	return nil
}

func (l Lesson) valid() bool {
	if l.Step != "ask" && l.Step != "show" && l.Step != "check" {
		return false
	}
	switch l.Topic {
	case "fractions":
		return l.Total >= 2 && l.Total <= 10 && l.Value >= 1 && l.Value <= l.Total
	case "pendulum":
		return l.Total == 0 && l.Value >= 20 && l.Value <= 180
	case "market":
		return l.Total == 10 && l.Value >= 1 && l.Value <= 9
	case "tissue":
		return l.Total == 0 && l.Value >= 3 && l.Value <= 8
	}
	return false
}
