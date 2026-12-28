package accountbridge

import (
	"bytes"
	"encoding/json"
	"image/png"
	"io"
	"net/http"
)

// Always recheck the current authenticated workspace. Do not store the
// response in project JSON, editor leases, preferences or the image cache.
func (b *bridge) legacy(w http.ResponseWriter, r *http.Request) {
	s := b.active.session
	if r.Method != "GET" || r.URL.RawQuery != "" || !s.valid() {
		fail(w, 403)
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), "GET", b.remote.origin+"/v1/legacy-marks", nil)
	if err != nil {
		fail(w, 503)
		return
	}
	req.Header.Set("Authorization", "Bearer "+s.Token)
	resp, err := b.remote.client.Do(req)
	if err != nil || resp.StatusCode >= 500 {
		if resp != nil {
			resp.Body.Close()
		}
		if pack, ok := b.cached(s); ok {
			reply(w, 200, pack.Marks)
			return
		}
		fail(w, 503)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		b.forget(s)
		fail(w, 403)
		return
	}
	var result struct {
		AccountID string   `json:"accountId"`
		Marks     [][]byte `json:"marks"`
	}
	if json.NewDecoder(io.LimitReader(resp.Body, 850000)).Decode(&result) != nil || result.AccountID != s.AccountID || len(result.Marks) != 3 || !s.valid() {
		b.forget(s)
		fail(w, 403)
		return
	}
	for _, m := range result.Marks {
		conf, err := png.DecodeConfig(bytes.NewReader(m))
		if err != nil || len(m) > 200000 || conf.Width > 4096 || conf.Height > 4096 {
			fail(w, 503)
			return
		}
	}
	reply(w, 200, result.Marks)
}
