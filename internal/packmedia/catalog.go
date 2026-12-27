// Package packmedia manages optional originals in one Studio profile. The
// existing editor templates are independent and stay in the base product.
package packmedia

import (
	"bytes"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"image/jpeg"
	"io"
	"os"
	"path/filepath"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/elcomware/social-studio/internal/plans"
	"github.com/elcomware/social-studio/internal/project"
)

const (
	partSize    = 256 << 10
	maxManifest = 1 << 20
	maxItem     = 48 << 20
	maxPreview  = 384 << 10
)

type item struct {
	Category   string   `json:"category,omitempty"`
	CategoryFr string   `json:"categoryFr,omitempty"`
	Tags       []string `json:"tags,omitempty"`
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	French     string   `json:"french"`
	Mime       string   `json:"mime"`
	Bytes      int64    `json:"bytes"`
	Digest     string   `json:"digest"`
	Preview    string   `json:"preview"`
	Requires   []string `json:"requires,omitempty"`
}
type manifest struct {
	// The signed catalogue can require the exact annual purchase.
	PurchaseOnly bool `json:"purchaseOnly,omitempty"`

	Category   string   `json:"category,omitempty"`
	CategoryFr string   `json:"categoryFr,omitempty"`
	Tags       []string `json:"tags,omitempty"`
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	French     string   `json:"french"`
	Version    int      `json:"version"`
	Rule       string   `json:"rule"`
	Rights     string   `json:"rights"`
	RightsFr   string   `json:"rightsFr"`
	// The supported editor deliberately embeds copies in local projects and
	// their backups. Never accept a release that prohibits those copies.
	MinEditor          int    `json:"minEditor"`
	AllowDelivery      bool   `json:"allowDelivery"`
	AllowEditing       bool   `json:"allowEditing"`
	AllowExports       bool   `json:"allowExports"`
	AllowProjectCopies bool   `json:"allowProjectCopies"`
	PreviewCleared     bool   `json:"previewCleared"`
	Items              []item `json:"items"`
}
type release struct {
	manifest
	revision string
	read     func(item, bool, int64, int64) ([]byte, error)
}

func hash(data []byte) string { h := sha256.Sum256(data); return hex.EncodeToString(h[:]) }
func digest(s string) bool {
	b, e := hex.DecodeString(s)
	return e == nil && len(b) == 32 && s == strings.ToLower(s)
}
func text(s string, n int) bool { return strings.TrimSpace(s) != "" && len(s) <= n }

var errInvalid = errors.New("invalid pack release")

// Categories and multilingual search tags are display metadata only. They
// never identify a collection, its access rule, or the original media bytes.
func validDiscovery(category, french string, tags []string) bool {
	label := func(value string, limit int) bool {
		if len(value) == 0 || len(value) > limit || !utf8.ValidString(value) || strings.TrimSpace(value) != value {
			return false
		}
		for _, r := range value {
			if !unicode.IsPrint(r) || r == unicode.ReplacementChar {
				return false
			}
		}
		return true
	}
	if category != "" && !label(category, 80) || french != "" && (category == "" || !label(french, 100)) || len(tags) > 16 {
		return false
	}
	seen := map[string]bool{}
	for _, tag := range tags {
		key := strings.ToLower(tag)
		if !label(tag, 48) || seen[key] {
			return false
		}
		seen[key] = true
	}
	return true
}

func (m manifest) valid() bool {
	if !validDiscovery(m.Category, m.CategoryFr, m.Tags) {
		return false
	}
	if !project.ValidID(m.ID) || !text(m.Name, 90) || !text(m.French, 120) || m.Version < 1 || m.Version > 1000000 ||
		!strings.HasPrefix(m.Rule, "pack.") || !text(m.Rights, 600) || !text(m.RightsFr, 600) || m.MinEditor != 1 || !m.AllowDelivery || !m.AllowEditing || !m.AllowExports || !m.AllowProjectCopies || !m.PreviewCleared || len(m.Items) == 0 || len(m.Items) > 250 {
		return false
	}
	if _, ok := plans.Default().Matrix[plans.Free][m.Rule]; !ok {
		return false
	}
	seen := map[string]bool{}
	blobs := map[string]bool{}
	for _, a := range m.Items {
		if !validDiscovery(a.Category, a.CategoryFr, a.Tags) || !project.ValidID(a.ID) || !text(a.Name, 120) || !text(a.French, 150) || seen[a.ID] || blobs[a.Digest] || a.Bytes < 1 || a.Bytes > maxItem || !digest(a.Digest) || !digest(a.Preview) || a.Preview == a.Digest {
			return false
		}
		switch a.Mime {
		case "image/jpeg":
			if a.Bytes > 6<<20 {
				return false
			}
		case "video/mp4", "audio/wav":
		default:
			return false
		}
		// Require a topological order. Forward references and cycles are invalid.
		for _, id := range a.Requires {
			if !seen[id] {
				return false
			}
		}
		seen[a.ID], blobs[a.Digest] = true, true
	}
	for _, a := range m.Items {
		if blobs[a.Preview] {
			return false
		}
	}
	return true
}
func validData(mime string, b []byte, preview bool) bool {
	switch mime {
	case "image/jpeg":
		cfg, err := jpeg.DecodeConfig(bytes.NewReader(b))
		if err != nil || cfg.Width > 8192 || cfg.Height > 8192 || cfg.Width*cfg.Height > 16_000_000 || preview && (cfg.Width > 1024 || cfg.Height > 1024) {
			return false
		}
		_, err = jpeg.Decode(bytes.NewReader(b))
		return err == nil
	case "video/mp4":
		return len(b) > 16 && string(b[4:8]) == "ftyp"
	case "audio/wav":
		return len(b) >= 44 && string(b[:4]) == "RIFF" && string(b[8:12]) == "WAVE"
	}
	return false
}

// Input is a read-only, operator-provisioned catalogue outside the executable.
// Its verification key is never read from the catalogue. All filenames other
// than the two fixed metadata paths are lower-case SHA-256 values.
func load(dir string, key ed25519.PublicKey) (*release, error) {
	if !filepath.IsAbs(dir) || len(key) != ed25519.PublicKeySize {
		return nil, errInvalid
	}
	read := func(name string, off, limit int64) ([]byte, error) {
		root, err := os.OpenRoot(dir)
		if err != nil {
			return nil, err
		}
		defer root.Close()
		file, err := root.Open(name)
		if err != nil {
			return nil, err
		}
		defer file.Close()
		st, err := file.Stat()
		if err != nil || !st.Mode().IsRegular() || off < 0 || off > st.Size() {
			return nil, errInvalid
		}
		if (name == "manifest.json" || name == "manifest.sig") && st.Size() > limit {
			return nil, errInvalid
		}
		return io.ReadAll(io.NewSectionReader(file, off, limit))
	}
	raw, err := read("manifest.json", 0, maxManifest)
	if err != nil {
		return nil, err
	}
	sig, err := read("manifest.sig", 0, ed25519.SignatureSize)
	if err != nil || !ed25519.Verify(key, raw, sig) {
		return nil, errInvalid
	}
	var m manifest
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if dec.Decode(&m) != nil || dec.Decode(new(any)) != io.EOF || !m.valid() || m.ID == "studio-paper" {
		return nil, errInvalid
	}
	pack := &release{manifest: m, revision: hash(raw)}
	pack.read = func(a item, preview bool, off, n int64) ([]byte, error) {
		if preview {
			return read(a.Preview, 0, maxPreview+1)
		}
		return read(a.Digest, off, n)
	}
	for _, a := range m.Items {
		b, err := pack.read(a, true, 0, 0)
		if err != nil || len(b) > maxPreview || hash(b) != a.Preview || !validData(a.Mime, b, true) {
			return nil, errInvalid
		}
	}
	return pack, nil
}
func optionalReleases() ([]*release, bool) {
	dir := strings.TrimSpace(os.Getenv("STUDIO_PACK_DIRECTORY"))
	if dir == "" {
		return nil, false
	}
	key, err := base64.StdEncoding.DecodeString(os.Getenv("STUDIO_PACK_VERIFY_KEY"))
	if err != nil || !filepath.IsAbs(dir) {
		return nil, true
	}
	entries, err := os.ReadDir(dir)
	if err != nil || len(entries) > 40 {
		return nil, true
	}
	var packs []*release
	seen := map[string]bool{}
	failed := false
	for _, e := range entries {
		if !e.IsDir() || !project.ValidID(e.Name()) {
			continue
		}
		p, err := load(filepath.Join(dir, e.Name()), key)
		if err != nil || seen[p.ID] || p.ID != e.Name() {
			failed = true
			continue
		}
		seen[p.ID] = true
		packs = append(packs, p)
	}
	return packs, failed
}
