//go:build !studio_no_google && !android && !ios

package nativegoogle

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"runtime"
	"sync/atomic"
	"time"

	"github.com/elcomware/social-studio/internal/drive"
)

const (
	idEnv     = "STUDIO_GOOGLE_DESKTOP_CLIENT_ID"
	secretEnv = "STUDIO_GOOGLE_DESKTOP_CLIENT_SECRET"
)

var (
	secretPattern = regexp.MustCompile(`^[!-~]*$`)
	codePattern   = regexp.MustCompile(`^[!-~]+$`)
)

func configured(id, secret string) bool {
	switch runtime.GOOS {
	case "linux", "darwin", "windows":
		return clientPattern.MatchString(id) && len(secret) <= 1024 && secretPattern.MatchString(secret)
	}
	return false
}

// clientRegistration is set by the native packager using a public client ID.
// A registration is optional. Never embed a client secret or user grant.
var clientRegistration string

func desktopID() string {
	if value, ok := os.LookupEnv(idEnv); ok {
		return value
	}
	return clientRegistration
}

// Enabled only checks this installation's Desktop app registration.
// The account bridge must also be running in the native desktop app.
func Enabled() bool { return configured(desktopID(), os.Getenv(secretEnv)) }

// Begin returns a URL to open in the system browser. A temporary listener
// and the provider exchange outlive the bridge's short-lived HTTP request.
func Begin(wantDrive bool) (string, *Pending, error) {
	return begin(desktopID(), os.Getenv(secretEnv), wantDrive, nil, 10*time.Minute)
}

func begin(clientID, secret string, wantDrive bool, transport http.RoundTripper, lifetime time.Duration) (string, *Pending, error) {
	if !configured(clientID, secret) {
		return "", nil, errUnavailable
	}
	ln, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return "", nil, errUnavailable
	}
	host := ln.Addr().String()
	redirect := "http://" + host + "/"
	state, verifier := randomURLToken(), randomURLToken()
	challenge := sha256.Sum256([]byte(verifier))
	q := url.Values{
		"client_id": {clientID}, "redirect_uri": {redirect}, "response_type": {"code"},
		"scope": {"openid email"}, "state": {state}, "access_type": {"online"},
		"code_challenge":        {base64.RawURLEncoding.EncodeToString(challenge[:])},
		"code_challenge_method": {"S256"}, "prompt": {"select_account"},
	}
	if wantDrive {
		q.Set("scope", "openid email "+drive.Scope)
		q.Set("prompt", "select_account consent")
	}
	ctx, cancel := context.WithTimeout(context.Background(), lifetime)
	p := &Pending{ctx: ctx, cancel: cancel}
	srv := &http.Server{
		ReadHeaderTimeout: 3 * time.Second, WriteTimeout: 3 * time.Second, IdleTimeout: 3 * time.Second,
		MaxHeaderBytes: 16 << 10, ErrorLog: log.New(io.Discard, "", 0),
	}
	var consumed atomic.Bool
	srv.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		values, err := url.ParseQuery(r.URL.RawQuery)
		code := values.Get("code")
		denied := values.Get("error") != ""
		if r.Method != http.MethodGet || r.Host != host || r.URL.EscapedPath() != "/" || r.URL.IsAbs() ||
			err != nil || len(values["state"]) != 1 || values.Get("state") != state ||
			(values.Has("iss") && (len(values["iss"]) != 1 || values.Get("iss") != "https://accounts.google.com")) ||
			(denied && (len(values["error"]) != 1 || values.Has("code"))) ||
			(!denied && (values.Has("error") || len(values["code"]) != 1 || len(code) > 4096 || !codePattern.MatchString(code))) ||
			ctx.Err() != nil || !consumed.CompareAndSwap(false, true) {
			http.Error(w, "Invalid or expired sign-in request.", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		io.WriteString(w, `<!doctype html><html lang="en"><meta charset="utf-8"><title>Social Studio</title><h1>Social Studio</h1><p>Return to Social Studio to check your sign-in. You can close this tab.</p></html>`)
		go func() {
			// Let the browser receive its receipt, then release the port before
			// contacting Google. Never use identity or token fields in the callback.
			shutdown, stop := context.WithTimeout(ctx, time.Second)
			if srv.Shutdown(shutdown) != nil {
				srv.Close()
			}
			stop()
			if denied {
				p.finish(Identity{}, errCancelled)
				return
			}
			id, err := exchange(ctx, transport, clientID, secret, redirect, verifier, code, wantDrive)
			p.finish(id, err)
		}()
	})
	context.AfterFunc(ctx, func() { srv.Close(); p.Cancel() })
	go func() {
		if err := srv.Serve(ln); !errors.Is(err, http.ErrServerClosed) {
			p.Cancel()
		}
	}()
	return authorizeURL + "?" + q.Encode(), p, nil
}
