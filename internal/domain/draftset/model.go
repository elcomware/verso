// Package draftset validates the explicit reviewed AgentV1 request. It does
// not run a generator, publish, or infer translation/approval from client data.
package draftset

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"math"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/elcomware/verso/internal/domain/articles"
	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/domain/video"
)

var ErrInvalid = errors.New("invalid reviewed draft set")
var ErrConflict = errors.New("draft set or source revision already exists")
var ErrAccess = errors.New("draft set format or allowance unavailable")
var ErrMissing = errors.New("draft set unavailable")

const MaxBytes = 32 << 20

type Brief struct {
	Topic     string   `json:"topic"`
	Audience  string   `json:"audience"`
	Facts     []string `json:"facts"`
	Goal      string   `json:"goal"`
	Tone      string   `json:"tone"`
	Lang      string   `json:"lang"`
	Action    string   `json:"action"`
	Focus     string   `json:"focus,omitempty"`
	Literal   *bool    `json:"literal,omitempty"`
	VideoMode *string  `json:"videoMode,omitempty"`
}
type Section struct {
	Title  string `json:"title"`
	Body   string `json:"body"`
	Locked *bool  `json:"locked,omitempty"`
}
type Copy struct {
	Title    string    `json:"title"`
	Sections []Section `json:"sections"`
	Caption  string    `json:"caption"`
}
type Reference struct {
	Lang string `json:"lang"`
	Text string `json:"text"`
}
type Variant struct {
	SlotID         string      `json:"slotId"`
	Kind           string      `json:"kind"`
	Locale         string      `json:"locale"`
	Copy           Copy        `json:"copy"`
	Count          int         `json:"count"`
	Budget         int         `json:"budget"`
	Seed           int         `json:"seed"`
	Source         string      `json:"source"`
	CaptionLocked  bool        `json:"captionLocked"`
	SelectedPoints []Reference `json:"selectedPoints,omitempty"`
}
type Source struct {
	ID             string         `json:"id"`
	Revision       int64          `json:"revision"`
	Language       string         `json:"language"`
	Brief          Brief          `json:"brief"`
	Title          string         `json:"title"`
	Platform       string         `json:"platform"`
	AgentSource    string         `json:"agentSource"`
	RequestedKinds []string       `json:"requestedKinds"`
	Brand          *project.Brand `json:"brand,omitempty"`
	Variants       []Variant      `json:"variants"`
}
type Output struct {
	SlotID   string            `json:"slotId"`
	Kind     string            `json:"kind"`
	ID       string            `json:"id"`
	Project  *project.Project  `json:"project,omitempty"`
	Document *articles.Article `json:"document,omitempty"`
}
type Issue struct {
	Kind    string `json:"kind"`
	Reason  string `json:"reason"`
	Message string `json:"message"`
}
type Request struct {
	ID         string   `json:"id"`
	Version    int      `json:"version"`
	Source     Source   `json:"source"`
	Outputs    []Output `json:"outputs"`
	Issues     []Issue  `json:"issues"`
	BatchReady bool     `json:"batchReady"`
}
type Slot struct {
	SlotID   string `json:"slotId"`
	Kind     string `json:"kind"`
	ID       string `json:"id"`
	Revision int64  `json:"revision"`
}
type Receipt struct {
	ID             string `json:"id"`
	SourceID       string `json:"sourceId"`
	SourceRevision int64  `json:"sourceRevision"`
	SourceDigest   string `json:"sourceDigest"`
	RequestDigest  string `json:"requestDigest"`
	Outputs        []Slot `json:"outputs"`
}

func validText(v string, max int, required bool) bool {
	if !utf8.ValidString(v) || utf8.RuneCountInString(v) > max || required && strings.TrimSpace(v) == "" {
		return false
	}
	for _, r := range v {
		if unicode.IsControl(r) && r != '\n' && r != '\t' && r != '\r' {
			return false
		}
	}
	return true
}

var kinds = []string{"post", "carousel", "infographic", "diagram", "video", "article", "book"}

func decode(data []byte, v any) bool {
	d := json.NewDecoder(bytes.NewReader(data))
	d.DisallowUnknownFields()
	return d.Decode(v) == nil && d.Decode(new(any)) == io.EOF
}
func validAgentSource(s Source) bool {
	if len(s.AgentSource) > 12000 {
		return false
	}
	var pair []json.RawMessage
	if !decode([]byte(s.AgentSource), &pair) || len(pair) != 2 {
		return false
	}
	var b Brief
	var title string
	return decode(pair[0], &b) && decode(pair[1], &title) && reflect.DeepEqual(b, s.Brief) && title == s.Title
}
func IsDocument(k string) bool { return k == "article" || k == "book" }
func (r Request) Validate(mixed bool) (Receipt, error) {
	s := r.Source
	b := s.Brief
	if b.VideoMode != nil && *b.VideoMode != "whiteboard" {
		return Receipt{}, ErrInvalid
	}
	if r.Version != 1 || !r.BatchReady || r.Issues == nil || len(r.Issues) > 0 || !project.ValidID(r.ID) || !project.ValidID(s.ID) || s.Revision < 1 || s.Revision > 9007199254740991 ||
		(s.Language != "en" && s.Language != "fr") || b.Lang != s.Language || !validText(b.Topic, 500, true) || !validText(b.Audience, 160, false) || !validText(b.Action, 220, false) || !validText(b.Focus, 32, false) || len(b.Facts) > 8 || b.Facts == nil || !slices.Contains([]string{"guide", "explain", "invite"}, b.Goal) || !slices.Contains([]string{"warm", "formal", "direct"}, b.Tone) || !validText(s.Title, 300, true) ||
		!slices.Contains([]string{"Instagram", "Facebook", "LinkedIn", "TikTok", "YouTube", "X", "Pinterest", "Threads", "WhatsApp", "Bluesky", "Mastodon", "Snapchat", "Other"}, s.Platform) || !validAgentSource(s) {
		return Receipt{}, ErrInvalid
	}
	for _, f := range b.Facts {
		if !validText(f, 220, true) {
			return Receipt{}, ErrInvalid
		}
	}
	if s.Brand != nil && !project.ValidBrandSnapshot(*s.Brand) {
		return Receipt{}, ErrInvalid
	}
	if len(s.RequestedKinds) < 1 || len(s.RequestedKinds) > 7 || len(r.Outputs) != len(s.RequestedKinds) || len(s.Variants) != len(s.RequestedKinds) {
		return Receipt{}, ErrInvalid
	}
	slot := map[string]Variant{}
	containsDoc := false
	for i, k := range s.RequestedKinds {
		v := s.Variants[i]
		if !slices.Contains(kinds, k) || slot[k].Kind != "" || v.Kind != k || v.SlotID != k || v.Locale != s.Language || v.Source != s.AgentSource || v.Count != len(v.Copy.Sections) || v.Count > 8 || v.Count < 2 && k != "post" || k == "post" && v.Count != 1 || v.Budget < 1 || v.Budget > 5000 || v.Seed < 0 || v.Seed > 1000000 || !validText(v.Copy.Title, 300, true) || v.Copy.Title != strings.TrimSpace(s.Title) || !validText(v.Copy.Caption, 4000, false) || len(v.SelectedPoints) > 8 {
			return Receipt{}, ErrInvalid
		}
		words := len(strings.Fields(v.Copy.Title))
		for _, sect := range v.Copy.Sections {
			if !validText(sect.Title, 300, true) || !validText(sect.Body, 16000, true) {
				return Receipt{}, ErrInvalid
			}
			words += len(strings.Fields(sect.Title)) + len(strings.Fields(sect.Body))
		}
		if words > v.Budget {
			return Receipt{}, ErrInvalid
		}
		for _, p := range v.SelectedPoints {
			if p.Lang != s.Language || !validText(p.Text, 220, true) || !slices.Contains(b.Facts, p.Text) {
				return Receipt{}, ErrInvalid
			}
		}
		slot[k] = v
		containsDoc = containsDoc || IsDocument(k)
	}
	if containsDoc != mixed {
		return Receipt{}, ErrAccess
	}
	out := Receipt{ID: r.ID, SourceID: s.ID, SourceRevision: s.Revision, Outputs: []Slot{}}
	seen := map[string]bool{}
	for i, o := range r.Outputs {
		if o.Kind != s.RequestedKinds[i] || o.SlotID != o.Kind || !project.ValidID(o.ID) || seen[o.ID] {
			return Receipt{}, ErrInvalid
		}
		seen[o.ID] = true
		v := slot[o.Kind]
		if IsDocument(o.Kind) {
			if o.Project != nil || o.Document == nil || !validDocument(*o.Document, o.ID, v, s.Language, s.Platform) {
				return Receipt{}, ErrInvalid
			}
		} else if o.Document != nil || o.Project == nil || !validProject(*o.Project, o.ID, v, s) {
			return Receipt{}, ErrInvalid
		}
		out.Outputs = append(out.Outputs, Slot{o.SlotID, o.Kind, o.ID, 1})
	}
	raw, e := json.Marshal(s)
	if e != nil || len(raw) > 2<<20 {
		return Receipt{}, ErrInvalid
	}
	sum := sha256.Sum256(raw)
	out.SourceDigest = hex.EncodeToString(sum[:])
	raw, e = json.Marshal(r)
	if e != nil || len(raw) > MaxBytes {
		return Receipt{}, ErrInvalid
	}
	sum = sha256.Sum256(raw)
	out.RequestDigest = hex.EncodeToString(sum[:])
	return out, nil
}
func validDocument(a articles.Article, id string, v Variant, lang, platform string) bool {
	if a.ID != id || a.Revision != 0 || a.Kind != v.Kind || a.Locale != lang || a.Status != "draft" || a.Title != v.Copy.Title || a.CMS != "manual" || a.Site != "" || a.ScheduledAt != "" || a.Receipt != "" || a.By != "" || a.Slug != "" || a.Excerpt != "" || a.ValidateDraft() != nil {
		return false
	}
	if a.Layout != nil && a.Layout.Cover != nil {
		c := a.Layout.Cover
		if c.FrontPhoto != "" {
			return false
		}
		for _, element := range c.Elements {
			if element.Kind == "photo" || element.Src != "" {
				return false
			}
		}
	}
	// Current reviewed wizard output contains only plain section text and
	// book pagebreaks. No unreviewed assets, CMS links or private metadata.
	i := 0
	for n, s := range v.Copy.Sections {
		if v.Kind == "book" && n > 0 {
			if i >= len(a.Blocks) || a.Blocks[i].Kind != "pagebreak" {
				return false
			}
			i++
		}
		for _, part := range []struct{ kind, text string }{{"h2", s.Title}, {"paragraph", s.Body}} {
			if i >= len(a.Blocks) || a.Blocks[i].Kind != part.kind || a.Blocks[i].Text != part.text || !a.Blocks[i].Rich || a.Blocks[i].Src != "" || a.Blocks[i].URL != "" || len(a.Blocks[i].Runs) > 0 {
				return false
			}
			i++
		}
	}
	if i != len(a.Blocks) {
		return false
	}
	if v.Kind == "article" {
		// The current article writer keeps social caption private. Only the
		// one selected network caption may be supplied by this entry point.
		if a.Editorial == nil || len(a.Editorial.SocialCaptions) != 1 {
			return false
		}
		network := strings.ToLower(platform)
		if network == "other" {
			network = "linkedin"
		}
		value, ok := a.Editorial.SocialCaptions[network]
		if !ok || value != v.Copy.Caption {
			return false
		}
		if a.Editorial.Author != "" || a.Editorial.Category != "" || a.Editorial.Date != "" || len(a.Editorial.Tags) > 0 || a.Editorial.Notes != "" || len(a.Editorial.Comments) > 0 {
			return false
		}
	}
	raw, e := json.Marshal(a)
	return e == nil && len(raw) <= 4<<20
}
func copyOf(p project.Page, lang string) project.Copy {
	if lang == "fr" {
		return p.FR
	}
	return p.EN
}
func textOf(l project.Layer, lang string) string {
	if lang == "fr" {
		return l.FR
	}
	return l.EN
}

// Whiteboard is one reviewed native recipe, not arbitrary animation admission.
// Keep the exact deterministic schedule paired with frontend wizard/whiteboard.ts.
var whiteboardRules = []string{"video.doodle", "motion.enabled", "motion.effect.draw_trace", "motion.writing.word_by_word", "motion.fill.instant_pop", "motion.hand", "motion.tool.marker", "motion.side.right", "motion.tone.medium", "motion.sleeve.standard"}

func whiteboardMode(b Brief) bool { return b.VideoMode != nil && *b.VideoMode == "whiteboard" }
func ptrValue[T any](value T) *T  { return &value }
func whiteboardMotion(l project.Layer, pg project.Page, body bool) *project.ObjectMotion {
	trace := ptrValue("draw_trace")
	if l.Kind == "box" && l.ID == "rule" {
		return &project.ObjectMotion{InteractionType: trace, StartTime: ptrValue(0.0), DrawDuration: ptrValue(200.0), FillMode: ptrValue("instant_pop")}
	}
	if l.Kind != "text" || (l.ID != "headline" && l.ID != "detail") {
		return nil
	}
	ms := math.Round(pg.Duration * 1000)
	heading := math.Floor(ms * 35 / 100)
	start, duration := 300.0, ms-1100
	if l.ID == "detail" {
		start = 300 + heading + 360
		duration = ms - start - 800
	} else if body {
		duration = heading
	}
	return &project.ObjectMotion{InteractionType: trace, StartTime: ptrValue(start), DrawDuration: ptrValue(duration), WriteMode: ptrValue("word_by_word"), PresenterEnabled: ptrValue(true), HandAssetID: ptrValue("marker")}
}
func validProject(p project.Project, id string, v Variant, s Source) bool {
	kind := v.Kind
	if kind == "post" {
		kind = "poster"
	}
	drawing := kind == "video" && whiteboardMode(s.Brief)
	mode, effect := "", "Rise"
	if drawing {
		mode = "whiteboard"
		effect = "None"
	}
	if p.ID != id || p.Revision != 0 || p.Schema != 2 || p.Locale != s.Language || p.Platform != s.Platform || p.Category() != kind || p.ContentType != kind || p.PrivateOwner() || p.Validate() != nil ||
		p.Mockup != nil || len(p.Characters) > 0 || len(p.ImageSources) > 0 || len(p.ReviewComments) > 0 || len(p.ApprovedCopy) > 0 || len(p.NarrationScript) > 0 || p.Captions != nil || p.CaptionsFr != nil || p.CreativeMode != mode || p.MasterGain != nil || p.MusicDuckDb != nil || p.MasterLimiter != nil || p.MasterEQ != (video.Equalizer{}) {
		return false
	}
	expected := 1
	if kind == "carousel" || kind == "video" {
		expected = v.Count + 1
	}
	if len(p.Pages) != expected || p.VideoProject != (kind == "video") {
		return false
	}
	other := "fr"
	if s.Language == "fr" {
		other = "en"
	}
	for index, pg := range p.Pages {
		if s.Brand == nil && pg.Brand != nil && pg.Brand.Logo != "" {
			return false
		}
		if index == 0 && s.Platform != "Other" {
			network := strings.ToLower(s.Platform)
			caption := pg.ChannelCaptions[s.Language][network]
			if len(pg.ChannelCaptions) != 1 || len(pg.ChannelCaptions[s.Language]) != 1 || caption == nil || *caption != v.Copy.Caption {
				return false
			}
		} else if len(pg.ChannelCaptions) != 0 {
			return false
		}
		if pg.Background != nil || pg.Artwork != nil || pg.Picture != "" || len(pg.CopyOverrides) > 0 || copyOf(pg, other) != (project.Copy{}) || len(pg.Containers) > 0 || len(pg.OutlineGroups) > 0 {
			return false
		}
		if s.Brand != nil && (pg.Brand == nil || !reflect.DeepEqual(*pg.Brand, *s.Brand)) {
			return false
		}
		body := copyOf(pg, s.Language).Body != ""
		headlines, details := 0, 0
		if drawing && (!pg.Light || pg.Duration < 4 || pg.Duration > 15 || pg.Duration != math.Trunc(pg.Duration)) {
			return false
		}
		for _, l := range pg.Layers {
			var expectedMotion *project.ObjectMotion
			if drawing {
				expectedMotion = whiteboardMotion(l, pg, body)
				if l.ID == "headline" {
					if l.Kind != "text" || l.Field != "title" || l.Hidden || l.Window != nil || l.Interaction != nil {
						return false
					}
					headlines++
				}
				if l.ID == "detail" {
					if l.Kind != "text" || l.Field != "body" || l.Hidden || l.Window != nil || l.Interaction != nil {
						return false
					}
					details++
				}
				if expectedMotion != nil && (l.Hidden || l.Window != nil || l.Interaction != nil) {
					return false
				}
			}
			// Current materializer emits text, geometric boxes/shapes, optional
			// known brand snapshot. No imported assets, motion, library or pack
			// entitlements can be smuggled into this create-only surface.
			if !slices.Contains([]string{"text", "box", "shape", "brand"}, l.Kind) || l.LibraryItem != nil || l.LibraryPack != nil || !reflect.DeepEqual(l.Motion, expectedMotion) || l.Entrance != nil || l.Photo != "" || l.Visual != nil || textOf(l, other) != "" {
				return false
			}
		}
		if drawing && (headlines != 1 || (body && details != 1) || (!body && details != 0)) {
			return false
		}
		if kind == "video" {
			t := pg.Timing
			if t == nil || t.Effect != effect || t.Phase != "In" || t.Ease != "Ease in-out" || t.Speed != 1 || t.Start != 0 || t.Brightness != 100 || t.Contrast != 100 || t.Saturation != 100 || t.Model != nil || t.Stage != nil || t.Roll || t.Wheel != (project.Wheel{}) || t.Lesson != (project.Lesson{}) || t.FPS != nil && *t.FPS != 30 || t.Source != nil || len(t.Keys) > 0 || t.Crop != nil || t.ClipGain != nil || t.Overlay != nil || t.Dissolve != 0 {
				return false
			}
		} else if pg.Timing != nil {
			return false
		}
	}
	first := copyOf(p.Pages[0], s.Language)
	if first.Title != v.Copy.Title || first.Caption != v.Copy.Caption {
		return false
	}
	switch kind {
	case "poster":
		if first.Label != v.Copy.Sections[0].Title || first.Body != v.Copy.Sections[0].Body {
			return false
		}
	case "carousel", "video":
		for i, a := range v.Copy.Sections {
			c := copyOf(p.Pages[i+1], s.Language)
			if c.Title != a.Title || c.Body != a.Body {
				return false
			}
		}
	case "infographic", "diagram":
		for i, a := range v.Copy.Sections {
			matches := 0
			for _, l := range p.Pages[0].Layers {
				if l.Kind == "text" && l.ID == "step-"+strconv.Itoa(i+1) && textOf(l, s.Language) == a.Title {
					matches++
				}
				if l.Kind == "text" && l.ID == "note-"+strconv.Itoa(i+1) && textOf(l, s.Language) == a.Body {
					matches++
				}
			}
			if matches != 2 {
				return false
			}
		}
	}
	raw, e := json.Marshal(p)
	return e == nil && len(raw) <= project.MaxBytes
}
func (r Request) CheckRules(rules plans.Rules, articlesEnabled, videoEnabled bool) error {
	if !rules.Enabled("wizard") || rules["projects"] <= 0 {
		return ErrAccess
	}
	for _, o := range r.Outputs {
		if o.Document != nil {
			key := "articles"
			if o.Kind == "book" {
				key = "books"
			}
			if !articlesEnabled || !rules.Enabled(key) {
				return ErrAccess
			}
		} else {
			p := o.Project
			if o.Kind == "video" {
				if !videoEnabled || !rules.Enabled("video") || len(p.Pages) > rules["video.scenes"] {
					return ErrAccess
				}
				if whiteboardMode(r.Source.Brief) {
					for _, rule := range whiteboardRules {
						if !rules.Enabled(rule) {
							return ErrAccess
						}
					}
				} else if !rules.Enabled("motion.scene.rise") || !rules.Enabled("motion.phase.in") || !rules.Enabled("motion.curve.ease_in_out") {
					return ErrAccess
				}
			} else if !rules.Enabled("create."+p.Category()) || len(p.Pages) > rules["pages"] {
				return ErrAccess
			}
		}
	}
	return nil
}
