package generation

import (
	"bytes"
	"crypto/rand"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"
)

// The acceptance host has no public download or provider access. Install a
// tiny, checksum-pinned local adapter for the Flite speech engine in FFmpeg.
// This exercises the production installer, speech process, WAV validator and
// render handlers. It does not measure Piper/Kokoro distribution or quality.
const fliteAdapter = `#!/bin/sh
set -eu
for arg do
 case "$arg" in
 --output-filename=*) out="${arg#--output-filename=}";;
 --vits-model=*) model="${arg#--vits-model=}";;
 --) shift; break;;
 esac
 shift
done
[ "$(cat "$model")" = slt ]
cd "$(dirname "$out")"
printf '%s' "$1" > script.txt
exec ffmpeg -hide_banner -loglevel error -nostdin -f lavfi -i flite=textfile=script.txt:voice=slt -ar 22050 -ac 1 "$out"
`

func TestVoiceStudioCapture(t *testing.T) {
	if os.Getenv("STUDIO_VOICE_CAPTURE") != "1" {
		t.Skip("Run packaging/checks/acceptance.sh voice-install on a POSIX host with FFmpeg and Flite")
	}
	v, mux := testVoices(t, nil)
	model := []byte("slt\n")
	program := packed(t, map[string]string{"x.data/data/bin/sherpa-onnx-offline-tts": fliteAdapter})
	var attempts atomic.Int32
	host := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/program":
			http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(program))
		case "/voice":
			switch attempts.Add(1) {
			case 1:
				// Keep the first install open until the user stops it.
				w.Header().Set("Content-Length", fmt.Sprint(len(model)))
				w.WriteHeader(http.StatusOK)
				w.(http.Flusher).Flush()
				select {
				case <-r.Context().Done():
				case <-time.After(25 * time.Second):
				}
			case 2:
				// Same byte length, wrong SHA-256. The engine must remain unavailable.
				_, _ = w.Write([]byte("bad\n"))
			default:
				http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(model))
			}
		default:
			http.NotFound(w, r)
		}
	}))
	defer host.Close()
	file := func(name, path string, body []byte) download {
		return download{name, host.URL + path, int64(len(body)), digest(body)}
	}
	v.programs = []download{file("", "/program", program)}
	v.packs = []voicePack{{ID: "flite", Family: "Flite", Credit: "Local verification with CMU Flite", Licence: "Fixture only",
		LicenceURL: "https://example.invalid/rights", Source: "https://example.invalid/model", model: "voice.txt",
		files: []download{file("voice.txt", "/voice", model)}}}
	v.list = []voice{{ID: "flite_slt", Pack: "flite", Name: "SLT", Language: "en-US", Gender: "female"}}
	// Limit the listener to this test process. There are no fixture endpoints in the application.
	token := rand.Text()
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Voice-Test") != token {
			http.NotFound(w, r)
			return
		}
		mux.ServeHTTP(w, r)
	}))
	defer api.Close()
	cmd := exec.CommandContext(t.Context(), "node", "tests/e2e/voice-install.e2e.mjs")
	cmd.Dir = filepath.Join("..", "..", "..", "frontend")
	cmd.Env = append(os.Environ(), "STUDIO_VOICE_ROOT="+api.URL, "STUDIO_VOICE_TOKEN="+token)
	cmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
	if err := cmd.Run(); err != nil {
		t.Fatal(err)
	}
	if attempts.Load() != 3 || !v.installed("flite") {
		t.Fatal("Expected stop, invalid digest and a verified install")
	}
}
