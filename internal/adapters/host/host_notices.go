package host

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"runtime"
	"runtime/debug"
	"strings"
	"unicode/utf8"
)

type noticeModule struct{ Path, Version, Sum string }
type linkedNotices struct {
	GoVersion, OS, Arch, CGO, Tags string
	Modules                        []noticeModule
	Text                           string
}

const hostNoticeLimit = 2 * 1024 * 1024
const hostNoticeHeading = "Verso — linked Go notices\n"

var errHostNotices = errors.New("linked Go notices unavailable for this build")

// The generated resource is accepted only for this executable's exact
// module versions/checksums, architecture, operating system and toolchain.
func verifiedHostNotices(root fs.FS, build *debug.BuildInfo, os, arch string) ([]byte, error) {
	if build == nil {
		return nil, errHostNotices
	}
	f, err := root.Open("host-notices.json")
	if err != nil {
		return nil, errHostNotices
	}
	defer f.Close()
	raw, err := io.ReadAll(io.LimitReader(f, hostNoticeLimit+1))
	if err != nil || len(raw) > hostNoticeLimit {
		return nil, errHostNotices
	}
	var doc linkedNotices
	settings := map[string]string{}
	for _, setting := range build.Settings {
		settings[setting.Key] = setting.Value
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&doc) != nil || decoder.Decode(new(any)) != io.EOF || doc.GoVersion != build.GoVersion || doc.OS != os || doc.Arch != arch || doc.CGO != settings["CGO_ENABLED"] || doc.Tags != settings["-tags"] ||
		!strings.HasPrefix(doc.Text, hostNoticeHeading) || strings.TrimSpace(strings.TrimPrefix(doc.Text, hostNoticeHeading)) == "" || !utf8.ValidString(doc.Text) || len(doc.Modules) != len(build.Deps) {
		return nil, errHostNotices
	}
	expected := make(map[string]noticeModule, len(build.Deps))
	for _, m := range build.Deps {
		if m == nil || m.Replace != nil || m.Path == "" || m.Version == "" || !strings.HasPrefix(m.Sum, "h1:") {
			return nil, errHostNotices
		}
		expected[m.Path] = noticeModule{m.Path, m.Version, m.Sum}
	}
	for _, m := range doc.Modules {
		if want, ok := expected[m.Path]; !ok || m != want {
			return nil, errHostNotices
		}
		delete(expected, m.Path)
	}
	if len(expected) != 0 {
		return nil, errHostNotices
	}
	return []byte(doc.Text), nil
}

func mountHostNotices(mux *http.ServeMux, root fs.FS) {
	build, ok := debug.ReadBuildInfo()
	var doc []byte
	if ok {
		doc, _ = verifiedHostNotices(root, build, runtime.GOOS, runtime.GOARCH)
	}
	mux.HandleFunc("GET /host-notices.txt", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if len(doc) == 0 {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Write(doc)
	})
	// The JSON is a private build resource, not a second disclosure surface.
	mux.HandleFunc("/host-notices.json", http.NotFound)
}
