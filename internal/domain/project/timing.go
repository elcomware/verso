package project

import (
	"bytes"
	"encoding/json"
	"errors"
	"strings"
	"unicode"
	"unicode/utf8"
)

// A portable source identifier relates split cuts. The optional basename
// and original-byte checksum are not a filesystem path or device handle.
type VideoSource struct {
	Asset   string  `json:"asset"`
	Seconds float64 `json:"seconds"`
	Name    string  `json:"name,omitempty"`
	SHA256  string  `json:"sha256,omitempty"`
}

func validSourceName(name string) bool {
	return strings.TrimSpace(name) != "" && utf8.RuneCountInString(name) <= 160 &&
		strings.IndexFunc(name, func(r rune) bool {
			return unicode.IsControl(r) || unicode.Is(unicode.Cf, r) || r == '/' || r == '\\' || r == ':'
		}) < 0
}
func validSourceDigest(value string) bool {
	if len(value) != 64 {
		return false
	}
	for _, c := range value {
		if !(c >= 'a' && c <= 'f' || c >= '0' && c <= '9') {
			return false
		}
	}
	return true
}
func (v *VideoSource) UnmarshalJSON(data []byte) error {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	for key, value := range raw {
		switch key {
		case "asset", "seconds", "name", "sha256":
		default:
			return errors.New("unexpected video source field")
		}
		if bytes.Equal(value, []byte("null")) {
			return errors.New("null video source field")
		}
	}
	type source VideoSource
	var next source
	if err := json.Unmarshal(data, &next); err != nil {
		return err
	}
	if _, ok := raw["name"]; ok && !validSourceName(next.Name) {
		return errors.New("invalid video source name")
	}
	if _, ok := raw["sha256"]; ok && !validSourceDigest(next.SHA256) {
		return errors.New("invalid video source checksum")
	}
	*v = VideoSource(next)
	return nil
}

type ScaleKey struct {
	Time  float64 `json:"time"`
	Scale float64 `json:"scale"`
}
type ClipCrop struct {
	X        float64 `json:"x"`
	Y        float64 `json:"y"`
	Zoom     float64 `json:"zoom"`
	Rotation float64 `json:"rotation,omitempty"`
	Fit      string  `json:"fit,omitempty"`
}

// Match the portable TypeScript crop recipe: all old coordinates are
// required; optional rotation/fit may be omitted but never null or unknown.
func (c *ClipCrop) UnmarshalJSON(data []byte) error {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return err
	}
	for _, key := range []string{"x", "y", "zoom"} {
		if _, ok := raw[key]; !ok {
			return errors.New("missing crop field: " + key)
		}
	}
	for key, value := range raw {
		switch key {
		case "x", "y", "zoom", "rotation", "fit":
		default:
			return errors.New("unexpected crop field: " + key)
		}
		if bytes.Equal(value, []byte("null")) {
			return errors.New("null crop field: " + key)
		}
	}
	type crop ClipCrop
	var next crop
	if err := json.Unmarshal(data, &next); err != nil {
		return err
	}
	if _, ok := raw["fit"]; ok && next.Fit != "fill" && next.Fit != "contain" {
		return errors.New("invalid clip fit")
	}
	*c = ClipCrop(next)
	return nil
}

type OverlayWindow struct {
	Start float64 `json:"start"`
	End   float64 `json:"end"`
}
type Model3D struct {
	Version   int      `json:"version"`
	Asset     string   `json:"asset"`
	X         float64  `json:"x"`
	Y         float64  `json:"y"`
	Size      float64  `json:"size"`
	Yaw       float64  `json:"yaw"`
	Pitch     float64  `json:"pitch"`
	Orbit     float64  `json:"orbit"`
	Light     float64  `json:"light"`
	Clip      int      `json:"clip"`
	Offset    float64  `json:"offset"`
	ClipSpeed *float64 `json:"clipSpeed,omitempty"`
	CameraDistance *float64 `json:"cameraDistance,omitempty"`
	Name string `json:"name,omitempty"`
}
type Timing struct {
	Model  *Model3D `json:"model,omitempty"`
	Wheel  Wheel    `json:"wheel,omitzero"`
	Roll   bool     `json:"roll,omitempty"`
	Stage  *Stage   `json:"stage,omitempty"`
	Lesson Lesson   `json:"lesson,omitzero"`
	// Omitted in older saves. The video editor and encoder use 30 fps then.
	FPS        *int           `json:"fps,omitempty"`
	ClipGain   *float64       `json:"clipGain,omitempty"`
	Crop       *ClipCrop      `json:"crop,omitempty"`
	Overlay    *OverlayWindow `json:"overlay,omitempty"`
	Dissolve   float64        `json:"dissolve,omitempty"`
	Effect     string         `json:"effect"`
	Phase      string         `json:"phase"`
	Ease       string         `json:"ease"`
	Seconds    float64        `json:"seconds"`
	Scale      float64        `json:"scale"`
	Brightness float64        `json:"brightness"`
	Contrast   float64        `json:"contrast"`
	Saturation float64        `json:"saturation"`
	Speed      float64        `json:"speed"`
	Start      float64        `json:"start"`
	Keys       []ScaleKey     `json:"keys"`
	Source     *VideoSource   `json:"source,omitempty"`
}

func validTiming(t *Timing, duration float64) bool {
	if t == nil {
		return float64(int(duration)) == duration
	}
	if t.Wheel != (Wheel{}) && (!t.Wheel.valid() || t.Lesson != (Lesson{}) || t.Stage != nil || t.Source != nil) {
		return false
	}
	if t.Lesson != (Lesson{}) && (!t.Lesson.valid() || t.Stage != nil || t.Source != nil) {
		return false
	}
	if !t.Stage.valid() || (t.Stage != nil && t.Source != nil) {
		return false
	}
	if t.FPS != nil {
		switch *t.FPS {
		case 24, 25, 30, 50, 60:
		default:
			return false
		}
	}
	switch t.Effect {
	case "None", "Fade", "Rise", "Zoom", "Still", "Title fade", "Line reveal", "Slide", "Focus shift":
	default:
		return false
	}
	switch t.Phase {
	case "In", "Out", "Loop":
	default:
		return false
	}
	switch t.Ease {
	case "Linear", "Ease in", "Ease out", "Ease in-out":
	default:
		return false
	}
	in := func(n, min, max float64) bool { return n >= min && n <= max }
	if m := t.Model; m != nil {
		if m.Version != 1 || len(m.Asset) != 64 || (t.Source != nil && m.Asset == t.Source.Asset) || !in(m.X, 0, 100) || !in(m.Y, 0, 100) || !in(m.Size, 1, 300) || !in(m.Yaw, -360, 360) || !in(m.Pitch, -90, 90) || !in(m.Orbit, -180, 180) || !in(m.Light, 0, 4) || m.Clip < -1 || m.Clip > 63 || !in(m.Offset, 0, 86400) || (m.ClipSpeed != nil && !in(*m.ClipSpeed, .25, 2)) || (m.CameraDistance != nil && !in(*m.CameraDistance, 2.5, 8)) || (m.Name != "" && !validSourceName(m.Name)) {
			return false
		}
		for _, c := range m.Asset {
			if !(c >= 'a' && c <= 'f' || c >= '0' && c <= '9') {
				return false
			}
		}
	}
	if !in(t.Seconds, .1, 3) || !in(t.Scale, 100, 130) || !in(t.Brightness, 0, 200) || !in(t.Contrast, 0, 200) || !in(t.Saturation, 0, 200) || !in(t.Speed, .25, 3) || !in(t.Start, 0, 86400) || t.Keys == nil || len(t.Keys) > 128 {
		return false
	}
	last := -1.
	for _, k := range t.Keys {
		if !in(k.Time, 0, 15) || k.Time <= last || !in(k.Scale, 100, 130) {
			return false
		}
		last = k.Time
	}
	if !in(t.Dissolve, 0, 1) {
		return false
	}
	if t.Source == nil {
		return t.ClipGain == nil && t.Crop == nil && t.Overlay == nil && float64(int(duration)) == duration && t.Start == 0 && t.Speed == 1
	}
	if t.ClipGain != nil && !in(*t.ClipGain, 0, 1) {
		return false
	}
	if c := t.Crop; c != nil && (!in(c.X, 0, 1) || !in(c.Y, 0, 1) || !in(c.Zoom, 1, 3) || !in(c.Rotation, -180, 180) || (c.Fit != "" && c.Fit != "fill" && c.Fit != "contain")) {
		return false
	}
	if o := t.Overlay; o != nil && (!in(o.Start, 0, duration) || !in(o.End, o.Start, duration)) {
		return false
	}
	return float64(int(duration*10)) == duration*10 && ValidID(t.Source.Asset) && (t.Source.Name == "" || validSourceName(t.Source.Name)) && (t.Source.SHA256 == "" || validSourceDigest(t.Source.SHA256)) && in(t.Source.Seconds, 1, 86400) && t.Start+duration*t.Speed <= t.Source.Seconds+1e-6
}
