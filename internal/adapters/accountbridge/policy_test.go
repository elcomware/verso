package accountbridge

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
)

func TestCatalogueRelay(t *testing.T) {
	// The four plan rows exceed the former 64 KiB transport limit. Exercise
	// both the account status route and the authenticated policy draft relay.
	p := plans.Default()
	p.Matrix[plans.Mini]["wizard"] = 0
	edit, err := json.Marshal(map[string]any{"base": 1, "preview": true, "draft": p})
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/free":
			_ = json.NewEncoder(w).Encode(map[string]any{"tier": "free", "matrix": p.Matrix, "policyVersion": 1})
		case "/v1/policy":
			raw, err := io.ReadAll(r.Body)
			if err != nil || !bytes.Equal(raw, edit) || r.Header.Get("Authorization") != "Bearer fixture" {
				t.Error("incomplete draft or missing authentication")
				http.Error(w, "invalid", 400)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"current": p, "version": 1})
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()
	client := remote{origin: server.URL, client: server.Client()}
	v, code := client.call(t.Context(), "free", "", nil)
	if code != 200 || !reflect.DeepEqual(v.Matrix, p.Matrix) {
		t.Fatal("incomplete status catalogue")
	}
	b := bridge{remote: client, active: &workspace{session: session{AccountID: strings.Repeat("a", 32), Email: "example@test.invalid", Token: "fixture", Expiry: time.Now().Add(time.Hour)}}}
	req := httptest.NewRequest("POST", "/api/account/policy", bytes.NewReader(edit))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	b.policy(w, req)
	var out struct {
		Current plans.Policy `json:"current"`
	}
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &out) != nil || !reflect.DeepEqual(out.Current, p) {
		t.Fatal("incomplete editor catalogue")
	}
}
