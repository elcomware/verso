package project

// Stage records the portable performance, independently of any one GPU.
// Pointers preserve a deliberately closed mouth at time zero.
type Stage struct {
	Frame              string   `json:"frame,omitempty"`
	Backdrop           string   `json:"backdrop,omitempty"`
	SpeechArticulation string   `json:"speechArticulation,omitempty"`
	SpeechShape        string   `json:"speechShape,omitempty"`
	SpeechCurve        string   `json:"speechCurve,omitempty"`
	SpeechIntensity    *float64 `json:"speechIntensity,omitempty"`
	PipActionSpeed     *float64 `json:"pipActionSpeed,omitempty"`
	NoriActionSpeed    *float64 `json:"noriActionSpeed,omitempty"`
	PipX               *float64 `json:"pipX,omitempty"`
	PipZ               *float64 `json:"pipZ,omitempty"`
	NoriX              *float64 `json:"noriX,omitempty"`
	NoriZ              *float64 `json:"noriZ,omitempty"`
	Setting            string   `json:"setting,omitempty"`
	Camera             string   `json:"camera,omitempty"`
	Move               string   `json:"move,omitempty"`
	Palette            string   `json:"palette,omitempty"`
	Light              string   `json:"light,omitempty"`
	Gear               string   `json:"gear,omitempty"`
	Speaker            string   `json:"speaker,omitempty"`
	CastStyle          string   `json:"castStyle,omitempty"`
	Pip                string   `json:"pip,omitempty"`
	Nori               string   `json:"nori,omitempty"`
	PipModel           string   `json:"pipModel,omitempty"`
	NoriModel          string   `json:"noriModel,omitempty"`
	PipMood            string   `json:"pipMood,omitempty"`
	NoriMood           string   `json:"noriMood,omitempty"`
	PipSkin            string   `json:"pipSkin,omitempty"`
	NoriSkin           string   `json:"noriSkin,omitempty"`
	PipOutfit          string   `json:"pipOutfit,omitempty"`
	NoriOutfit         string   `json:"noriOutfit,omitempty"`
	PipLook            Look     `json:"pipLook,omitzero"`
	NoriLook           Look     `json:"noriLook,omitzero"`
	Seed               *int     `json:"seed,omitempty"`
	Wind               *float64 `json:"wind,omitempty"`
	TalkFrom           *float64 `json:"talkFrom,omitempty"`
	TalkUntil          *float64 `json:"talkUntil,omitempty"`
	TakeStart          *float64 `json:"takeStart,omitempty"`
	TakeDuration       *float64 `json:"takeDuration,omitempty"`
	VoiceStart         *float64 `json:"voiceStart,omitempty"`
}

func (s *Stage) valid() bool {
	if s == nil {
		return true
	}
	if s.SpeechArticulation != "" && len(s.SpeechArticulation) != len(s.SpeechCurve) {
		return false
	}
	if len(s.SpeechCurve) > 1024 || (s.SpeechShape != "" && len(s.SpeechShape) != len(s.SpeechCurve)) || s.PipLook != (Look{}) && !s.PipLook.valid() || s.NoriLook != (Look{}) && !s.NoriLook.valid() {
		return false
	}
	for _, n := range s.SpeechArticulation {
		if n < '0' || n > '6' {
			return false
		}
	}
	for _, n := range s.SpeechCurve + s.SpeechShape {
		if !(n >= '0' && n <= '9' || n >= 'a' && n <= 'f') {
			return false
		}
	}
	allowed := func(value string, options ...string) bool {
		if value == "" {
			return true
		}
		for _, v := range options {
			if value == v {
				return true
			}
		}
		return false
	}
	if !allowed(s.Frame, "left", "right") {
		return false
	}
	action := func(value string) bool {
		return allowed(value, "idle", "walk", "point", "reach", "fix", "wave", "worry", "cheer", "look", "hide")
	}
	solo := s.PipLook.Edition != "" || s.PipLook.Finish != ""
	if s.TakeStart != nil || s.TakeDuration != nil || s.VoiceStart != nil {
		if s.CastStyle != "body" ||
			s.TakeDuration != nil && !(*s.TakeDuration > 0 && *s.TakeDuration <= 86400) ||
			s.TakeStart != nil && (s.TakeDuration == nil || !(*s.TakeStart >= 0 && *s.TakeStart <= 86400)) ||
			s.VoiceStart != nil && (s.TalkUntil == nil || !(*s.VoiceStart >= 0 && *s.VoiceStart <= 86400)) {
			return false
		}
	}
	if s.Backdrop != "" && (s.CastStyle != "body" || !allowed(s.Backdrop, "plain", "loft", "office")) {
		return false
	}
	if s.PipLook.Finish != "" && (s.CastStyle != "body" || s.PipModel != "maya" && s.PipModel != "leo") {
		return false
	}
	if s.NoriLook.Edition != "" || s.NoriLook.Finish != "" || !solo && s.CastStyle != "" {
		return false
	}
	pipOK := action(s.Pip)
	if solo {
		if !s.PipLook.fits(s.PipModel) || s.NoriModel != "hidden" ||
			s.Setting != "studio" && s.Setting != "illustrated" || !allowed(s.Speaker, "pip", "none") ||
			!allowed(s.Camera, "wide", "pair", "pip") || !allowed(s.Move, "still", "dolly", "pull") {
			return false
		}
		switch s.CastStyle {
		case "body":
			pipOK = allowed(s.Pip, "walk", "turn", "idle", "wave", "point", "look", "approach", "depart", "roundTrip")
		case "", "illustration": // Original prop scenes have no style marker.
			pipOK = allowed(s.Pip, "point", "reach", "idle", "look", "wave")
		default:
			return false
		}
	}
	character := func(model, mood, skin, outfit string) bool {
		return allowed(model, "robot", "maya", "leo", "hidden") &&
			allowed(mood, "auto", "happy", "calm", "concerned") &&
			allowed(skin, "deep", "warm", "light") &&
			allowed(outfit, "teal", "coral", "gold", "navy")
	}
	if s.Setting == "illustrated" {
		visible := func(model, action string) bool {
			return action != "hide" && (model == "maya" || model == "leo")
		}
		a, b := visible(s.PipModel, s.Pip), visible(s.NoriModel, s.Nori)
		if !a && !b || s.PipModel == "robot" || s.NoriModel == "robot" ||
			!allowed(s.Camera, "wide", "pair", "pip", "nori") ||
			s.Camera == "pip" && !a || s.Camera == "nori" && !b {
			return false
		}
	}
	start, end := 0., 86400.
	if s.TalkFrom != nil {
		start = *s.TalkFrom
	}
	if s.TalkUntil != nil {
		end = *s.TalkUntil
	}
	return start >= 0 && end <= 86400 && start <= end &&
		(s.Seed == nil || *s.Seed >= 0 && *s.Seed <= 65535) &&
		(s.Wind == nil || *s.Wind >= 0 && *s.Wind <= 1) &&
		(s.SpeechIntensity == nil || *s.SpeechIntensity >= 0 && *s.SpeechIntensity <= 1) &&
		(s.PipX == nil || *s.PipX >= -1.25 && *s.PipX <= 1.25) &&
		(s.PipZ == nil || *s.PipZ >= -1.25 && *s.PipZ <= 1.25) &&
		(s.NoriX == nil || *s.NoriX >= -1.25 && *s.NoriX <= 1.25) &&
		(s.NoriZ == nil || *s.NoriZ >= -1.25 && *s.NoriZ <= 1.25) &&
		(s.PipActionSpeed == nil || *s.PipActionSpeed >= .75 && *s.PipActionSpeed <= 1.5) &&
		(s.NoriActionSpeed == nil || *s.NoriActionSpeed >= .75 && *s.NoriActionSpeed <= 1.5) &&
		allowed(s.Setting, "workshop", "deck", "lantern", "coast", "studio", "illustrated") &&
		character(s.PipModel, s.PipMood, s.PipSkin, s.PipOutfit) &&
		character(s.NoriModel, s.NoriMood, s.NoriSkin, s.NoriOutfit) &&
		allowed(s.Camera, "wide", "pair", "pip", "nori", "lantern", "gears", "aerial") &&
		allowed(s.Move, "still", "dolly", "orbit", "track", "pull") &&
		allowed(s.Palette, "day", "sunset", "dusk", "night") &&
		allowed(s.Light, "off", "flicker", "ignite", "on") &&
		allowed(s.Gear, "stuck", "turning", "fall", "lift", "fallen") &&
		allowed(s.Speaker, "none", "pip", "nori", "both") && pipOK && action(s.Nori)
}
