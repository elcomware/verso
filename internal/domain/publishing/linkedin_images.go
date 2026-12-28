package publishing

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"image"
	"slices"
	"unicode/utf8"
)

const linkedinSetMaxBytes = 32 << 20

// Frame hashes preserve order without embedding the media in the evidence.
func LinkedInClaim(s Snapshot) string {
	raw, _ := json.Marshal([]any{"linkedin-images-v1", s.ID, s.Project, s.Channel, s.Account, s.Auto, s.Review, s.ScheduledAt.UnixMilli()})
	digest := sha256.Sum256(raw)
	return hex.EncodeToString(digest[:])
}

func LinkedInSetProof(claim, caption, alt string, frames []ImageFrame) string {
	h := sha256.New()
	enc := json.NewEncoder(h)
	_ = enc.Encode([]string{claim, caption, alt})
	for _, frame := range frames {
		_ = enc.Encode([]any{frame.Kind, frame.Alt, sha256.Sum256(frame.Data)})
	}
	return hex.EncodeToString(h.Sum(nil))
}

// Check all files before the first registration. Store the pixel counts so a
// lower grant can be enforced between uploads without decoding every file again.
func FreezeLinkedInFrames(frames []ImageFrame) ([]ImageFrame, []int, error) {
	if len(frames) < 2 || len(frames) > 20 {
		return nil, nil, ErrMedia
	}
	total := 0
	for _, f := range frames {
		if len(f.Data) > MaxImage || len(f.Alt) > 8000 || !utf8.ValidString(f.Alt) || utf8.RuneCountInString(f.Alt) > 4086 ||
			(f.Kind != "image/jpeg" && f.Kind != "image/png") {
			return nil, nil, ErrMedia
		}
		total += len(f.Data)
		if total > linkedinSetMaxBytes {
			return nil, nil, ErrMedia
		}
	}
	out := slices.Clone(frames)
	pixels := make([]int, len(out))
	for i, f := range out {
		data := bytes.Clone(f.Data)
		cfg, kind, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil || "image/"+kind != f.Kind || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 8192 || cfg.Height > 8192 || cfg.Width*cfg.Height > 16_000_000 {
			return nil, nil, ErrMedia
		}
		if _, _, err = image.Decode(bytes.NewReader(data)); err != nil {
			return nil, nil, ErrMedia
		}
		out[i].Data = data
		pixels[i] = cfg.Width * cfg.Height
	}
	return out, pixels, nil
}
