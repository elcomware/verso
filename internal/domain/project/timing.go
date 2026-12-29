package project

// A portable source identifier relates split cuts. It never locates a file.
type VideoSource struct {
	Asset   string  `json:"asset"`
	Seconds float64 `json:"seconds"`
}
type ScaleKey struct {
	Time  float64 `json:"time"`
	Scale float64 `json:"scale"`
}
type ClipCrop struct {
	X    float64 `json:"x"`
	Y    float64 `json:"y"`
	Zoom float64 `json:"zoom"`
}
type OverlayWindow struct {
	Start float64 `json:"start"`
	End   float64 `json:"end"`
}
type Timing struct {
	Wheel  Wheel  `json:"wheel,omitzero"`
	Roll   bool   `json:"roll,omitempty"`
	Stage  *Stage `json:"stage,omitempty"`
	Lesson Lesson `json:"lesson,omitzero"`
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
	if c := t.Crop; c != nil && (!in(c.X, 0, 1) || !in(c.Y, 0, 1) || !in(c.Zoom, 1, 3)) {
		return false
	}
	if o := t.Overlay; o != nil && (!in(o.Start, 0, duration) || !in(o.End, o.Start, duration)) {
		return false
	}
	return float64(int(duration*10)) == duration*10 && ValidID(t.Source.Asset) && in(t.Source.Seconds, 1, 86400) && t.Start+duration*t.Speed <= t.Source.Seconds+1e-6
}
