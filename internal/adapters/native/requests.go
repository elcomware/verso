// Package native delivers the editor's local project API through the Wails
// bridge. It never starts a network listener or accepts a remote URL.
package native

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"path"
	"strings"
)

type Reply struct {
	Status  int               `json:"status"`
	Headers map[string]string `json:"headers"`
	Body    string            `json:"body"`
}

func Dispatch(ctx context.Context, api http.Handler, method, route, body string, headers map[string]string) (Reply, error) {
	u, err := url.ParseRequestURI(route)
	if err != nil || u.IsAbs() || u.Host != "" || !strings.HasPrefix(u.Path, "/api/") || path.Clean(u.Path) != u.Path {
		return Reply{}, errors.New("unavailable studio operation")
	}
	switch method {
	case "GET", "PUT", "POST", "DELETE":
	default:
		return Reply{}, errors.New("unsupported studio operation")
	}
	if len(body) > 16<<20 {
		return Reply{}, errors.New("project exceeds 16 MiB")
	}
	req, err := http.NewRequestWithContext(ctx, method, "http://localhost"+route, strings.NewReader(body))
	if err != nil {
		return Reply{}, err
	}
	for k, v := range headers {
		switch http.CanonicalHeaderKey(k) {
		case "Content-Type", "Accept", "If-Match", "X-Studio-Workspace":
			req.Header.Set(k, v)
		}
	}
	req.RemoteAddr = "127.0.0.1:0"
	w := httptest.NewRecorder()
	api.ServeHTTP(w, req)
	out := Reply{Status: w.Code, Headers: make(map[string]string), Body: w.Body.String()}
	for k := range w.Header() {
		out.Headers[k] = w.Header().Get(k)
	}
	return out, nil
}
