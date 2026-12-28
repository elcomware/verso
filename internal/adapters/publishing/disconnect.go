package publishing

import (
	"context"
	"net/http"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

type grantStore interface {
	AcceptsGrant(channel, account, subject string, expiry time.Time) bool
	PendingIdentities(context.Context) (map[core.ConnectionKey]bool, error)
	HoldIdentities(context.Context, map[core.ConnectionKey]bool, time.Time) error
}

func approvedByWorkspace(s grantStore, source core.GrantSource) core.GrantSource {
	return func(channel, account string) core.Grant {
		g := source(channel, account)
		if !g.Approved {
			return core.Grant{}
		}
		if !s.AcceptsGrant(channel, account, g.Subject, g.ExpiresAt) {
			return core.Grant{}
		}
		return g
	}
}

// A grant withdrawn by the host while Studio is open also retires future
// jobs. Keep the final per-upload and per-post preflight for changes between
// sweeps. Gather identities before reading grants on single-connection stores.
func recheckIdentities(ctx context.Context, s grantStore, q core.Queue) error {
	pending, err := s.PendingIdentities(ctx)
	if err != nil || len(pending) == 0 {
		return err
	}
	for _, channel := range q.Channels() {
		for _, c := range channel.Accounts {
			delete(pending, core.ConnectionKey{Channel: channel.ID, Account: c.Account, Subject: c.Subject})
		}
	}
	if len(pending) == 0 {
		return nil
	}
	return s.HoldIdentities(ctx, pending, q.Now().UTC())
}

func disconnectHandler(s profileStore, q core.Queue) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var k core.ConnectionKey
		if !jsonBody(w, r, 4096, &k) || k.Channel == "" || k.Account == "" || k.Subject == "" || k.ExpiresAt.IsZero() {
			reply(w, nil, core.ErrTarget)
			return
		}
		if !k.Current(q) {
			reply(w, nil, core.ErrConflict)
			return
		}
		n, err := s.Disconnect(r.Context(), k, q.Now().UTC())
		reply(w, map[string]any{"status": "disconnected", "held": n}, err)
	}
}
