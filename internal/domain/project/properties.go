package project

import "slices"

// Values are relative to the text frame's width. Keep all sides, even zero.
type TextPadding struct {
	Top    *float64 `json:"top"`
	Right  *float64 `json:"right"`
	Bottom *float64 `json:"bottom"`
	Left   *float64 `json:"left"`
}

// Resize limits are fractions of the current page, independent of export resolution.
type ResizeLimits struct {
	MinW *float64 `json:"minW,omitempty"`
	MaxW *float64 `json:"maxW,omitempty"`
	MinH *float64 `json:"minH,omitempty"`
	MaxH *float64 `json:"maxH,omitempty"`
}

func validLimits(low, high *float64, min float64) bool {
	return bound(low, min, 1) && bound(high, min, 1) && (low == nil || high == nil || *low <= *high)
}

// Optional fields retain explicit zero values and the unstyled legacy defaults.
type LayerProperties struct {
	Motion           *ObjectMotion `json:"motion,omitempty"`
	Limits           *ResizeLimits `json:"limits,omitempty"`
	Padding          *TextPadding  `json:"padding,omitempty"`
	StrokeEdges      *int          `json:"strokeEdges,omitempty"`
	StrokeStyle      *string       `json:"strokeStyle,omitempty"`
	LineStart        *string       `json:"lineStart,omitempty"`
	LineEnd          *string       `json:"lineEnd,omitempty"`
	GradientInk      *string       `json:"gradientInk,omitempty"`
	GradientAngle    *float64      `json:"gradientAngle,omitempty"`
	Texture          *string       `json:"texture,omitempty"`
	TextureInk       *string       `json:"textureInk,omitempty"`
	TextureOpacity   *float64      `json:"textureOpacity,omitempty"`
	Shadow           *string       `json:"shadow,omitempty"`
	ShadowX          *float64      `json:"shadowX,omitempty"`
	ShadowY          *float64      `json:"shadowY,omitempty"`
	ShadowBlur       *float64      `json:"shadowBlur,omitempty"`
	ShadowOpacity    *float64      `json:"shadowOpacity,omitempty"`
	ShadowInk        *string       `json:"shadowInk,omitempty"`
	BlendMode        *string       `json:"blendMode,omitempty"`
	Entrance         *string       `json:"entrance,omitempty"`
	EntranceDelay    *float64      `json:"entranceDelay,omitempty"`
	EntranceDuration *float64      `json:"entranceDuration,omitempty"`
	TextOutlineWidth *float64      `json:"textOutlineWidth,omitempty"`
	TextOutlineInk   *string       `json:"textOutlineInk,omitempty"`
	FrameWidth       *float64      `json:"frameWidth,omitempty"`
	FrameInk         *string       `json:"frameInk,omitempty"`
	FrameRadius      *float64      `json:"frameRadius,omitempty"`
	FrameStyle       *string       `json:"frameStyle,omitempty"`
	FrameEdges       *int          `json:"frameEdges,omitempty"`
	FramePaper       *string       `json:"framePaper,omitempty"`
	LockRatio        *bool         `json:"lockRatio,omitempty"`
	MirrorX          *bool         `json:"mirrorX,omitempty"`
	MirrorY          *bool         `json:"mirrorY,omitempty"`
}

func (l Layer) validProperties() bool {
	if l.Motion != nil && !l.Motion.valid(l.Kind) {
		return false
	}
	if r := l.Limits; r != nil {
		if (r.MinW == nil && r.MaxW == nil && r.MinH == nil && r.MaxH == nil) || !validLimits(r.MinW, r.MaxW, .01) || !validLimits(r.MinH, r.MaxH, .001) {
			return false
		}
	}
	if p := l.Padding; p != nil {
		if l.Kind != "text" {
			return false
		}
		for _, n := range []*float64{p.Top, p.Right, p.Bottom, p.Left} {
			if n == nil || !bound(n, 0, .4) {
				return false
			}
		}
	}
	if l.StrokeEdges != nil && !(*l.StrokeEdges >= 1 && *l.StrokeEdges <= 15) {
		return false
	}
	if (l.Kind != "box" && l.Kind != "ellipse") && (l.StrokeEdges != nil) {
		return false
	}
	if l.StrokeStyle != nil && !(slices.Contains([]string{"solid", "dashed", "dotted"}, *l.StrokeStyle)) {
		return false
	}
	if (l.Kind != "line" && l.Kind != "box" && l.Kind != "ellipse") && (l.StrokeStyle != nil) {
		return false
	}
	if l.LineStart != nil && !(slices.Contains([]string{"flat", "round", "arrow", "dot"}, *l.LineStart)) {
		return false
	}
	if l.LineEnd != nil && !(slices.Contains([]string{"flat", "round", "arrow", "dot"}, *l.LineEnd)) {
		return false
	}
	if (l.Kind != "line") && (l.LineStart != nil || l.LineEnd != nil) {
		return false
	}
	if l.GradientInk != nil && !(hexInk.MatchString(*l.GradientInk)) {
		return false
	}
	if l.GradientAngle != nil && !(bound(l.GradientAngle, -180, 180)) {
		return false
	}
	if l.Texture != nil && !(slices.Contains([]string{"dots", "grid", "lines", "diagonal", "cross"}, *l.Texture)) {
		return false
	}
	if l.TextureInk != nil && !(hexInk.MatchString(*l.TextureInk)) {
		return false
	}
	if l.TextureOpacity != nil && !(bound(l.TextureOpacity, 0, 1)) {
		return false
	}
	if (l.Kind != "box" && l.Kind != "ellipse" || l.Decoration != nil || l.PhotoShade || l.ID == "wash") && (l.GradientInk != nil || l.GradientAngle != nil || l.Texture != nil || l.TextureInk != nil || l.TextureOpacity != nil) {
		return false
	}
	if l.Shadow != nil && !(slices.Contains([]string{"small", "medium", "large", "custom"}, *l.Shadow)) {
		return false
	}
	if l.ShadowX != nil && !(bound(l.ShadowX, -150, 150)) {
		return false
	}
	if l.ShadowY != nil && !(bound(l.ShadowY, -150, 150)) {
		return false
	}
	if l.ShadowBlur != nil && !(bound(l.ShadowBlur, 0, 100)) {
		return false
	}
	if l.ShadowOpacity != nil && !(bound(l.ShadowOpacity, 0, 1)) {
		return false
	}
	if l.ShadowInk != nil && !(hexInk.MatchString(*l.ShadowInk)) {
		return false
	}
	if l.BlendMode != nil && !(slices.Contains([]string{"multiply", "screen", "overlay", "darken", "lighten", "soft-light", "difference"}, *l.BlendMode)) {
		return false
	}
	if l.Entrance != nil && !(slices.Contains([]string{"fade", "rise", "slide", "pop"}, *l.Entrance)) {
		return false
	}
	if l.EntranceDelay != nil && !(bound(l.EntranceDelay, 0, 60000)) {
		return false
	}
	if l.EntranceDuration != nil && !(bound(l.EntranceDuration, 50, 10000)) {
		return false
	}
	if l.Kind != "text" && (l.TextOutlineWidth != nil || l.TextOutlineInk != nil) {
		return false
	}
	if !bound(l.TextOutlineWidth, 0, 30) || (l.TextOutlineInk != nil && !hexInk.MatchString(*l.TextOutlineInk)) {
		return false
	}
	if l.FrameWidth != nil && !(bound(l.FrameWidth, 0, 50)) {
		return false
	}
	if l.FrameInk != nil && !(hexInk.MatchString(*l.FrameInk)) {
		return false
	}
	if l.FrameRadius != nil && !(bound(l.FrameRadius, 0, 50)) {
		return false
	}
	if l.FrameStyle != nil && !(slices.Contains([]string{"solid", "dashed", "dotted"}, *l.FrameStyle)) {
		return false
	}
	if l.FrameEdges != nil && !(*l.FrameEdges >= 1 && *l.FrameEdges <= 15) {
		return false
	}
	if (l.Kind != "text" && l.Kind != "brand" && l.Kind != "image" && l.Kind != "element") && (l.FrameWidth != nil || l.FrameInk != nil || l.FrameRadius != nil || l.FrameStyle != nil || l.FrameEdges != nil) {
		return false
	}
	if l.FramePaper != nil && !(hexInk.MatchString(*l.FramePaper)) {
		return false
	}
	if (l.Kind != "brand" && l.Kind != "image") && (l.FramePaper != nil) {
		return false
	}
	if (l.Kind != "image" && l.Kind != "element" && l.Kind != "line" && l.Kind != "box" && l.Kind != "ellipse") && (l.LockRatio != nil) {
		return false
	}
	if (l.Kind != "brand" && l.Kind != "element" && l.Kind != "line" && l.Kind != "box" && l.Kind != "ellipse") && (l.MirrorX != nil || l.MirrorY != nil) {
		return false
	}
	return true
}
