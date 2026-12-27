package media

import (
	"bytes"
	"context"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/elcomware/social-studio/internal/media/core"
)

func allowedRecording(kind, mime string) bool {
	switch kind {
	case "video":
		return mime == "video/webm" || mime == "video/mp4"
	case "audio":
		return mime == "audio/ogg" || mime == "audio/mpeg" || mime == "audio/flac" || mime == "audio/wav" || mime == "audio/x-wav"
	}
	return false
}

func recordingType(raw []byte) string {
	if bytes.HasPrefix(raw, []byte("fLaC")) {
		return "audio/flac"
	}
	t := http.DetectContentType(raw)
	if t == "audio/wave" {
		return "audio/wav"
	}
	return t
}

// Originals are fetched only when the user asks to preview. These IDs
// cannot be used for image import, or by another workspace.
func mountRecordings(client *http.Client, handle func(string, func(context.Context, *http.Request) (any, error))) {
	tickets := &refs{items: map[string]ticket{}, now: time.Now}
	handle("GET /api/media/recordings", func(ctx context.Context, r *http.Request) (any, error) {
		query := r.URL.Query()
		kind := query.Get("kind")
		page, _ := strconv.Atoi(query.Get("page"))
		q := core.Query{Text: strings.TrimSpace(query.Get("q")), Orientation: "any", License: query.Get("license"), Page: page}
		if !q.Valid() || q.License == "stock" || (kind != "audio" && kind != "video") {
			return nil, core.ErrInvalid
		}
		entries, more, err := searchCommons(ctx, provider{client: client}, q, 24, kind)
		if err != nil {
			return nil, err
		}
		list := make([]core.Item, 0, len(entries))
		for _, entry := range entries {
			if entry.Class == "by" && entry.Author == "" || q.License != "all" && q.License != entry.Class {
				continue
			}
			entry.Source = kind
			entry.ID = tickets.Remember(entry)
			list = append(list, entry.Item)
		}
		return map[string]any{"items": list, "more": more && page < 20}, nil
	})
	handle("GET /api/media/recordings/{id}", func(ctx context.Context, r *http.Request) (any, error) {
		entry, ok := tickets.Lookup(r.PathValue("id"))
		if !ok {
			return nil, core.ErrExpired
		}
		raw, err := get(ctx, client, entry.Original, entry.Source+"/*", "", 16<<20)
		if err != nil {
			return nil, err
		}
		typ := recordingType(raw)
		if !allowedRecording(entry.Source, typ) {
			return nil, core.ErrInvalid
		}
		return map[string]any{"type": typ, "data": raw}, nil
	})
}
