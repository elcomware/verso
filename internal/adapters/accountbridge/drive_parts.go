package accountbridge

import (
	"encoding/json"
	"io"
	"net/http"
	"sync"
	"time"

	"github.com/elcomware/verso/internal/infrastructure/google/drive"
)

// Native webviews exchange JSON with Go. Keep each base64 envelope below
// 512 KiB. An incomplete transfer expires without writing a temporary file.
const driveChunk = 320 << 10

type driveTransfer struct {
	mu            sync.Mutex
	timer         *time.Timer
	key           string
	content       []byte
	offset, total int
	media         string
}

func (t *driveTransfer) stop() { t.mu.Lock(); defer t.mu.Unlock(); t.clear() }
func (t *driveTransfer) clear() {
	if t.timer != nil {
		t.timer.Stop()
	}
	t.timer = nil
	t.key = ""
	t.offset = 0
	t.total = 0
	t.media = ""
	t.content = nil
}
func (t *driveTransfer) arm() {
	if t.timer != nil {
		t.timer.Stop()
	}
	var timer *time.Timer
	timer = time.AfterFunc(time.Minute, func() {
		t.mu.Lock()
		defer t.mu.Unlock()
		if t.timer == timer {
			t.clear()
		}
	})
	t.timer = timer
}

type partRequest struct {
	Key, Op, ID, Name, Media, Parent string
	Offset, Total                    int
	Data                             []byte
}

func (t *driveTransfer) append(p partRequest) bool {
	if p.Offset < 0 || p.Total <= 0 || p.Total > drive.MaxBytes || len(p.Data) == 0 || len(p.Data) > driveChunk || p.Offset > p.Total-len(p.Data) {
		return false
	}
	if t.key == "" {
		if p.Offset != 0 {
			return false
		}
		t.key, t.total = p.Key, p.Total
	}
	if p.Key != t.key || p.Total != t.total || t.media != "" || p.Offset != len(t.content) {
		return false
	}
	t.content = append(t.content, p.Data...)
	return true
}
func (b *bridge) drivePart(w http.ResponseWriter, r *http.Request) {
	var p partRequest
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 500<<10))
	d.DisallowUnknownFields()
	if d.Decode(&p) != nil || d.Decode(new(any)) != io.EOF || !validID.MatchString(p.Key) {
		fail(w, 400)
		return
	}
	t := &b.active.transfer
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.key != "" && t.key != p.Key {
		fail(w, 409)
		return
	}
	switch p.Op {
	case "cancel":
		t.clear()
		reply(w, 200, map[string]bool{"ok": true})
		return
	case "upload":
		if !t.append(p) {
			fail(w, 400)
			return
		}
		if len(t.content) < t.total {
			t.arm()
			reply(w, 200, map[string]int{"offset": len(t.content)})
			return
		}
		defer t.clear()
		c, status := b.driveClient(r.Context())
		if status != 200 {
			fail(w, status)
			return
		}
		v, err := c.Upload(r.Context(), p.Parent, p.Name, p.Media, t.content)
		driveReply(w, v, err)
		return
	case "download":
		if t.key != "" || p.Offset != 0 {
			fail(w, 409)
			return
		}
		c, status := b.driveClient(r.Context())
		if status != 200 {
			fail(w, status)
			return
		}
		item, data, err := c.Download(r.Context(), p.ID)
		if err != nil {
			driveReply(w, nil, err)
			return
		}
		t.key, t.content, t.media = p.Key, data, item.Mime
	case "read":
		if t.key != p.Key || t.media == "" || p.Offset != t.offset {
			fail(w, 409)
			return
		}
	default:
		fail(w, 400)
		return
	}
	end := min(t.offset+driveChunk, len(t.content))
	reply(w, 200, map[string]any{"data": t.content[t.offset:end], "total": len(t.content), "media": t.media})
	t.offset = end
	if t.offset == len(t.content) {
		t.clear()
	} else {
		t.arm()
	}
}
