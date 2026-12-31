package accountbridge

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Configurable is only used by unpinned, private alpha builds. Commercial
// builds and operator-provisioned origins cannot be redirected by the UI.
func Configurable(c Config) (http.Handler, func(), error) {
	return configurable(c, &http.Client{
		Timeout:       8 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	})
}

// Probe only explicit changes. Startup must still work offline and a new
// destination must never receive the previous session's credentials.
func accountServerReady(ctx context.Context, client *http.Client, origin string) bool {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, origin+"/v1/google/status", nil)
	if err != nil {
		return false
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Cache-Control", "no-store")
	res, err := client.Do(req)
	if err != nil {
		return false
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return false
	}
	const maxSize = 4096
	raw, err := io.ReadAll(io.LimitReader(res.Body, maxSize+1))
	var status struct{ Enabled, Linked, Drive *bool }
	return err == nil && len(raw) <= maxSize && json.Unmarshal(raw, &status) == nil && status.Enabled != nil && status.Linked != nil && status.Drive != nil
}

func configurable(c Config, client *http.Client) (http.Handler, func(), error) {
	if c.Origin != "" || c.Commercial || c.Open == nil || c.Directory == "" {
		return nil, nil, errors.New("a fixed account server cannot be changed")
	}
	setting := filepath.Join(c.Directory, "account-origin.txt")
	data, err := os.ReadFile(setting)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, nil, err
	}
	origin, err := publicOrigin(string(data))
	if err != nil {
		return nil, nil, err
	}
	open := func(target string) (http.Handler, func(), error) {
		if target == "" {
			return Local(c)
		}
		cfg := c
		cfg.Origin = target
		return New(cfg)
	}
	active, stop, err := open(origin)
	if err != nil {
		return nil, nil, err
	}
	var mu sync.RWMutex
	closeHost := func() {
		mu.Lock()
		defer mu.Unlock()
		if active != nil {
			stop()
			active = nil
		}
	}
	serve := func(w http.ResponseWriter, r *http.Request) {
		change := r.URL.Path == "/api/account/server" && r.Method == "POST"
		if change {
			mu.Lock()
			defer mu.Unlock()
		} else {
			mu.RLock()
			defer mu.RUnlock()
		}
		if active == nil {
			fail(w, 503)
			return
		}
		if _, scoped := active.(*bridge); !scoped && r.Header.Get(workspaceHeader) != "" {
			reply(w, 409, map[string]any{"workspaceChanged": true, "error": "Workspace changed. Reload to continue."})
			return
		}
		if !change {
			if r.URL.Path == "/api/billing" {
				w.Header().Set("X-Studio-Server", origin)
				w.Header().Set("X-Studio-Server-Editable", "true")
			}
			active.ServeHTTP(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		if b, ok := active.(*bridge); ok {
			// The outer writer lock waits for all in-flight account transitions.
			if b.active.Token != "" || (b.device != nil && b.device.profile.ID != "") || (b.active.generation != r.Header.Get(workspaceHeader) && !b.unscopedGuest(r.Header.Get(workspaceHeader))) {
				fail(w, 403)
				return
			}
		}
		var in struct {
			Origin *string `json:"origin"`
		}
		media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
		d.DisallowUnknownFields()
		if err != nil || media != "application/json" || r.URL.RawQuery != "" || d.Decode(&in) != nil || d.Decode(new(any)) != io.EOF || in.Origin == nil {
			fail(w, 400)
			return
		}
		next, err := publicOrigin(*in.Origin)
		if err != nil {
			fail(w, 400)
			return
		}
		if next != "" && !accountServerReady(r.Context(), client, next) {
			fail(w, http.StatusServiceUnavailable)
			return
		}
		if next != origin {
			handler, shutdown, err := open(next)
			if err != nil {
				fail(w, 500)
				return
			}
			if err = writeOrigin(setting, next); err != nil {
				shutdown()
				fail(w, 500)
				return
			}
			stop()
			active, stop, origin = handler, shutdown, next
		}
		reply(w, 200, map[string]bool{"saved": true})
	}
	return http.HandlerFunc(serve), closeHost, nil
}

func publicOrigin(raw string) (string, error) {
	if raw == "" {
		return "", nil
	}
	target, err := endpoint(raw, false)
	if err != nil {
		return "", err
	}
	parsed, err := url.Parse(target)
	if err != nil || parsed.Path != "" || strings.ContainsAny(raw, "?#\\\r\n") {
		return "", errors.New("use a trusted HTTPS origin")
	}
	return target, nil
}

func writeOrigin(path, origin string) error {
	temp, err := os.CreateTemp(filepath.Dir(path), ".account-origin-*")
	if err != nil {
		return err
	}
	defer os.Remove(temp.Name())
	_, err = temp.WriteString(origin)
	if closeErr := temp.Close(); closeErr != nil {
		return closeErr
	}
	if err != nil {
		return err
	}
	return os.Rename(temp.Name(), path)
}
