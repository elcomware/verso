package accountbridge

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/elcomware/social-studio/internal/collection"
)

// A private installation is bound to both the authenticated account and
// this device session. A missing network can never create an installation.
func (b *bridge) file(s session) string {
	return filepath.Join(b.dir, "profile-"+s.AccountID, "collection.cache")
}
func (b *bridge) forget(s session) {
	if b.dir != "" && validID.MatchString(s.AccountID) {
		_ = os.Remove(b.file(s))
	}
}
func packCipher(s session) (cipher.AEAD, error) {
	key := sha256.Sum256([]byte("studio/collection/v1/" + s.Token))
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return nil, err
	}
	return cipher.NewGCMWithRandomNonce(block)
}
func (b *bridge) cached(s session) (collection.Pack, bool) {
	var p collection.Pack
	if b.dir == "" || !s.valid() {
		return p, false
	}
	a, err := packCipher(s)
	if err != nil {
		return p, false
	}
	f, err := os.Open(b.file(s))
	if err != nil {
		return p, false
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, 950000))
	if err != nil {
		return p, false
	}
	plain, err := a.Open(nil, nil, data, []byte(b.remote.origin+s.AccountID))
	if err != nil || json.Unmarshal(plain, &p) != nil || !p.Valid(s.AccountID, time.Now().Unix()) {
		return collection.Pack{}, false
	}
	return p, true
}
func (b *bridge) install(s session, p collection.Pack) error {
	a, err := packCipher(s)
	if err != nil {
		return err
	}
	data, err := json.Marshal(p)
	if err != nil {
		return err
	}
	path := b.file(s)
	tmp, err := os.CreateTemp(filepath.Dir(path), ".resource-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.Write(a.Seal(nil, nil, data, []byte(b.remote.origin+s.AccountID)))
	closeErr := tmp.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(tmp.Name(), path)
}
func (b *bridge) collection(w http.ResponseWriter, r *http.Request) {
	s := b.active.session
	if r.URL.RawQuery != "" || !s.valid() {
		fail(w, 403)
		return
	}
	if r.Method == "DELETE" {
		if err := os.Remove(b.file(s)); err != nil && !os.IsNotExist(err) {
			fail(w, 500)
			return
		}
		w.WriteHeader(204)
		return
	}
	if r.Method != "GET" && r.Method != "POST" {
		fail(w, 400)
		return
	}
	previous, installed := b.cached(s)
	req, err := http.NewRequestWithContext(r.Context(), "GET", b.remote.origin+"/v1/collection", nil)
	if err != nil {
		fail(w, 503)
		return
	}
	resp, err := b.remote.client.Do(withToken(req, s))
	if resp != nil {
		defer resp.Body.Close()
	}
	offline := err != nil || resp.StatusCode >= 500
	var p collection.Pack
	if offline {
		if r.Method != "GET" || !installed || !s.valid() || previous.Until <= time.Now().Unix() {
			fail(w, 503)
			return
		}
		p = previous
	} else {
		if resp.StatusCode != 200 || json.NewDecoder(io.LimitReader(resp.Body, 940000)).Decode(&p) != nil || !p.Valid(s.AccountID, time.Now().Unix()) || !json.Valid(p.Catalogue) || !s.valid() {
			b.forget(s)
			fail(w, 403)
			return
		}
		p.Until = min(p.Until, s.Expiry.Unix(), time.Now().Add(8*time.Hour).Unix())
		if installed || r.Method == "POST" {
			if err = b.install(s, p); err != nil {
				b.forget(s)
				fail(w, 500)
				return
			}
			installed = true
		}
	}
	reply(w, 200, map[string]any{"catalogue": json.RawMessage(p.Catalogue), "installed": installed, "offline": offline, "until": p.Until})
}
func withToken(r *http.Request, s session) *http.Request {
	r.Header.Set("Authorization", "Bearer "+s.Token)
	return r
}
