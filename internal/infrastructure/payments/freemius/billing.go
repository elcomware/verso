// Package freemius manages one Freemius activation per local Verso data directory.
package freemius

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
)

type status struct {
	Checkouts    map[plans.Tier]string `json:"checkouts,omitempty"`
	Checkout     string                `json:"checkout,omitempty"`
	CheckoutTier plans.Tier            `json:"checkoutTier,omitempty"`
	Tier         plans.Tier            `json:"tier"`
	Configured   bool                  `json:"configured"`
	Sandbox      bool                  `json:"sandbox"`
	Activated    bool                  `json:"activated"`
	NeedsKey     bool                  `json:"needsKey"`
	ExpiresAt    *time.Time            `json:"expiresAt,omitempty"`
	Error        string                `json:"error,omitempty"`
}

type service struct {
	mu       sync.Mutex
	api      freemius
	store    store
	c        credentials
	now      func() time.Time
	recheck  time.Time
	expiry   time.Time
	tier     plans.Tier
	checkErr error
}

// Mount registers the local license endpoints. Startup never contacts Freemius.
func Mount(mux *http.ServeMux, db *sql.DB) error {
	_, err := MountWithAccess(mux, db)
	return err
}

// MountWithAccess also provides a server-side check for premium operations.
// The function shares the routes' verification cache and never trusts UI flags.
func MountWithAccess(mux *http.ServeMux, db *sql.DB) (func(context.Context) bool, error) {
	tier, err := MountWithTier(mux, db)
	if err != nil {
		return nil, err
	}
	return func(ctx context.Context) bool { return tier(ctx).CanPublish() }, nil
}

// MountWithTier returns the verified tier, sharing the existing refresh cache.
// Neither checkout navigation nor the editor preview changes this decision.
func MountWithTier(mux *http.ServeMux, db *sql.DB) (func(context.Context) plans.Tier, error) {
	s, err := register(mux, db, nil)
	if err != nil {
		return nil, err
	}
	return func(ctx context.Context) plans.Tier {
		s.mu.Lock()
		defer s.mu.Unlock()
		s.refresh(ctx)
		return s.status().Tier.Public()
	}, nil
}

func register(mux *http.ServeMux, db *sql.DB, transport http.RoundTripper) (*service, error) {
	api, storage, err := settings()
	if err != nil {
		return nil, err
	}
	api.client = &http.Client{Timeout: 8 * time.Second, Transport: transport,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	storage.db = db
	s := &service{api: api, store: storage, now: time.Now}
	if api.product > 0 {
		if err := s.store.load(&s.c); err != nil {
			return nil, err
		}
	}
	mux.HandleFunc("GET /api/billing", s.serve)
	mux.HandleFunc("POST /api/billing/activate", s.serve)
	mux.HandleFunc("POST /api/billing/deactivate", s.serve)
	return s, nil
}

// All state transitions, including the network round trip, share the service
// lock. No SQLite transaction is held during a call to the provider.
func (s *service) status() status {
	v := status{Checkouts: s.api.checkouts, Checkout: s.api.checkout, CheckoutTier: s.api.checkoutTier, Tier: plans.Free, Configured: s.api.product > 0, Sandbox: s.api.sandbox,
		Activated: s.c.Install > 0, NeedsKey: s.c.Install > 0 && s.c.Key == ""}
	if s.checkErr != nil {
		v.Error = s.checkErr.Error()
	}
	now := s.now()
	if s.tier.Paid() && s.c.Key != "" && s.checkErr == nil && now.Before(s.recheck) &&
		(s.expiry.IsZero() || now.Before(s.expiry)) {
		v.Tier = s.tier
		if !s.expiry.IsZero() {
			end := s.expiry.UTC()
			v.ExpiresAt = &end
		}
	}
	return v
}

func (s *service) refresh(ctx context.Context) {
	if s.c.Key == "" || s.now().Before(s.recheck) {
		return
	}
	s.tier, s.expiry, s.checkErr = s.api.validate(ctx, s.c, s.now())
	s.recheck = s.now().Add(5 * time.Minute)
	if s.checkErr != nil {
		s.recheck = s.now().Add(30 * time.Second)
	}
	if !s.expiry.IsZero() && s.expiry.Before(s.recheck) {
		s.recheck = s.expiry
	}
}

func (s *service) activate(ctx context.Context, key string) error {
	c := s.c
	c.Key = key
	first := c.Install == 0
	var issue error
	if first {
		c.Install, issue = s.api.activate(ctx, c)
		if c.Install == 0 {
			return issue
		}
	} else if !s.store.matches(c, key) {
		return errDifferent
	}
	// Save even when verification is temporarily unavailable. Retrying a
	// previously bound key must validate the existing seat, never consume one.
	if err := s.store.save(c); err != nil {
		if first {
			_ = s.api.deactivate(ctx, c)
		}
		return err
	}
	s.c = c
	s.recheck = time.Time{}
	if issue == nil {
		s.refresh(ctx)
		issue = s.checkErr
	}
	if first && errors.Is(issue, errIneligible) {
		// A new activation in the wrong plan/environment must not keep a seat.
		s.checkErr = issue
		if err := s.deactivate(ctx); err != nil {
			return err
		}
	}
	return issue
}

func (s *service) deactivate(ctx context.Context) error {
	if s.c.Install == 0 {
		return nil
	}
	if s.c.Key == "" {
		return errDifferent
	}
	if err := s.api.deactivate(ctx, s.c); err != nil {
		return err
	}
	s.recheck, s.expiry, s.checkErr, s.tier = time.Time{}, time.Time{}, nil, plans.Free
	if err := s.store.save(credentials{UID: s.c.UID}); err != nil {
		return err
	}
	s.c = credentials{UID: s.c.UID}
	return nil
}

func (s *service) serve(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	write := func(code int, v any) { w.WriteHeader(code); _ = json.NewEncoder(w).Encode(v) }
	activate := r.URL.Path == "/api/billing/activate"
	var key string
	if r.Method == http.MethodPost {
		kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
		var fields map[string]string
		if kind != "application/json" || dec.Decode(&fields) != nil || fields == nil ||
			dec.Decode(new(any)) != io.EOF || (activate && len(fields) != 1) || (!activate && len(fields) != 0) {
			write(400, map[string]string{"error": "Invalid license request."})
			return
		}
		key = strings.TrimSpace(fields["key"])
		if activate && (key == "" || len(key) > 1024 || strings.ContainsAny(key, "\r\n\x00")) {
			write(400, map[string]string{"error": "Enter a valid license key."})
			return
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	var err error
	switch {
	case r.Method != http.MethodPost:
		s.refresh(r.Context())
	case s.api.product == 0:
		write(503, map[string]string{"error": "Licensing is not configured."})
		return
	case activate:
		err = s.activate(r.Context(), key)
	default:
		err = s.deactivate(r.Context())
	}
	v := s.status()
	code := 200
	if err != nil {
		v.Error = err.Error()
		switch err {
		case errStorage:
			code = 500
		case errUnavailable:
			code = 503
		case errDifferent:
			code = 409
		default:
			code = 422
		}
	}
	write(code, v)
}
