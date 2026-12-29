package accountbridge

import (
	"bytes"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/google/nativegoogle"
)

func TestDeviceDriveBundleTypes(t *testing.T) {
	cfg := localTestConfig(t, t.TempDir())
	cfg.Build = plans.Build{"sync.google": {plans.Free}}
	id := nativegoogle.Identity{Subject: "private-subject-123", Email: "member@example.org"}
	device := launchDevice(t, cfg, func(bool) (string, consent, error) {
		return accountURLFixture, &pendingGoogle{verified: id, done: true}, nil
	})
	device.login()
	id.AccessToken = "access-token-value"
	id.ExpiresAt = time.Now().Add(time.Hour)
	device.call("POST", "account/google/start", `{"mode":"drive"}`, 200)
	device.call("POST", "account/google/finish", "{}", 200)
	// Stop at the first provider request. Only complete, validated uploads
	// should reach it. No bytes are written to external storage.
	mock := &deniedDrive{}
	old := http.DefaultTransport
	http.DefaultTransport = mock
	defer func() { http.DefaultTransport = old }()
	send := func(p partRequest, status int) string {
		t.Helper()
		body, err := json.Marshal(p)
		if err != nil {
			t.Fatal(err)
		}
		return device.call("POST", "drive/part", string(body), status)
	}
	const doc = `{"project":{"id":"draft","name":"Demo","revision":1,"schema":2,"locale":"en","format":"square","pages":[{"id":"one","zoom":100,"size":60,"duration":4,"align":"center","logo":"none","accent":"gold"}]},"media":{"version":1,"clips":[],"tracks":[]},"parts":{}}`
	const key = "1234567890abcdef1234567890abcdef"
	for media, payload := range map[string][]byte{
		"application/vnd.verso.project+json": []byte(doc),
		"application/vnd.verso.media":        append([]byte("VERSO-MEDIA-1\n"), make([]byte, driveChunk)...),
	} {
		n := mock.calls
		for off := 0; off < len(payload); off += driveChunk {
			end := min(off+driveChunk, len(payload))
			status := 200
			if end == len(payload) {
				status = 403
			}
			send(partRequest{Key: key, Op: "upload", Name: "data", Media: media, Offset: off, Total: len(payload), Data: payload[off:end]}, status)
		}
		if mock.calls != n+1 {
			t.Fatal("assembled payload did not reach Drive")
		}
		send(partRequest{Key: key, Op: "upload", Name: "data", Media: media, Total: 1, Data: []byte("x")}, 400)
		if mock.calls != n+1 {
			t.Fatal("invalid upload reached Drive")
		}

		// Exercise reads after a verified download has populated the native buffer.
		transfer := &device.h.(*bridge).active.transfer
		transfer.key, transfer.content, transfer.media = key, payload, media
		var restored []byte
		for len(restored) < len(payload) {
			reply := send(partRequest{Key: key, Op: "read", Offset: len(restored)}, 200)
			var piece partRequest
			if json.Unmarshal([]byte(reply), &piece) != nil || piece.Media != media || piece.Total != len(payload) || len(piece.Data) == 0 {
				t.Fatal("native buffer lost the media type or size")
			}
			restored = append(restored, piece.Data...)
		}
		if !bytes.Equal(restored, payload) || transfer.key != "" {
			t.Fatal("invalid native transfer")
		}
	}
}
