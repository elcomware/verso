package diagnostics

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"net/netip"
	"regexp"
	"strings"
	"syscall"
	"time"

	"github.com/elcomware/verso/internal/domain/telemetry"
)

// Only the fixed collector path at a deployment-selected HTTPS origin can
// receive a report. No path, account, key, port or query is configurable.
var originPattern = regexp.MustCompile(`^https://((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})/?$`)

// ValidOrigin checks the same deployment rules used before configuring
// delivery. No network calls are made while selecting the journal.
func ValidOrigin(origin string) bool { return destinationHost(origin) != "" }

func destinationHost(origin string) string {
	if len(origin) > 262 {
		return ""
	}
	parts := originPattern.FindStringSubmatch(origin)
	if len(parts) != 2 || len(parts[1]) > 253 {
		return ""
	}
	host := parts[1]
	for _, suffix := range []string{".local", ".localhost", ".internal", ".home.arpa", ".onion"} {
		if strings.HasSuffix(host, suffix) {
			return ""
		}
	}
	return host
}

// Check the actual address selected for each socket, including after a DNS
// change. Do not inherit proxy settings or access local services.
func publicAddress(address string) bool {
	pair, err := netip.ParseAddrPort(address)
	if err != nil || pair.Port() != 443 {
		return false
	}
	a := pair.Addr().Unmap()
	return a.IsGlobalUnicast() && !a.IsPrivate() && !netip.MustParsePrefix("100.64.0.0/10").Contains(a) &&
		!netip.MustParsePrefix("198.18.0.0/15").Contains(a) && !netip.MustParsePrefix("64:ff9b::/96").Contains(a)
}

func send(ctx context.Context, transport http.RoundTripper, host string, counts map[telemetry.Code]int) bool {
	// Intentionally narrower than the local journal. There are no individual
	// events, dates, paths, status values, device IDs or project fields here.
	payload, _ := json.Marshal(struct {
		Counts map[telemetry.Code]int `json:"counts"`
	}{counts})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://"+host+"/v1/diagnostics", bytes.NewReader(payload))
	if err != nil {
		return false
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "Verso")
	if transport == nil {
		dialer := &net.Dialer{Control: func(_, address string, _ syscall.RawConn) error {
			if !publicAddress(address) {
				return errors.New("invalid collector address")
			}
			return nil
		}}
		transport = &http.Transport{DialContext: dialer.DialContext, DisableKeepAlives: true, DisableCompression: true,
			TLSClientConfig: &tls.Config{MinVersion: tls.VersionTLS12}, MaxResponseHeaderBytes: 8192}
	}
	client := http.Client{Transport: transport, Timeout: 8 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	response, err := client.Do(req)
	if err != nil {
		return false
	}
	_ = response.Body.Close()
	return response.StatusCode >= 200 && response.StatusCode < 300
}

type schedule struct {
	Period int       `json:"periodDays"`
	Host   string    `json:"host,omitempty"`
	Since  time.Time `json:"since,omitzero"`
	Last   time.Time `json:"last,omitzero"`
	Failed bool      `json:"failed,omitempty"`
}

func (s schedule) next() time.Time {
	return s.Since.Add(time.Duration(s.Period) * 24 * time.Hour)
}

func (s *schedule) validate(host string, now time.Time) {
	if s.Host == "" && (s.Period == 1 || s.Period == 7) {
		*s = schedule{Period: s.Period}
		return
	}
	if s.Period != 1 && s.Period != 7 || host == "" || host != s.Host || s.Since.IsZero() || s.Since.After(now) ||
		s.Since.Location() != time.UTC || (!s.Last.IsZero() && (s.Last.Location() != time.UTC || s.Last.After(s.Since))) {
		*s = schedule{Period: retentionDays}
	}
}

func (d *Log) cancelSend() {
	d.generation++
	if d.cancel != nil {
		d.cancel()
		d.cancel = nil
	}
}

func (d *Log) configure(enabled bool, period int, confirm string) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.root == nil || !d.owner || (period != 1 && period != 7) {
		return false
	}
	if enabled && (d.destination == "" || confirm != d.destination) || !enabled && confirm != "" {
		return false
	}
	d.cancelSend()
	d.data.Reports = schedule{Period: period}
	if enabled {
		d.data.Reports.Host = d.destination
		d.data.Reports.Since = d.now().UTC()
	}
	return d.commit(!enabled)
}

// tick runs outside request handling. Reserve a single window on disk before
// delivery so a crash or failed response cannot trigger a replay. Revocation,
// clearing history, leaving the owner workspace and shutdown cancel in-flight
// requests. Only subsequent failures within the consent window are counted.
func (d *Log) tick() {
	d.mu.Lock()
	if d.root == nil {
		d.mu.Unlock()
		return
	}
	now := d.now().UTC()
	changed := d.prune(now)
	s := &d.data.Reports
	if !d.ready || !d.owner || d.host != "native" || d.cancel != nil || s.Host == "" || s.Host != d.destination || now.Before(s.next()) {
		if changed {
			d.persist()
		}
		d.mu.Unlock()
		return
	}
	counts := make(map[telemetry.Code]int)
	for _, e := range d.data.Events {
		if !e.Valid() || !e.At.After(s.Since) {
			continue
		}
		switch e.Code {
		case telemetry.Started, telemetry.Ready, telemetry.Stopped:
			continue
		}
		counts[e.Code]++
	}
	s.Since = now
	if len(counts) == 0 {
		d.persist()
		d.mu.Unlock()
		return
	}
	s.Last = now
	s.Failed = true
	if !d.persist() {
		d.mu.Unlock()
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	d.cancel = cancel
	generation := d.generation
	d.mu.Unlock()
	ok := send(ctx, d.transport, d.destination, counts)
	cancel()
	d.mu.Lock()
	defer d.mu.Unlock()
	if generation == d.generation && d.root != nil {
		d.cancel = nil
		d.data.Reports.Failed = !ok
		d.persist()
	}
}
