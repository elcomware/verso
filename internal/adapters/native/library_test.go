package native

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestAssetLocation(t *testing.T) {
	root, dest := t.TempDir(), t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "library", "blobs"), 0700); err != nil {
		t.Fatal(err)
	}
	service := NewLibrary(root, nil, func() (string, error) { return dest, nil })
	changeAt := func(c change, ok bool) map[string]any {
		t.Helper()
		data, err := json.Marshal(c)
		if err != nil {
			t.Fatal(err)
		}
		res := httptest.NewRecorder()
		service.ServeHTTP(res, httptest.NewRequest(http.MethodPut, "/api/device-library", bytes.NewReader(data)))
		if (res.Code == 200) != ok {
			t.Fatalf("%v: unexpected %d", c.Op, res.Code)
		}
		var answer map[string]any
		if ok && c.Op != "write" {
			if err := json.Unmarshal(res.Body.Bytes(), &answer); err != nil {
				t.Fatal(err)
			}
		}
		return answer
	}
	cancel := changeAt(change{Op: "choose"}, true)
	selected := changeAt(change{Op: "choose"}, true)
	if entries, err := os.ReadDir(dest); err != nil || len(entries) > 0 {
		t.Fatal("selection alone created files")
	}
	changeAt(change{Op: "create", ID: cancel["id"].(string)}, false)
	changeAt(change{Op: "create", ID: selected["id"].(string), Total: 1 << 60}, false)
	id := changeAt(change{Op: "choose"}, true)["id"].(string)
	actual := changeAt(change{Op: "create", ID: id, Total: 1}, true)["name"].(string)
	changeAt(change{Op: "create", ID: id, Total: 1}, false)
	payload := bytes.Repeat([]byte{'x'}, maxChunk+7)
	hash := fmt.Sprintf("%x", sha256.Sum256(payload))
	write := change{Op: "write", ID: id, Digest: hash, Total: int64(len(payload)), Data: payload[:maxChunk]}
	changeAt(write, true)
	if _, err := os.Stat(filepath.Join(actual, hash)); !os.IsNotExist(err) {
		t.Fatal("exposed unverified asset")
	}
	write.Offset = 10
	write.Data = payload[maxChunk:]
	changeAt(write, false)
	write.Offset = maxChunk
	changeAt(write, true)
	service = NewLibrary(root, nil, nil)
	check := func(code int) {
		t.Helper()
		out := httptest.NewRecorder()
		service.ServeHTTP(out, httptest.NewRequest("GET", "/api/device-library?id="+id+"&check=1", nil))
		if out.Code != code {
			t.Fatalf("folder status %d, want %d", out.Code, code)
		}
	}
	check(200)
	read := func(handler http.Handler, offset string, ok bool) []byte {
		t.Helper()
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, httptest.NewRequest(http.MethodGet, "/api/device-library?id="+id+"&digest="+hash+"&offset="+offset, nil))
		if (res.Code == 200) != ok {
			t.Fatalf("unexpected %d", res.Code)
		}
		var data struct{ Data []byte }
		if err := json.Unmarshal(res.Body.Bytes(), &data); err != nil {
			t.Fatal(err)
		}
		return data.Data
	}
	if !bytes.Equal(append(read(service, "0", true), read(service, fmt.Sprint(maxChunk), true)...), payload) {
		t.Fatal("corrupted round trip")
	}
	read(NewLibrary(t.TempDir(), nil, nil), "0", false)
	read(service, "-1", false)
	bad := change{Op: "write", ID: id, Digest: strings.Repeat("a", 64), Total: 1, Data: []byte{'a'}}
	changeAt(bad, false)
	if _, err := os.Stat(filepath.Join(actual, bad.Digest)); !os.IsNotExist(err) {
		t.Fatal("exposed corrupt asset")
	}
	bad.Digest = "../studio.db"
	changeAt(bad, false)
	if err := os.Rename(actual, actual+"-old"); err != nil {
		t.Fatal(err)
	}
	read(service, "0", false)
	check(409)
	if err := os.Symlink(actual+"-old", actual); err == nil {
		read(service, "0", false)
	}
	reply := httptest.NewRecorder()
	NewLibrary(root, nil, func() (string, error) { return "", nil }).ServeHTTP(reply, httptest.NewRequest("PUT", "/api/device-library", strings.NewReader(`{"op":"choose"}`)))
	body, _ := io.ReadAll(reply.Result().Body)
	if reply.Code != 200 || !bytes.Contains(body, []byte("cancel")) {
		t.Fatal("picker cancel")
	}
}
