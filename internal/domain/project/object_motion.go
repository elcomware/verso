package project

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"math"
	"slices"
)

// ObjectMotion is optional on every layer. Times are in milliseconds and
// explicit false or zero values must survive a portable project round trip.
type PoseKey struct {
	MS      float64 `json:"ms"`
	X       float64 `json:"x"`
	Y       float64 `json:"y"`
	Angle   float64 `json:"angle"`
	Scale   float64 `json:"scale"`
	Opacity float64 `json:"opacity"`
}
type ObjectMotion struct {
	Poses                    []PoseKey `json:"poses,omitempty"`
	StartTime                *float64  `json:"startTime,omitempty"`
	ClipOffset               *float64  `json:"clipOffset,omitempty"`
	AfterPrevious            *bool     `json:"afterPrevious,omitempty"`
	DrawDuration             *float64  `json:"drawDuration,omitempty"`
	PauseAfter               *float64  `json:"pauseAfter,omitempty"`
	VoiceoverAnchorID        *int      `json:"voiceoverAnchorId,omitempty"`
	EasingCurve              *string   `json:"easingCurve,omitempty"`
	ExitEffect               *string   `json:"exitEffect,omitempty"`
	ExitDuration             *float64  `json:"exitDuration,omitempty"`
	ExitStart                *float64  `json:"exitStart,omitempty"`
	InteractionType          *string   `json:"interactionType,omitempty"`
	PresenterEnabled         *bool     `json:"presenterEnabled,omitempty"`
	HandAssetID              *string   `json:"handAssetId,omitempty"`
	ShortCuff                *bool     `json:"shortCuff,omitempty"`
	HandSide                 *string   `json:"handSide,omitempty"`
	HandSize                 *float64  `json:"handSize,omitempty"`
	SkinTone                 *string   `json:"skinTone,omitempty"`
	ToolTipX                 *float64  `json:"toolTipX,omitempty"`
	ToolTipY                 *float64  `json:"toolTipY,omitempty"`
	EntryDirection           *string   `json:"entryDirection,omitempty"`
	ExitDirection            *string   `json:"exitDirection,omitempty"`
	HandJitter               *float64  `json:"handJitter,omitempty"`
	JitterHz                 *float64  `json:"jitterHz,omitempty"`
	CameraAction             *string   `json:"cameraAction,omitempty"`
	CameraTransitionDuration *float64  `json:"cameraTransitionDuration,omitempty"`
	CameraPadding            *float64  `json:"cameraPadding,omitempty"`
	AnchorX                  *float64  `json:"anchorX,omitempty"`
	AnchorY                  *float64  `json:"anchorY,omitempty"`
	ScaleX                   *float64  `json:"scaleX,omitempty"`
	ScaleY                   *float64  `json:"scaleY,omitempty"`
	Paths                    []string  `json:"paths,omitempty"`
	GlyphPaths               []string  `json:"glyphPaths,omitempty"`
	StrokeOrder              []int     `json:"strokeOrder,omitzero"`
	ReversePaths             []int     `json:"reversePaths,omitzero"`
	StrokeWidth              *float64  `json:"strokeWidth,omitempty"`
	StrokeColor              *string   `json:"strokeColor,omitempty"`
	LineCap                  *string   `json:"lineCap,omitempty"`
	LineJoin                 *string   `json:"lineJoin,omitempty"`
	DashArray                []float64 `json:"dashArray,omitempty"`
	PenLiftThreshold         *float64  `json:"penLiftThreshold,omitempty"`
	FillMode                 *string   `json:"fillMode,omitempty"`
	FillDelay                *float64  `json:"fillDelay,omitempty"`
	FillDuration             *float64  `json:"fillDuration,omitempty"`
	RevealMaskPath           *string   `json:"revealMaskPath,omitempty"`
	RevealBrushWidth         *float64  `json:"revealBrushWidth,omitempty"`
	WriteMode                *string   `json:"writeMode,omitempty"`
}

// Keep the contract closed even when a project importer uses json.Unmarshal.
func (m *ObjectMotion) UnmarshalJSON(data []byte) error {
	// A null input inside []int would otherwise silently become path 0.
	if bytes.Contains(data, []byte("null")) {
		tokens := json.NewDecoder(bytes.NewReader(data))
		for {
			value, err := tokens.Token()
			if err == io.EOF {
				break
			}
			if err != nil {
				return err
			}
			if value == nil {
				return errors.New("null motion property")
			}
		}
	}
	type plain ObjectMotion
	var decoded plain
	d := json.NewDecoder(bytes.NewReader(data))
	d.DisallowUnknownFields()
	if err := d.Decode(&decoded); err != nil {
		return err
	}
	*m = ObjectMotion(decoded)
	return nil
}

const maxMotionPaths = 256

func validPathIndices(indices []int, count int) bool {
	if indices == nil {
		return true
	}
	if len(indices) > count {
		return false
	}
	var seen [maxMotionPaths]bool
	for _, index := range indices {
		if index < 0 || index >= count || seen[index] {
			return false
		}
		seen[index] = true
	}
	return true
}

func (m *ObjectMotion) valid(kind string) bool {
	if m.Poses != nil && (len(m.Poses) == 0 || len(m.Poses) > 128) {
		return false
	}
	for i, k := range m.Poses {
		if k.MS < 0 || k.MS > 300000 || (i > 0 && m.Poses[i-1].MS >= k.MS) || math.Abs(k.X) > 200 || math.Abs(k.Y) > 200 || math.Abs(k.Angle) > 720 || k.Scale < .05 || k.Scale > 8 || k.Opacity < 0 || k.Opacity > 1 {
			return false
		}
	}
	oneOf := func(p *string, options ...string) bool { return p == nil || slices.Contains(options, *p) }
	direction := func(v *string) bool { return oneOf(v, "bottom_right", "bottom_left", "top", "right", "left", "bottom") }
	scale := func(v *float64) bool { return v == nil || (math.Abs(*v) >= .01 && math.Abs(*v) <= 8) }
	if !bound(m.StartTime, 0, 300000) || !bound(m.ClipOffset, 0, 300000) || !bound(m.DrawDuration, 50, 60000) ||
		!bound(m.PauseAfter, 0, 60000) || (m.VoiceoverAnchorID != nil && (*m.VoiceoverAnchorID < 1 || *m.VoiceoverAnchorID > 500)) ||
		!oneOf(m.EasingCurve, "linear", "easeInOutQuad") ||
		!oneOf(m.ExitEffect, "none", "hand_erase", "fade_out", "slide_out", "wipe_left") ||
		!bound(m.ExitDuration, 50, 60000) || !bound(m.ExitStart, 0, 300000) ||
		!oneOf(m.InteractionType, "draw_trace", "scribble_reveal", "hand_slide_in", "hand_place", "show", "fade", "rise", "slide", "pop") {
		return false
	}
	if !oneOf(m.HandAssetID, "marker", "chalk", "stylus", "hand", "pen") || !oneOf(m.SkinTone, "light", "medium", "dark") ||
		!oneOf(m.HandSide, "left", "right") || !bound(m.HandSize, 60, 140) ||
		!bound(m.ToolTipX, -500, 500) || !bound(m.ToolTipY, -500, 500) || !direction(m.EntryDirection) || !direction(m.ExitDirection) ||
		!bound(m.HandJitter, 0, 10) || !bound(m.JitterHz, 0, 20) ||
		!oneOf(m.CameraAction, "hold", "pan_to_object", "zoom_to_fit", "zoom_out_scene") ||
		!bound(m.CameraTransitionDuration, 0, 60000) || !bound(m.CameraPadding, 0, 500) ||
		!bound(m.AnchorX, 0, 1) || !bound(m.AnchorY, 0, 1) || !scale(m.ScaleX) || !scale(m.ScaleY) {
		return false
	}
	if !bound(m.StrokeWidth, .1, 100) || (m.StrokeColor != nil && !hexInk.MatchString(*m.StrokeColor)) ||
		!oneOf(m.LineCap, "round", "butt", "square") || !oneOf(m.LineJoin, "round", "bevel", "miter") ||
		!bound(m.PenLiftThreshold, 0, 500) || !oneOf(m.FillMode, "none", "instant_pop", "fade_in", "hand_scribble") ||
		!bound(m.FillDelay, 0, 60000) || !bound(m.FillDuration, 0, 60000) || !bound(m.RevealBrushWidth, 1, 1500) ||
		!oneOf(m.WriteMode, "character_by_character", "word_by_word", "line_wipe") {
		return false
	}
	if m.DashArray != nil && (len(m.DashArray) == 0 || len(m.DashArray) > 32) {
		return false
	}
	for _, n := range m.DashArray {
		if !(n > 0 && n <= 500) {
			return false
		}
	}
	if len(m.Paths)+len(m.GlyphPaths) > maxMotionPaths {
		return false
	}
	size := 0
	if m.RevealMaskPath != nil {
		if !validMotionPath(*m.RevealMaskPath) {
			return false
		}
		size = len(*m.RevealMaskPath)
	}
	for _, paths := range [][]string{m.Paths, m.GlyphPaths} {
		if paths != nil && len(paths) == 0 {
			return false
		}
		for _, path := range paths {
			size += len(path)
			if size > 65536 || !validMotionPath(path) {
				return false
			}
		}
	}
	count := len(m.Paths)
	if m.GlyphPaths != nil && (kind == "text" || count == 0) {
		count = len(m.GlyphPaths)
	}
	if count == 0 {
		count = maxMotionPaths
	}
	return validPathIndices(m.StrokeOrder, count) && validPathIndices(m.ReversePaths, count)
}
