package publishing

import (
	"net/http"
	"net/url"
	"os"
	"strings"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

// A host may run a trusted browser portal for the grants used by hostGrant.
// This read-only endpoint advertises a public entry point. It never returns
// credentials or accepts grants, identifiers or callbacks from the browser.
func authorizationHandler(q core.Queue) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("channel")
		ctx := r.Context()
		w.Header().Set("Cache-Control", "no-store")
		config := map[string]string{}
		if q.Grants != nil && (q.Providers[id] != nil || len(q.Additional[id]) > 0) &&
			(q.CanAutomate == nil || q.CanAutomate(ctx)) &&
			(q.Allowance == nil || q.Allowance(ctx, id, true, true) > 0) {
			if address := authorizationPortal(os.Getenv("STUDIO_PUBLISH_AUTH_URL")); address != "" {
				config["portal"] = address
			}
		}
		reply(w, config, nil)
	}
}

func authorizationPortal(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Hostname() == "" ||
		strings.ContainsAny(raw, "?#\\") || len(raw) > 1024 || strings.Contains(u.Host, "%") {
		return ""
	}
	return u.String()
}
