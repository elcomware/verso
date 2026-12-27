package accounts

import (
	"errors"
	"net"
	"net/http"
	"strings"
)

const (
	GoogleLocalListen   = "127.0.0.1:7892"
	GoogleLocalCallback = "http://" + GoogleLocalListen + googleCallback
)

// ConfigureGoogleLocalTest is only called after the account command checks
// explicit sandbox and developer-outbox settings. This isolated service
// cannot use a paid provider, proxy callback, or email fallback.
func ConfigureGoogleLocalTest(h http.Handler, clientID, secret, callback, listen string) error {
	s, ok := h.(*service)
	if !ok || listen != GoogleLocalListen || callback != GoogleLocalCallback || s.provider != nil || s.annual != nil || s.owner != "" || len(s.marks) > 0 || len(s.drafts) > 0 {
		return errors.New("local Google testing requires the isolated loopback account service")
	}
	return configureGoogle(h, clientID, secret, callback, true)
}

func (s *service) googleOnly() bool { return s.google != nil && s.google.localTest }

func localGoogleRequest(r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil || host != "127.0.0.1" || r.Host != GoogleLocalListen || r.TLS != nil || r.URL.RawPath != "" ||
		r.URL.IsAbs() && (r.URL.Scheme != "http" || r.URL.Host != GoogleLocalListen || r.URL.User != nil) {
		return false
	}
	for k := range r.Header {
		if strings.EqualFold(k, "Forwarded") || strings.HasPrefix(strings.ToLower(k), "x-forwarded-") {
			return false
		}
	}
	path := r.URL.Path
	return !strings.HasPrefix(path, "/v1/auth/") && !strings.HasPrefix(path, "/v1/freemius/") &&
		!strings.HasSuffix(path, "/v1/activate") && !strings.HasSuffix(path, "/v1/deactivate") && path != "/v1/policy"
}
