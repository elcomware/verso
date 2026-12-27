// Package preferences defines the small, explicit set of user settings which
// may leave this device. Never accept the local settings object wholesale.
package preferences

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
	"time"
	_ "time/tzdata"
	"unicode"
	"unicode/utf16"
	"unicode/utf8"
)

const Limit = 2048

type Values struct {
	Layout      string `json:"layout"`
	Sort        string `json:"sort"`
	Language    string `json:"language"`
	Zone        string `json:"zone"`
	Samples     bool   `json:"samples"`
	Confirm     bool   `json:"confirm"`
	DisplayName string `json:"displayName"`
}
type Record struct {
	Revision int64 `json:"revision"`
	*Values
}

var invalid = errors.New("invalid preference record")

func (v *Values) valid() bool {
	if v.Layout != "grid" && v.Layout != "list" {
		return false
	}
	switch v.Sort {
	case "Last edited", "Oldest first", "Name A–Z", "Name Z–A":
	default:
		return false
	}
	switch v.Language {
	case "en-GB", "fr-FR", "de-DE", "es-ES", "pt-PT", "ar":
	default:
		return false
	}
	if v.DisplayName != strings.TrimSpace(v.DisplayName) || len(utf16.Encode([]rune(v.DisplayName))) > 28 || strings.IndexFunc(v.DisplayName, unicode.IsControl) >= 0 {
		return false
	}
	if v.Zone == "" || v.Zone == "Local" || len(v.Zone) > 64 {
		return false
	}
	_, err := time.LoadLocation(v.Zone)
	return err == nil
}
func Request(r *http.Request) (Record, error) {
	media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || media != "application/json" || r.Header.Get("Content-Encoding") != "" {
		return Record{}, invalid
	}
	return Read(r.Body, false)
}

// An empty revision zero denotes a device with no saved settings yet.
// Reject partial writes, nulls, duplicate names, unknown fields and
// differently-cased lookalikes on both sides of the account bridge.
func Read(r io.Reader, allowEmpty bool) (Record, error) {
	raw, err := io.ReadAll(io.LimitReader(r, Limit+1))
	if err != nil || len(raw) > Limit || !utf8.Valid(raw) {
		return Record{}, invalid
	}
	d := json.NewDecoder(bytes.NewReader(raw))
	d.UseNumber()
	if token, err := d.Token(); err != nil || token != json.Delim('{') {
		return Record{}, invalid
	}
	fields := map[string]bool{}
	for d.More() {
		key, err := d.Token()
		k, ok := key.(string)
		if err != nil || !ok || fields[k] {
			return Record{}, invalid
		}
		fields[k] = true
		value, err := d.Token()
		if err != nil {
			return Record{}, invalid
		}
		switch k {
		case "revision":
			_, ok = value.(json.Number)
		case "layout", "sort", "language", "zone", "displayName":
			_, ok = value.(string)
		case "samples", "confirm":
			_, ok = value.(bool)
		default:
			return Record{}, invalid
		}
		if !ok {
			return Record{}, invalid
		}
	}
	token, err := d.Token()
	var v Record
	if err != nil || token != json.Delim('}') || !fields["revision"] || json.Unmarshal(raw, &v) != nil || v.Revision < 0 || v.Revision > 9007199254740990 {
		return Record{}, invalid
	}
	if allowEmpty && len(fields) == 1 && v.Revision == 0 {
		return v, nil
	}
	if len(fields) != 8 || v.Values == nil || !v.Values.valid() {
		return Record{}, invalid
	}
	return v, nil
}
