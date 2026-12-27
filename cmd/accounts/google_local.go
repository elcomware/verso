package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"slices"
	"unicode/utf8"

	"github.com/elcomware/social-studio/internal/accounts"
	"github.com/elcomware/social-studio/internal/plans"
)

type googleWeb struct {
	id, secret, callback string
}

const testDatabase = "google-local-test.db"

var badGoogleFile = errors.New("use a private Google Web client JSON file (chmod 600) with the exact redirect URI " + accounts.GoogleLocalCallback)

// Read the original download without copying it to the app or importing
// provider endpoints. Only the fixed Google endpoints are ever contacted.
func readGoogleWeb(path string) (googleWeb, error) {
	const limit = 64 << 10
	before, err := os.Lstat(path)
	if err != nil || !before.Mode().IsRegular() || before.Mode().Perm() != 0600 || before.Size() > limit {
		return googleWeb{}, badGoogleFile
	}
	f, err := os.Open(path)
	if err != nil {
		return googleWeb{}, badGoogleFile
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !os.SameFile(before, info) || info.Mode().Perm() != 0600 {
		return googleWeb{}, badGoogleFile
	}
	raw, err := io.ReadAll(io.LimitReader(f, limit+1))
	if err != nil || len(raw) > limit || !utf8.Valid(raw) {
		return googleWeb{}, badGoogleFile
	}
	top, ok := googleObject(raw)
	if !ok || len(top) != 1 {
		return googleWeb{}, badGoogleFile
	}
	web, ok := googleObject(top["web"])
	var redirects []string
	c := googleWeb{callback: accounts.GoogleLocalCallback}
	if !ok || json.Unmarshal(web["client_id"], &c.id) != nil || json.Unmarshal(web["client_secret"], &c.secret) != nil ||
		c.id == "" || c.secret == "" || json.Unmarshal(web["redirect_uris"], &redirects) != nil || !slices.Contains(redirects, c.callback) {
		return googleWeb{}, badGoogleFile
	}
	return c, nil
}

// Preserve Google metadata without accepting duplicate credential fields.
func googleObject(raw []byte) (map[string]json.RawMessage, bool) {
	d := json.NewDecoder(bytes.NewReader(raw))
	if t, e := d.Token(); e != nil || t != json.Delim('{') {
		return nil, false
	}
	fields := make(map[string]json.RawMessage)
	for d.More() {
		key, e := d.Token()
		k, ok := key.(string)
		var v json.RawMessage
		if e != nil || !ok || fields[k] != nil || d.Decode(&v) != nil {
			return nil, false
		}
		fields[k] = v
	}
	t, e := d.Token()
	return fields, e == nil && t == json.Delim('}') && d.Decode(new(any)) == io.EOF
}

func googleSettings(local bool, path, listen string, sender accounts.Sender) (googleWeb, error) {
	env := func(name string) string { return os.Getenv("STUDIO_ACCOUNTS_" + name) }
	c := googleWeb{env("GOOGLE_CLIENT_ID"), env("GOOGLE_CLIENT_SECRET"), env("GOOGLE_CALLBACK")}
	if !local {
		if path != "" {
			return googleWeb{}, errors.New("-google-local-json requires -google-local-test")
		}
		return c, nil
	}
	d, ok := sender.(outbox)
	if !ok || d == "" || listen != accounts.GoogleLocalListen || os.Getenv("STUDIO_FREEMIUS_SANDBOX") != "true" {
		return googleWeb{}, errors.New("-google-local-test requires 127.0.0.1:7892, STUDIO_FREEMIUS_SANDBOX=true and a private STUDIO_ACCOUNTS_DEV_OUTBOX")
	}
	if env("PLAN_OWNER_ID") != "" || env("PRIVATE_ARCHIVE") != "" || env("OFFER_DRAFTS") != "" || env("ANNUAL_SANDBOX") != "" || env("FREEMIUS_TOKEN") != "" ||
		os.Getenv("STUDIO_FREEMIUS_PRODUCT_ID") != "" || os.Getenv("STUDIO_FREEMIUS_CHECKOUT_PLAN_ID") != "" || plans.FreemiusIDs(os.Getenv) != (plans.IDs{}) {
		return googleWeb{}, errors.New("remove payment and private operator settings before local Google testing")
	}
	if path != "" {
		if c != (googleWeb{}) {
			return googleWeb{}, errors.New("do not combine -google-local-json with Google web environment settings")
		}
		return readGoogleWeb(path)
	}
	if c.callback != accounts.GoogleLocalCallback || c.id == "" || c.secret == "" {
		return googleWeb{}, errors.New("provide -google-local-json or a Web client with exact callback " + accounts.GoogleLocalCallback)
	}
	return c, nil
}

func (c googleWeb) configure(h http.Handler, local bool, listen string) error {
	if local {
		return accounts.ConfigureGoogleLocalTest(h, c.id, c.secret, c.callback, listen)
	}
	return accounts.ConfigureGoogle(h, c.id, c.secret, c.callback)
}
