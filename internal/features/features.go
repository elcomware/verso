// Package features reads Studio's embedded build selection. A release may
// remove capabilities, never authorise them. Entitlements, provider consent
// and workspace checks continue to belong to their respective services.
package features

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"strings"
)

type Module uint16

const (
	Video Module = 1 << iota
	Articles
	AI
	Packs
	Plans
	Google
	Drive
	Planner
	Teams
	Agent
)

var modules = map[string]Module{
	"video": Video, "articles": Articles, "ai": AI, "packs": Packs, "plans": Plans,
	"google": Google, "drive": Drive, "planner": Planner, "teams": Teams, "agent": Agent,
}

// A zero Set retains the behaviour of builds predating the manifest.
type Set struct{ disabled Module }

// Without applies additional exclusions from the compiled host. It cannot
// reverse a disabled choice in the embedded manifest.
func (s Set) Without(m Module) Set {
	s.disabled |= m
	return s
}

func (s Set) Enabled(m Module) bool {
	if m == Drive {
		m |= Google
	}
	return s.disabled&m == 0
}

// Read accepts precisely one disabled array and no duplicate or unknown
// entries. Only a missing file can use the legacy all-enabled default.
func Read(root fs.FS) (Set, error) {
	data, err := fs.ReadFile(root, "features.json")
	if errors.Is(err, fs.ErrNotExist) {
		return Set{}, nil
	}
	if err != nil {
		return Set{}, err
	}
	invalid := errors.New("invalid Studio features.json")
	d := json.NewDecoder(bytes.NewReader(data))
	if tok, err := d.Token(); err != nil || tok != json.Delim('{') {
		return Set{}, invalid
	}
	if tok, err := d.Token(); err != nil || tok != "disabled" {
		return Set{}, invalid
	}
	var names []string
	if err := d.Decode(&names); err != nil || names == nil {
		return Set{}, invalid
	}
	if tok, err := d.Token(); err != nil || tok != json.Delim('}') || d.Decode(new(any)) != io.EOF {
		return Set{}, invalid
	}
	var s Set
	for _, name := range names {
		m, ok := modules[name]
		if !ok || s.disabled&m != 0 {
			return Set{}, invalid
		}
		s.disabled |= m
	}
	return s, nil
}

// Protect runs before any account checks that might contact the private
// service. Shared designs and media are still readable if the video editor
// is absent. The installation's own login and logout are independent of Teams.
func (s Set) Protect(next http.Handler) http.Handler {
	if s.disabled == 0 {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !s.allowed(r.Method, r.URL.Path) {
			w.Header().Set("Cache-Control", "no-store")
			http.NotFound(w, r)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s Set) allowed(method, path string) bool {
	path, api := strings.CutPrefix(path, "/api/")
	if !api {
		return true
	}
	resource, rest, _ := strings.Cut(path, "/")
	sub, tail, _ := strings.Cut(rest, "/")
	switch resource {
	case "articles":
		// Draft editing and offline export remain independent of reminders.
		return s.Enabled(Articles) && (s.Enabled(Planner) ||
			(method != http.MethodPost && !(method == http.MethodGet && sub == "due")))
	case "media":
		return sub != "generation" || s.Enabled(AI)
	case "pack-catalog", "pack-media":
		return s.Enabled(Packs)
	case "billing":
		return (rest == "" && method == "GET") || s.Enabled(Plans)
	case "drive":
		return s.Enabled(Drive)
	case "channels", "deliveries":
		return s.Enabled(Planner)
	case "project-sync", "project-sources", "kit-releases":
		return s.Enabled(Teams)
	case "v1":
		_, target, _ := strings.Cut(tail, "/")
		action, _, _ := strings.Cut(target, "/")
		return sub != "workspaces" || (s.Enabled(Teams) && (action != "jobs" || s.Enabled(Planner)))
	case "account":
		switch sub {
		case "logout":
			return true
		case "google":
			return s.Enabled(Google)
		case "policy":
			return s.Enabled(Teams) && s.Enabled(Plans)
		case "collection", "legacy-marks":
			return s.Enabled(Teams) && s.Enabled(Packs)
		}
		return s.Enabled(Teams)
	}
	return true
}
