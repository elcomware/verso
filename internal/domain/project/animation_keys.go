package project

import (
	"bytes"
	"encoding/json"
	"errors"
)

// Zero is meaningful for clip, opacity and placement. Do not silently turn
// missing values into zero when loading a partial recipe.
func decodeAnimationKey(data []byte, dst any, fields ...string) error {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	if len(raw) != len(fields) {
		return errors.New("unexpected animation fields")
	}
	for _, key := range fields {
		if value, ok := raw[key]; !ok || bytes.Equal(value, []byte("null")) {
			return errors.New("missing animation field: " + key)
		}
	}
	return json.Unmarshal(data, dst)
}
func (m *Model3D) UnmarshalJSON(data []byte) error {
	type model Model3D
	return decodeAnimationKey(data, (*model)(m), "version", "asset", "x", "y", "size", "pitch", "yaw", "orbit", "light", "clip", "offset")
}
func (p *PoseKey) UnmarshalJSON(data []byte) error {
	type pose PoseKey
	return decodeAnimationKey(data, (*pose)(p), "ms", "x", "y", "scale", "opacity", "angle")
}
