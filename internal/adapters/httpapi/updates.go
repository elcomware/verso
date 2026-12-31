package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"time"
)

var stableVersion = regexp.MustCompile(`^v?[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}$`)

// MountUpdates exposes one read-only, manually requested release check. Only
// the installation operator selects the source. Pass no headers, identifiers,
// user data or credentials. A version response never authorizes installation.
func MountUpdates(mux *http.ServeMux, source string) {
	client := &http.Client{
		Timeout:       6 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	mux.HandleFunc("GET /api/updates", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.RawQuery != "" || r.Method != http.MethodGet {
			http.Error(w, "Unexpected update request", http.StatusBadRequest)
			return
		}
		if source == "" {
			reply(w, map[string]bool{"configured": false}, nil)
			return
		}
		version, err := releaseVersion(r.Context(), client, source)
		if err != nil {
			http.Error(w, "Release source unavailable", http.StatusBadGateway)
			return
		}
		reply(w, map[string]any{"configured": true, "version": version}, nil)
	})
}

func releaseVersion(ctx context.Context, client *http.Client, source string) (string, error) {
	invalid := errors.New("invalid release manifest")
	u, err := url.Parse(source)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return "", invalid
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, source, nil)
	if err != nil {
		return "", invalid
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Cache-Control", "no-cache")
	res, err := client.Do(req)
	if err != nil {
		return "", invalid
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return "", invalid
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, 8193))
	var result struct{ Product, Channel, Version string }
	if err != nil || len(raw) > 8192 || json.Unmarshal(raw, &result) != nil || result.Product != "Verso" || result.Channel != "stable" || !stableVersion.MatchString(result.Version) {
		return "", invalid
	}
	return result.Version, nil
}
