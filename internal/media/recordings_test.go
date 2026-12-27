package media

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/elcomware/social-studio/internal/media/core"
)

func TestRecordingSelectionAndCredit(t *testing.T) {
	hits := 0
	wav := "RIFF1234WAVEfmt " + strings.Repeat("x", 48)
	mux := http.NewServeMux()
	mount(mux, credentials{}, fake(func(r *http.Request) *http.Response {
		if r.Header.Get("Authorization") != "" {
			t.Error("anonymous search should not send credentials")
		}
		switch r.URL.Host {
		case "commons.wikimedia.org":
			if r.URL.Query().Get("gsrsearch") != "wheel filetype:audio" {
				t.Error("incorrect search")
			}
			return response(200, `{"query":{"pages":[
     {"title":"File:Wheel.wav","pageid":27,"imageinfo":[{"url":"https://upload.wikimedia.org/wikipedia/commons/a/ab/Wheel.wav","mime":"audio/wav","size":64,"extmetadata":{"Artist":{"value":"Jane"},"LicenseShortName":{"value":"CC BY 4.0"},"LicenseUrl":{"value":"https://creativecommons.org/licenses/by/4.0/"}}}]},
     {"title":"File:Rights.ogg","pageid":47,"imageinfo":[{"url":"https://upload.wikimedia.org/wikipedia/commons/a/ab/Rights.ogg","mime":"audio/ogg","size":12,"extmetadata":{"LicenseShortName":{"value":"CC BY-NC 4.0"}}}]},
     {"title":"File:Large.wav","pageid":53,"imageinfo":[{"url":"https://upload.wikimedia.org/wikipedia/commons/a/ab/Large.wav","mime":"audio/wav","size":25000000,"extmetadata":{"LicenseShortName":{"value":"CC0 1.0"}}}]}
    ]}}`)
		case "upload.wikimedia.org":
			hits++
			return response(200, wav)
		default:
			t.Error("unapproved provider")
			return response(500, "")
		}
	}))
	body := call(t, mux, "recordings?q=wheel&kind=audio&page=1&license=all", "", 200)
	var result struct{ Items []core.Item }
	if json.Unmarshal([]byte(body), &result) != nil || len(result.Items) != 1 || !strings.Contains(result.Items[0].Attribution, "Jane") || !strings.Contains(result.Items[0].Attribution, "CC BY 4.0") || hits != 0 || strings.Contains(body, "upload.wikimedia.org") {
		t.Fatal(body)
	}
	token := result.Items[0].ID
	out := call(t, mux, "recordings/"+token, "", 200)
	if !strings.Contains(out, "audio/wav") || hits != 1 {
		t.Fatal(out)
	}
	call(t, mux, "import", `{"id":"`+token+`"}`, 410)
	call(t, mux, "recordings/no-such-id", "", 410)
	call(t, mux, "recordings?q=wheel&kind=audio&page=1&license=stock", "", 400)
}
