package preferences

import (
	"strings"
	"testing"
)

func TestStrictFields(t *testing.T) {
	raw := `{"revision":0,"layout":"grid","sort":"Oldest first","language":"ar","zone":"UTC","samples":false,"confirm":true,"displayName":""}`
	if _, err := Read(strings.NewReader(raw), false); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{
		`{"revision":0}`, raw + raw,
		strings.Replace(raw, "UTC", "Invalid/Zone", 1),
		strings.Replace(raw, "grid", "other", 1),
		strings.Replace(raw, `"ar"`, `"xx-TEST"`, 1),
		strings.Replace(raw, "false", "null", 1),
		strings.Replace(raw, "true", `"true"`, 1),
		strings.Replace(raw, "layout", "Layout", 1),
		strings.Replace(raw, `"revision":0`, `"revision":-1`, 1),
		strings.Replace(raw, `"confirm":true,`, "", 1),
		strings.Replace(raw, `""`, `"`+strings.Repeat("A", 29)+`"`, 1),
		strings.Replace(raw, "{", `{"revision":2,`, 1),
		strings.Replace(raw, "{", `{"avatar":"data:",`, 1),
		strings.Replace(raw, "{", `{"token":"skip",`, 1),
		strings.Replace(raw, "{", `{"publishAt":0,`, 1),
	} {
		if _, err := Read(strings.NewReader(bad), false); err == nil {
			t.Fatal("invalid settings accepted", bad)
		}
	}
}
