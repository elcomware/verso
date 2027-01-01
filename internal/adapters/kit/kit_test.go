package kit

import (
	"bytes"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/jpeg"
	"image/png"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	_ "modernc.org/sqlite"
)

const empty = `{"brand":null,"packs":[]}`

func open(t *testing.T, path string) (*http.ServeMux, *sql.DB) {
	t.Helper()
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	mux := http.NewServeMux()
	if err = Mount(mux, db); err != nil {
		t.Fatal(err)
	}
	return mux, db
}

func request(t *testing.T, h http.Handler, method, body string, want int) string {
	t.Helper()
	r := httptest.NewRequest(method, "/api/kits", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json; charset=utf-8")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != want || w.Header().Get("Cache-Control") != "no-store" || !json.Valid(w.Body.Bytes()) {
		t.Fatalf("status %d, want %d", w.Code, want)
	}
	return w.Body.String()
}

func encoded(t *testing.T, prefix string, width int) string {
	t.Helper()
	var data bytes.Buffer
	img := image.NewRGBA(image.Rect(0, 0, width, 2))
	var err error
	if prefix == logoPrefix {
		err = png.Encode(&data, img)
	} else {
		err = jpeg.Encode(&data, img, nil)
	}
	if err != nil {
		t.Fatal(err)
	}
	return prefix + base64.StdEncoding.EncodeToString(data.Bytes())
}

func TestDurableAndAtomic(t *testing.T) {
	path := filepath.Join(t.TempDir(), "studio.db")
	h, db := open(t, path)
	if request(t, h, "GET", "", 200) != empty {
		t.Fatal("expected empty library")
	}
	pngURL := encoded(t, logoPrefix, 2)
	jpgURL := encoded(t, backgroundPrefix, 2)
	b := `{"name":"Atelier","logo":"` + pngURL + `","accent":"#84Af05","ink":"#113355","paper":"#fefefe","font":"Inter"}`
	bg := `{"name":"Dusk","src":"` + jpgURL + `"}`
	p := `{"id":"brand_2-A","name":"Lomé","backgrounds":[` + bg + `]}`
	body := `{"brand":` + b + `,"packs":[` + p + `]}`
	if request(t, h, "PUT", body, 200) != body {
		t.Fatal("unexpected saved library")
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	h, _ = open(t, path)
	if request(t, h, "GET", "", 200) != body {
		t.Fatal("could not reopen library")
	}
	for _, bad := range []string{
		"{}", empty + empty, `{"brand":null,"packs":null}`, `{"packs":[]}`,
		strings.Replace(body, "Inter", "Arial", 1),
		strings.Replace(body, "#84Af05", "#123", 1),
		strings.Replace(body, "Atelier", " ", 1),
		strings.Replace(body, "Dusk", strings.Repeat("é", 81), 1),
		strings.Replace(body, "brand_2-A", "invalid/id", 1),
		strings.Replace(body, p, p+","+p, 1),
		strings.Replace(body, p, strings.Repeat(p+",", 10)+p, 1),
		strings.Replace(body, bg, strings.Repeat(bg+",", 20)+bg, 1),
		strings.Replace(body, pngURL, "https://example.invalid/a.png", 1),
		strings.Replace(body, pngURL, encoded(t, logoPrefix, maxSide+1), 1),
		strings.Replace(body, pngURL, logoPrefix+strings.TrimPrefix(jpgURL, backgroundPrefix), 1),
		strings.Replace(body, jpgURL, backgroundPrefix+strings.TrimPrefix(pngURL, logoPrefix), 1),
		strings.Replace(body, jpgURL, jpgURL[:len(jpgURL)-12], 1),
		strings.Replace(body, jpgURL, backgroundPrefix+"bad?", 1),
		strings.Replace(body, `"logo":`, `"unexpected":`, 1),
	} {
		request(t, h, "PUT", bad, 400)
	}
	request(t, h, "PUT", strings.Repeat(" ", maxBytes)+empty, 413)
	if request(t, h, "GET", "", 200) != body {
		t.Fatal("invalid write changed stored data")
	}
	withoutLogo := strings.Replace(strings.Replace(body, pngURL, "", 1), "Inter", "Montserrat", 1)
	request(t, h, "PUT", withoutLogo, 200)
	request(t, h, "PUT", empty, 200)
	if request(t, h, "GET", "", 200) != empty {
		t.Fatal("reset failed")
	}
}

func TestPackRevisions(t *testing.T) {
	path := filepath.Join(t.TempDir(), "studio.db")
	h, db := open(t, path)
	jpg := encoded(t, backgroundPrefix, 4)
	first := `{"version":1,"name":"Dusk","backgrounds":[{"name":"Dusk","src":"` + jpg + `"}]}`
	second := `{"id":"A","version":2,"previous":` + first + `,"name":"Dawn","backgrounds":[{"name":"Dawn","src":"` + jpg + `"}]}`
	upgraded := `{"brand":null,"packs":[` + second + `]}`
	if request(t, h, "POST", upgraded, 200) != upgraded || request(t, h, "GET", "", 200) != empty {
		t.Fatal("preview wrote to database")
	}
	request(t, h, "PUT", upgraded, 200)
	for _, bad := range []string{
		strings.Replace(upgraded, `"version":2`, `"version":1`, 1),
		strings.Replace(upgraded, `"version":2`, `"version":2147483648`, 1),
		strings.Replace(upgraded, `"version":1`, `"version":0`, 1),
		strings.Replace(upgraded, jpg, jpg[:len(jpg)-20], 1),
		strings.Replace(upgraded, first, second, 1),
		upgraded[:len(upgraded)/2],
	} {
		request(t, h, "PUT", bad, 400)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	h, _ = open(t, path)
	if request(t, h, "GET", "", 200) != upgraded {
		t.Fatal("invalid transfer destroyed rollback snapshot")
	}
}

func TestExtraSwatchesStoredAndValidated(t *testing.T) {
	path := filepath.Join(t.TempDir(), "studio.db")
	h, db := open(t, path)
	body := `{"brand":{"name":"Atelier","logo":"","accent":"#84Af05","ink":"#113355","paper":"#fefefe","font":"Inter","extraSwatches":["#ABCDEF","#123456"]},"packs":[]}`
	if got := request(t, h, "PUT", body, 200); !strings.Contains(got, `"extraSwatches":["#ABCDEF","#123456"]`) {
		t.Fatal("swatches lost")
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	h, _ = open(t, path)
	if got := request(t, h, "GET", "", 200); !strings.Contains(got, `"extraSwatches":["#ABCDEF","#123456"]`) {
		t.Fatal("swatches lost on reopen")
	}
	for _, replacement := range []string{`["#123"]`, `["#ABCDEF","#abcdef"]`, `["#113355"]`, `["red"]`, `42`} {
		request(t, h, "PUT", strings.Replace(body, `["#ABCDEF","#123456"]`, replacement, 1), 400)
	}
	if got := request(t, h, "GET", "", 200); !strings.Contains(got, `"extraSwatches":["#ABCDEF","#123456"]`) {
		t.Fatal("invalid write changed swatches")
	}
}

func TestLabelStyleStoredAndValidated(t *testing.T) {
	path := filepath.Join(t.TempDir(), "studio.db")
	h, db := open(t, path)
	style := `{"face":"Mono","bold":false}`
	body := `{"brand":{"name":"Atelier","logo":"","accent":"#84Af05","ink":"#113355","paper":"#fefefe","font":"Inter","labelStyle":` + style + `},"packs":[]}`
	if got := request(t, h, "PUT", body, 200); !strings.Contains(got, `"labelStyle":`+style) {
		t.Fatal("label style lost")
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	h, _ = open(t, path)
	if got := request(t, h, "GET", "", 200); !strings.Contains(got, `"labelStyle":`+style) {
		t.Fatal("label style lost on reopen")
	}
	for _, replacement := range []string{`{}`, `{"face":"Mono"}`, `{"face":"invalid","bold":true}`, `{"face":"Mono","bold":0}`, `{"face":"Mono","bold":false,"example":"unsupported"}`} {
		request(t, h, "PUT", strings.Replace(body, style, replacement, 1), 400)
	}
	if got := request(t, h, "GET", "", 200); !strings.Contains(got, `"labelStyle":`+style) {
		t.Fatal("invalid write changed label style")
	}
}
