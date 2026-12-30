package articles

import (
	"encoding/base64"
	"strings"
)

// Inline excerpts share the 4 MiB document budget. Bound and check container
// structure here; actual codec support is checked by the playback host.
func validRecording(kind, src string) bool {
	prefix := "data:audio/wav;base64,"
	if kind == "video" {
		prefix = "data:video/mp4;base64,"
	} else if kind != "audio" {
		return false
	}
	if len(src) > 3<<20 || !strings.HasPrefix(src, prefix) || strings.ContainsAny(src, "\r\n") {
		return false
	}
	b, err := base64.StdEncoding.Strict().DecodeString(src[len(prefix):])
	if err != nil || len(b) < 44 {
		return false
	}
	little := func(p []byte) int64 {
		return int64(p[0]) | int64(p[1])<<8 | int64(p[2])<<16 | int64(p[3])<<24
	}
	wav := kind == "audio"
	if wav {
		if string(b[:4]) != "RIFF" || little(b[4:]) != int64(len(b))-8 || string(b[8:12]) != "WAVE" {
			return false
		}
		b = b[12:]
	} else if string(b[4:8]) != "ftyp" {
		return false
	}
	var header, payload bool
	for count := 0; len(b) > 0; count++ {
		if len(b) < 8 || count >= 1024 {
			return false
		}
		n := int64(b[0])<<24 | int64(b[1])<<16 | int64(b[2])<<8 | int64(b[3])
		if wav {
			size := little(b[4:])
			n = 8 + size + size%2
			header = header || string(b[:4]) == "fmt " && size >= 16
			payload = payload || string(b[:4]) == "data" && size > 0
		} else {
			header = header || string(b[4:8]) == "moov" && n > 8
			payload = payload || string(b[4:8]) == "mdat" && n > 8
		}
		if n < 8 || n > int64(len(b)) {
			return false
		}
		b = b[n:]
	}
	return header && payload
}
