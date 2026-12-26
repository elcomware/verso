package kit

import (
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func TestApprovedVersionsPersistAndCannotBeReplaced(t *testing.T) {
	path := filepath.Join(t.TempDir(), "studio.db")
	h, db := open(t, path)
	if err := MountReleases(h, db); err != nil {
		t.Fatal(err)
	}
	call := func(method, suffix, body string, code int) string {
		t.Helper()
		r := httptest.NewRequest(method, "/api/kit-releases"+suffix, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != code {
			t.Fatalf("%d %s", w.Code, w.Body)
		}
		return w.Body.String()
	}
	b := `{"name":"Atelier","logo":"","accent":"#84Af05","ink":"#113355","paper":"#fefefe","font":"Inter"}`
	v1 := `{"base":0,"brand":` + b + `}`
	v2 := strings.Replace(strings.Replace(v1, "Atelier", "Bureau", 1), "base\":0", "base\":1", 1)
	for _, bad := range []string{v1 + "{}", `{"brand":` + b + `}`, strings.Replace(v1, `"logo":""`, `"logo":"bad"`, 1), strings.Replace(v1, `"base":0`, `"version":1`, 1), `{"base":0,"brand":null}`} {
		call("POST", "", bad, 400)
	}
	call("POST", "", v1, 201)
	call("POST", "", strings.Replace(v1, `"base":0`, `"base":1`, 1), 409)
	call("POST", "", v2, 201)
	call("POST", "", v1, 409)
	call("POST", "/1", v2, 405)
	call("GET", "/3", "", 404)
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	h, db = open(t, path)
	if err := MountReleases(h, db); err != nil {
		t.Fatal(err)
	}
	if got := call("GET", "", "", 200); got != `[{"version":2,"name":"Bureau"},{"version":1,"name":"Atelier"}]` {
		t.Fatal(got)
	}
	if got := call("GET", "/1", "", 200); got != b {
		t.Fatal(got)
	}
	if got := request(t, h, "GET", "", 200); got != empty {
		t.Fatal("release replaced personal default")
	}
}
