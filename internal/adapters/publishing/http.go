// Package publishing wires the single-user queue to HTTP, SQLite and the
// configured outbound providers. The caller owns the mux and database.
package publishing

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"log"
	"mime"
	"net/http"
	"sync"
	"time"
	_ "time/tzdata"

	"github.com/elcomware/verso/internal/domain/plans"
	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

// Mount starts the durable queue. Stop it before closing the database.
func Mount(mux *http.ServeMux, db *sql.DB, access func(context.Context) bool) (stop func(), err error) {
	return MountScoped(mux, db, access, true)
}

// MountScoped only makes installation-wide channel credentials available to
// the signed-in owner. Other profiles have independent manual queues.
func MountScoped(mux *http.ServeMux, db *sql.DB, access func(context.Context) bool, connected bool) (stop func(), err error) {
	return MountPolicy(mux, db, access, connected, nil)
}
func MountPolicy(mux *http.ServeMux, db *sql.DB, access func(context.Context) bool, connected bool, source plans.Source) (stop func(), err error) {
	s := publishingdb.New(db)
	if err = s.Migrate(); err != nil {
		return nil, err
	}
	q := core.Queue{Store: s, CanAutomate: access, Now: time.Now}
	if source != nil {
		q.Allowance = func(ctx context.Context, channel string, auto, later bool) int {
			r := source(ctx)
			if !r.Allow(channel, auto, later) {
				return 0
			}
			return r["queue"]
		}
	}
	if connected {
		q.Providers = configured()
		q.Additional = additional()
		q.Grants = approvedByWorkspace(s, hostGrant)
	}
	register(mux, q)
	return start(q, time.Second), nil
}

func start(q core.Queue, interval time.Duration) func() {
	ctx, cancel := context.WithCancel(context.Background())
	var wg sync.WaitGroup
	// The networks run independently. A slow upload must not stall a
	// manual handoff or a post to another provider.
	worker := func(f func() error) {
		wg.Go(func() {
			tick := time.NewTicker(interval)
			defer tick.Stop()
			for ctx.Err() == nil {
				if err := f(); err != nil && ctx.Err() == nil {
					log.Print("Publishing queue could not update local storage.")
				}
				select {
				case <-ctx.Done():
					return
				case <-tick.C:
				}
			}
		})
	}
	var checkAt time.Time
	worker(func() error {
		now := q.Now().UTC()
		if local, ok := q.Store.(grantStore); ok && !now.Before(checkAt) {
			checkAt = now.Add(15 * time.Second)
			if err := recheckIdentities(ctx, local, q); err != nil {
				return err
			}
		}
		return q.Store.Advance(ctx, now)
	})
	for _, channel := range []string{"mastodon", "bluesky", "linkedin", "facebook"} {
		worker(func() error { return q.Dispatch(ctx, channel) })
	}
	return func() { cancel(); wg.Wait() }
}

// Stable identifiers let clients translate failures without parsing English.
type queueFailure struct {
	status int
	code   string
}

var queueFailures = map[error]queueFailure{
	core.ErrAccess:   {http.StatusForbidden, "access"},
	core.ErrGrant:    {http.StatusForbidden, "grant"},
	core.ErrMissing:  {http.StatusNotFound, "missing"},
	core.ErrCooldown: {http.StatusTooManyRequests, "cooldown"},
	core.ErrConflict: {http.StatusConflict, "conflict"},
	core.ErrPending:  {http.StatusConflict, "pending"},
	core.ErrTarget:   {http.StatusBadRequest, "target"},
	core.ErrSeries:   {http.StatusBadRequest, "series"},
	core.ErrApproval: {http.StatusBadRequest, "approval"},
	core.ErrMedia:    {http.StatusBadRequest, "media"},
	core.ErrReview:   {http.StatusBadRequest, "review"},
	core.ErrConsent:  {http.StatusBadRequest, "consent"},
	core.ErrInvalid:  {http.StatusBadRequest, "invalid"},
	core.ErrTime:     {http.StatusBadRequest, "time"},
	core.ErrSize:     {http.StatusBadRequest, "size"},
}

func reply(w http.ResponseWriter, v any, err error) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if err != nil {
		failure, ok := queueFailures[err]
		if !ok {
			failure = queueFailure{http.StatusInternalServerError, "storage"}
			err = errors.New("could not access the delivery queue")
		}
		w.WriteHeader(failure.status)
		// Retain the legacy field for existing clients.
		v = map[string]string{"error": err.Error(), "code": failure.code}
	}
	_ = json.NewEncoder(w).Encode(v)
}

func register(mux *http.ServeMux, q core.Queue) {
	registerThreads(mux, q)
	registerProfiles(mux, q)
	mux.HandleFunc("GET /api/channels/authorization/{channel}", authorizationHandler(q))
	mux.HandleFunc("GET /api/channels", func(w http.ResponseWriter, r *http.Request) {
		reply(w, q.Channels(), nil)
	})
	mux.HandleFunc("GET /api/deliveries/due", func(w http.ResponseWriter, r *http.Request) {
		count, err := q.Store.Due(r.Context())
		reply(w, map[string]int{"due": count}, err)
	})
	mux.HandleFunc("GET /api/deliveries", func(w http.ResponseWriter, r *http.Request) {
		items, err := q.Store.List(r.Context())
		reply(w, items, err)
	})
	mux.HandleFunc("GET /api/deliveries/{id}/media", func(w http.ResponseWriter, r *http.Request) {
		image, err := q.Store.Media(r.Context(), r.PathValue("id"))
		reply(w, map[string]string{"image": image}, err)
	})
	mux.HandleFunc("DELETE /api/deliveries/{id}", func(w http.ResponseWriter, r *http.Request) {
		err := q.Store.Cancel(r.Context(), r.PathValue("id"))
		reply(w, map[string]string{"id": r.PathValue("id"), "status": core.Cancelled}, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/handoff", func(w http.ResponseWriter, r *http.Request) {
		var body struct{ ID string }
		if !jsonBody(w, r, 1024, &body) {
			reply(w, nil, core.ErrInvalid)
			return
		}
		item, err := q.Handoff(r.Context(), r.PathValue("id"), body.ID)
		reply(w, item, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/confirm", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Posted         bool
			ManualPostLink string `json:"manualPostLink"`
		}
		if !jsonBody(w, r, 1024, &body) || !body.Posted {
			reply(w, nil, core.ErrInvalid)
			return
		}
		err := q.Store.ConfirmManual(r.Context(), r.PathValue("id"), q.Now().UTC(), body.ManualPostLink)
		reply(w, map[string]string{"id": r.PathValue("id"), "status": core.Confirmed}, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/reconcile", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Account, Receipt string
			ReviewedMedia    bool
		}
		if !jsonBody(w, r, 4096, &body) {
			reply(w, nil, core.ErrReview)
			return
		}
		out, err := q.Reconcile(r.Context(), r.PathValue("id"), body.Account, body.Receipt, body.ReviewedMedia)
		reply(w, map[string]string{"status": out.Status, "receipt": out.Receipt, "error": out.Error}, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/replace", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			ID, Account, TimeZone, LocalTime string
			ScheduledAt                      time.Time
			Auto                             bool
		}
		if !jsonBody(w, r, 4096, &body) {
			reply(w, nil, core.ErrInvalid)
			return
		}
		item, err := q.Replace(r.Context(), r.PathValue("id"), core.Snapshot{ID: body.ID, ScheduledAt: body.ScheduledAt, TimeZone: body.TimeZone, LocalTime: body.LocalTime, Account: body.Account, Auto: body.Auto})
		reply(w, item, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/approve", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Approver, Fingerprint string
			Reviewed              bool
		}
		if !jsonBody(w, r, 2048, &body) {
			reply(w, nil, core.ErrApproval)
			return
		}
		status, err := q.Approve(r.Context(), r.PathValue("id"), body.Fingerprint, body.Approver, body.Reviewed)
		reply(w, map[string]string{"status": status, "id": r.PathValue("id"), "fingerprint": body.Fingerprint}, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/withdraw", func(w http.ResponseWriter, r *http.Request) {
		var body struct{ Fingerprint string }
		if !jsonBody(w, r, 1024, &body) {
			reply(w, nil, core.ErrApproval)
			return
		}
		status, err := q.Withdraw(r.Context(), r.PathValue("id"), body.Fingerprint)
		reply(w, map[string]string{"status": status, "id": r.PathValue("id"), "fingerprint": body.Fingerprint}, err)
	})
	mux.HandleFunc("POST /api/deliveries", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Review                                                                               *core.ApprovalSource
			Following                                                                            []core.Occurrence
			Styles                                                                               []core.CaptionRun
			ProfileID                                                                            string
			ID, Channel, Project, ScheduledAt, Caption, Alt, Image, Account, TimeZone, LocalTime string
			Auto                                                                                 bool
		}
		if !jsonBody(w, r, 12<<20, &body) {
			reply(w, nil, core.ErrInvalid)
			return
		}
		v := core.Snapshot{Styles: body.Styles, Following: body.Following, ProfileID: body.ProfileID, Review: body.Review, ID: body.ID, TimeZone: body.TimeZone, LocalTime: body.LocalTime, Channel: body.Channel, Project: body.Project, Caption: body.Caption, Alt: body.Alt, Image: body.Image, Auto: body.Auto, Account: body.Account}
		if body.ScheduledAt != "" {
			t, err := time.Parse(time.RFC3339, body.ScheduledAt)
			if err != nil || t.IsZero() {
				reply(w, nil, core.ErrTime)
				return
			}
			v.ScheduledAt = t
		}
		item, err := q.Schedule(r.Context(), v)
		reply(w, item, err)
	})
}

func jsonBody(w http.ResponseWriter, r *http.Request, limit int64, body any) bool {
	mimeType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, limit))
	dec.DisallowUnknownFields()
	return mimeType == "application/json" && dec.Decode(body) == nil && dec.Decode(new(any)) == io.EOF
}
