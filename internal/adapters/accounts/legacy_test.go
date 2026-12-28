package accounts

import (
	"archive/zip"
	"bytes"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestArchiveIntegrity(t *testing.T) {
	path := filepath.Join(t.TempDir(), "damaged.zip")
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	w := zip.NewWriter(f)
	for _, m := range originalMarks {
		entry, err := w.Create("elcomware_brand_assets/logos/color/" + m.file)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = entry.Write([]byte("different")); err != nil {
			t.Fatal(err)
		}
	}
	if err = w.Close(); err != nil {
		t.Fatal(err)
	}
	if err = f.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err = readMarks(path); err == nil {
		t.Fatal("accepted altered resource")
	}
	if path = os.Getenv("STUDIO_TEST_PRIVATE_ARCHIVE"); path != "" {
		if marks, err := readMarks(path); err != nil || len(marks) != 3 {
			t.Fatal("archive mismatch", err)
		}
	}
}

func TestLegacyEntitlement(t *testing.T) {
	f := setup(t)
	one := f.login("first@example.test", "phone")
	two := f.login("second@example.test", "desktop")
	f.s.owner = two.AccountID
	fetch := func(token string, want int) {
		t.Helper()
		req := httptest.NewRequest("GET", "/v1/legacy-marks", nil)
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		f.s.ServeHTTP(w, req)
		if w.Code != want || w.Header().Get("Cache-Control") != "no-store" || bytes.Contains(w.Body.Bytes(), []byte("marks")) != (want == 200) {
			t.Fatalf("got %d, expected %d", w.Code, want)
		}
	}
	run := func(query string, args ...any) {
		if _, err := f.s.db.Exec(query, args...); err != nil {
			t.Fatal(err)
		}
	}
	fetch("", 401)
	fetch(one.Token, 404)
	run("INSERT INTO private_pack_grants(account,until) VALUES(?,?)", one.AccountID, f.now.Unix()+60)
	fetch(one.Token, 404)
	f.s.marks = [][]byte{{1}, {2}, {3}}
	fetch(one.Token, 200)
	fetch(two.Token, 404)
	run("UPDATE private_pack_grants SET until=?", f.now.Unix())
	fetch(one.Token, 404)
	run("UPDATE private_pack_grants SET until=?", f.now.Unix()+100)
	fetch(one.Token, 200)
	run("DELETE FROM private_pack_grants")
	fetch(one.Token, 404)
}
