// Package project defines the portable studio format without storage or transport dependencies.
package project

import (
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/elcomware/verso/internal/domain/video"
)

const Version = "1.0.0-alpha.12"
const MaxBytes = 16 << 20

var (
	ErrInvalid  = errors.New("invalid project, size or schema version")
	ErrConflict = errors.New("another window saved this project first")
	ErrMissing  = errors.New("project not found")
	validID     = regexp.MustCompile("^[a-zA-Z0-9_-]{1,64}$")
)

type Copy struct {
	Label   string `json:"label"`
	Title   string `json:"title"`
	Body    string `json:"body"`
	Footer  string `json:"footer"`
	Caption string `json:"caption"`
	Alt     string `json:"alt"`
}
type Page struct {
	OutlineGroups     []OutlineGroup    `json:"outlineGroups,omitempty"`
	Frame             *Frame            `json:"frame,omitempty"`
	ChannelCaptions   ChannelCaptions   `json:"channelCaptions,omitempty"`
	CaptionFormatting CaptionFormatting `json:"captionFormatting,omitempty"`

	CopyOverrides CopyOverrides `json:"copyOverrides,omitempty"`

	Artwork        *Artwork    `json:"artwork,omitempty"`
	OwnTheme       bool        `json:"ownTheme,omitempty"`
	Edition        string      `json:"edition,omitempty"`
	CollectionName string      `json:"collectionName,omitempty"`
	Brand          *Brand      `json:"brand,omitempty"`
	Fill           string      `json:"fill,omitempty"`
	Background     *Background `json:"background,omitempty"`
	Layers         []Layer     `json:"layers,omitempty"`
	Containers     []Container `json:"containers,omitempty"`
	ID             string      `json:"id"`
	Style          int         `json:"style"`
	Light          bool        `json:"light"`
	Accent         string      `json:"accent"`
	Picture        string      `json:"picture"`
	Zoom           float64     `json:"zoom"`
	Shade          float64     `json:"shade"`
	X              float64     `json:"x"`
	Y              float64     `json:"y"`
	Size           float64     `json:"size"`
	Align          string      `json:"align"`
	Logo           string      `json:"logo"`
	Duration       float64     `json:"duration"`
	Timing         *Timing     `json:"timing,omitempty"`
	EN             Copy        `json:"en"`
	FR             Copy        `json:"fr"`
}
type Project struct {
	Mockup          *Prototype     `json:"mockup,omitempty"`
	ImageSources    []ImageSource  `json:"imageSources,omitempty"`
	OwnerRestricted bool           `json:"ownerRestricted,omitempty"`
	ContentType     string         `json:"contentType,omitempty"`
	ReviewComments  ReviewComments `json:"reviewComments,omitempty"`
	ApprovedCopy    ApprovedCopy   `json:"approvedCopy,omitempty"`
	Characters      Characters     `json:"characters,omitzero"`

	Schema            int                 `json:"schema"`
	ID                string              `json:"id"`
	Name              string              `json:"name"`
	Revision          int64               `json:"revision"`
	Updated           time.Time           `json:"updated"`
	Locale            string              `json:"locale"`
	Format            string              `json:"format"`
	Platform          string              `json:"platform,omitempty"`
	PresetVersion     *int                `json:"presetVersion,omitempty"`
	Captions          *Captions           `json:"captions,omitempty"`
	CaptionsFr        *Captions           `json:"captionsFr,omitempty"`
	CreativeMode      string              `json:"creativeMode,omitempty"`
	NarrationScript   map[string][]string `json:"narrationScript,omitempty"`
	MasterGain        *float64            `json:"masterGain,omitempty"`
	MusicDuckDb       *float64            `json:"musicDuckDb,omitempty"`
	MasterLimiter     *bool               `json:"masterLimiter,omitempty"`
	MasterLimiterMode *string             `json:"masterLimiterMode,omitempty"`
	MasterEQ          video.Equalizer     `json:"masterEq,omitzero"`
	VideoProject      bool                `json:"videoProject,omitempty"`
	Pages             []Page              `json:"pages"`
}
type Summary struct {
	ContentType string    `json:"contentType,omitempty"`
	Format      string    `json:"format,omitempty"`
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Revision    int64     `json:"revision"`
	Updated     time.Time `json:"updated"`
}

func ValidID(id string) bool { return validID.MatchString(id) }

// IsVideo checks explicit project metadata, independent of display labels.
var ownerTitle = regexp.MustCompile(`(?i)^elcomware\s+[—–-]\s+`)

func (p Project) PrivateOwner() bool { return p.OwnerRestricted || ownerTitle.MatchString(p.Name) }
func (p Project) IsVideo() bool      { return p.VideoProject || p.ContentType == "video" }

func (p Project) Validate() error {
	if !validImages(p.ImageSources) || len(p.Pages) == 0 || !validPageGroups(p.Pages, p.Schema) {
		return ErrInvalid
	}
	if p.MasterGain != nil && (p.Category() != "video" || !(*p.MasterGain >= 0 && *p.MasterGain <= 1)) {
		return ErrInvalid
	}
	if !p.MasterEQ.Valid() || p.MasterEQ != (video.Equalizer{}) && p.Category() != "video" {
		return ErrInvalid
	}
	if p.MasterLimiterMode != nil && (*p.MasterLimiterMode != "true-peak" || p.MasterLimiter == nil || !*p.MasterLimiter || p.Category() != "video") {
		return ErrInvalid
	}
	if p.MasterLimiter != nil && p.Category() != "video" {
		return ErrInvalid
	}
	if p.MusicDuckDb != nil && (p.Category() != "video" || !(*p.MusicDuckDb >= 0 && *p.MusicDuckDb <= 24)) {
		return ErrInvalid
	}
	if p.CreativeMode != "" && (p.Category() != "video" || p.CreativeMode != "video" && p.CreativeMode != "whiteboard" && p.CreativeMode != "2d" && p.CreativeMode != "3d") {
		return ErrInvalid
	}
	for locale, lines := range p.NarrationScript {
		if p.Category() != "video" || locale != "en" && locale != "fr" || len(lines) > video.MaxScenes {
			return ErrInvalid
		}
		for _, line := range lines {
			if len(line) > 10000 {
				return ErrInvalid
			}
		}
	}
	maxPages := 20
	if p.IsVideo() {
		maxPages = video.MaxScenes
	}

	if !p.CaptionsFr.valid() || !p.Captions.valid() || !ValidID(p.ID) || p.Schema != 1 && p.Schema != 2 || p.Revision < 0 || len(p.Pages) < 1 || len(p.Pages) > maxPages || len(p.Name) > 400 || strings.TrimSpace(p.Name) == "" || p.Locale != "en" && p.Locale != "fr" {
		return ErrInvalid
	}
	if p.ReviewComments != nil && (p.Schema != 2 || !p.ReviewComments.valid()) {
		return ErrInvalid
	}
	if p.ApprovedCopy != nil && (p.Schema != 2 || !p.ApprovedCopy.valid()) {
		return ErrInvalid
	}
	if p.Characters != nil && (p.Schema != 2 || !p.Characters.valid()) {
		return ErrInvalid
	}
	// Older files store only the dimensions. This preference never authorises delivery.
	switch p.Platform {
	case "", "Instagram", "Facebook", "LinkedIn", "TikTok", "YouTube", "X", "Pinterest",
		"Threads", "WhatsApp", "Bluesky", "Mastodon", "Snapchat", "Other":
	default:
		return ErrInvalid
	}
	if !p.validPrototype() || !validContentType(p.ContentType) || !validFormat(p.Format) || (p.PresetVersion != nil && *p.PresetVersion != 1) {
		return ErrInvalid
	}
	seen := map[string]bool{}
	durationTenths := 0
	sourceDigests := map[string]string{}
	for _, v := range p.Pages {
		if (v.Edition != "" && (!ValidID(v.Edition) || len(v.Edition) > 50)) || !ValidID(v.ID) || seen[v.ID] || v.Style < 0 || v.Style > 24 || v.Shade < 0 || v.Shade > 100 || v.Zoom < 50 || v.Zoom > 160 || v.X < 0 || v.X > 90 || v.Y < 0 || v.Y > 90 || v.Size < 32 || v.Size > 150 || v.Duration < 1 || v.Duration > 15 {
			return ErrInvalid
		}
		if v.Align != "left" && v.Align != "center" || v.Logo != "mark" && v.Logo != "full" && v.Logo != "none" {
			return ErrInvalid
		}
		if v.Accent != "gold" && v.Accent != "silver" && v.Accent != "bronze" {
			return ErrInvalid
		}
		if v.Picture != "" && !strings.HasPrefix(v.Picture, "data:image/jpeg;base64,") {
			return ErrInvalid
		}
		if v.CollectionName != "" && (p.Schema != 2 || !validCollectionName(v.CollectionName)) {
			return ErrInvalid
		}
		if v.ChannelCaptions != nil && (p.Schema != 2 || !v.ChannelCaptions.valid()) {
			return ErrInvalid
		}
		if v.CaptionFormatting != nil && (p.Schema != 2 || !v.CaptionFormatting.valid()) {
			return ErrInvalid
		}
		if v.CopyOverrides != nil && (p.Schema != 2 || !v.CopyOverrides.valid()) {
			return ErrInvalid
		}
		if v.Artwork != nil && (p.Schema != 2 || !v.Artwork.valid()) {
			return ErrInvalid
		}
		durationTenths += int(v.Duration * 10)
		if durationTenths > video.MaxSeconds*10 || !validTiming(v.Timing, v.Duration) || (p.Schema == 1 && v.Timing != nil) {
			return ErrInvalid
		}
		if v.Timing != nil && v.Timing.Source != nil && v.Timing.Source.SHA256 != "" {
			source := v.Timing.Source
			if prior := sourceDigests[source.Asset]; prior != "" && prior != source.SHA256 {
				return ErrInvalid
			}
			sourceDigests[source.Asset] = source.SHA256
		}
		if v.Fill != "" && !hexInk.MatchString(v.Fill) {
			return ErrInvalid
		}
		if p.Schema == 1 && (v.Fill != "" || v.Brand != nil || v.Background != nil || len(v.Layers) > 0 || v.Containers != nil || v.Style > 5) {
			return ErrInvalid
		}
		if !v.validLayers() || v.Brand != nil && !v.Brand.valid() || v.Background != nil && !v.Background.valid() {
			return ErrInvalid
		}
		seen[v.ID] = true
	}
	return nil
}

// Collection is page metadata. It never confers asset rights or a brand role.
func validCollectionName(name string) bool {
	return validAssetName(name) && strings.TrimSpace(name) == name &&
		strings.IndexFunc(name, unicode.IsControl) < 0
}
