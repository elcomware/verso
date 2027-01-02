package httpapi

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"time"
)

var stableVersion = regexp.MustCompile(`^v?(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})$`)
var previewVersion = regexp.MustCompile(`^v?(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})-(alpha|beta|preview|rc)\.(0|[1-9][0-9]{0,5})$`)
var invalidManifest = errors.New("invalid release manifest")

// MountUpdates exposes a manually requested, signed release check. Only the
// installation operator selects the HTTPS source and pinned Ed25519 public key.
// No headers, identifiers, user data or credentials are forwarded. A signed
// version response never authorizes downloading or installing an update.
func MountUpdates(mux *http.ServeMux, source, publicKey string) {
	mountUpdateRoute(mux, "/api/updates", "stable", source, publicKey)
}

// Each channel is independently configured by the installation operator.
// The browser can choose the channel, not the HTTPS endpoint or signing key.
func MountUpdateChannels(mux *http.ServeMux, source, publicKey, previewSource, previewKey string) {
	MountUpdates(mux, source, publicKey)
	mountUpdateRoute(mux, "/api/updates/preview", "preview", previewSource, previewKey)
}

func mountUpdateRoute(mux *http.ServeMux, path, channel, source, publicKey string) {
	key, err := base64.StdEncoding.Strict().DecodeString(publicKey)
	configured := source != "" && err == nil && len(key) == ed25519.PublicKeySize
	client := &http.Client{
		Timeout:       6 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	mux.HandleFunc("GET "+path, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if r.URL.RawQuery != "" || r.Method != http.MethodGet {
			http.Error(w, "Unexpected update request", http.StatusBadRequest)
			return
		}
		if !configured {
			reply(w, map[string]bool{"configured": false}, nil)
			return
		}
		release, err := releaseManifest(r.Context(), client, source, ed25519.PublicKey(key), time.Now(), channel)
		if err != nil {
			http.Error(w, "Release source unavailable", http.StatusBadGateway)
			return
		}
		result := map[string]any{"configured": true, "signed": true, "version": release.Version, "channel": channel}
		if release.Notes != "" {
			result["notes"] = release.Notes
		}
		reply(w, result, nil)
	})
}

// exactStringObject rejects unknown, duplicated, missing and non-string
// fields, incorrect casing, nested values, and trailing JSON.
func exactStringObject(raw []byte, fields ...string) (map[string]string, error) {
	d := json.NewDecoder(bytes.NewReader(raw))
	opening, err := d.Token()
	if err != nil || opening != json.Delim('{') {
		return nil, invalidManifest
	}
	allowed := make(map[string]bool, len(fields))
	result := make(map[string]string, len(fields))
	for _, k := range fields {
		allowed[k] = true
	}
	for d.More() {
		token, err := d.Token()
		k, ok := token.(string)
		if err != nil || !ok || !allowed[k] {
			return nil, invalidManifest
		}
		if _, present := result[k]; present {
			return nil, invalidManifest
		}
		token, err = d.Token()
		value, ok := token.(string)
		if err != nil || !ok || value == "" {
			return nil, invalidManifest
		}
		result[k] = value
	}
	close, err := d.Token()
	if err != nil || close != json.Delim('}') || len(result) != len(fields) {
		return nil, invalidManifest
	}
	if _, err = d.Token(); err != io.EOF {
		return nil, invalidManifest
	}
	return result, nil
}

type releaseInfo struct{ Version, Notes string }

func releaseVersion(ctx context.Context, client *http.Client, source string, key ed25519.PublicKey, now time.Time) (string, error) {
	result, err := releaseManifest(ctx, client, source, key, now, "stable")
	return result.Version, err
}

func releaseManifest(ctx context.Context, client *http.Client, source string, key ed25519.PublicKey, now time.Time, channel string) (releaseInfo, error) {
	if len(key) != ed25519.PublicKeySize {
		return releaseInfo{}, invalidManifest
	}
	u, err := url.Parse(source)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" {
		return releaseInfo{}, invalidManifest
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, source, nil)
	if err != nil {
		return releaseInfo{}, invalidManifest
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Cache-Control", "no-cache")
	res, err := client.Do(req)
	if err != nil {
		return releaseInfo{}, invalidManifest
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return releaseInfo{}, invalidManifest
	}
	raw, err := io.ReadAll(io.LimitReader(res.Body, 8193))
	if err != nil || len(raw) > 8192 {
		return releaseInfo{}, invalidManifest
	}
	envelope, err := exactStringObject(raw, "payload", "signature")
	if err != nil {
		return releaseInfo{}, invalidManifest
	}
	payload, err := base64.StdEncoding.Strict().DecodeString(envelope["payload"])
	if err != nil || len(payload) > 4096 {
		return releaseInfo{}, invalidManifest
	}
	signature, err := base64.StdEncoding.Strict().DecodeString(envelope["signature"])
	if err != nil || len(signature) != ed25519.SignatureSize || !ed25519.Verify(key, payload, signature) {
		return releaseInfo{}, invalidManifest
	}
	data, err := exactStringObject(payload, "product", "channel", "version", "publishedAt", "expiresAt")
	if err != nil {
		data, err = exactStringObject(payload, "product", "channel", "version", "publishedAt", "expiresAt", "notes")
	}
	validVersion := channel == "stable" && stableVersion.MatchString(data["version"]) || channel == "preview" && previewVersion.MatchString(data["version"])
	if err != nil || data["product"] != "Verso" || data["channel"] != channel || !validVersion || len(data["notes"]) > 3000 {
		return releaseInfo{}, invalidManifest
	}
	published, err := time.Parse(time.RFC3339, data["publishedAt"])
	if err != nil || published.After(now.Add(5*time.Minute)) {
		return releaseInfo{}, invalidManifest
	}
	expires, err := time.Parse(time.RFC3339, data["expiresAt"])
	if err != nil || !expires.After(now) || !expires.After(published) || expires.Sub(published) > 90*24*time.Hour {
		return releaseInfo{}, invalidManifest
	}
	return releaseInfo{Version: data["version"], Notes: data["notes"]}, nil
}
