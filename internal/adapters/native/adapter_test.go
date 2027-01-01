package native

import (
	"context"
	"encoding/base64"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"
)

func TestDispatch(t *testing.T) {
	for _, tc := range []struct{ method, route, body string }{
		{"GET", "/api/health", ""},
		{"GET", "/api/projects", ""},
		{"GET", "/api/projects/first", ""},
		{"PUT", "/api/projects/first", `{"title":"One"}`},
		{"DELETE", "/api/projects/first", ""},
		{"GET", "/api/channels", ""},
		{"GET", "/api/deliveries", ""},
		{"GET", "/api/deliveries/123/media", ""},
		{"POST", "/api/deliveries", `{"title":"Post"}`},
		{"DELETE", "/api/deliveries/123", ""},
	} {
		t.Run(tc.method+" "+tc.route, func(t *testing.T) {
			handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.RequestURI() != tc.route || r.Host != "localhost" || r.Method != tc.method {
					t.Fatalf("unexpected request %v", r)
				}
				if r.Header.Get("Cookie") != "" || r.Header.Get("If-Match") != "5" || r.Header.Get("X-Studio-Workspace") != "generation" {
					t.Fatalf("unexpected request headers %v", r.Header)
				}
				if body, err := io.ReadAll(r.Body); err != nil || string(body) != tc.body {
					t.Fatalf("bad body %q (%v)", body, err)
				}
				w.Header().Set("Content-Type", "application/json")
				w.Header().Set("X-Studio-Workspace", "generation")
				w.WriteHeader(http.StatusConflict)
				io.WriteString(w, `{"error":"conflict"}`)
			})
			reply, err := Dispatch(context.Background(), handler, tc.method, tc.route, tc.body,
				map[string]string{"cookie": "other", "if-match": "5", "x-studio-workspace": "generation"})
			if err != nil || reply.Status != http.StatusConflict || reply.Body != `{"error":"conflict"}` || reply.Headers["Content-Type"] != "application/json" || reply.Headers["X-Studio-Workspace"] != "generation" {
				t.Fatalf("unexpected reply %+v (%v)", reply, err)
			}
		})
	}
}

func TestRejectInvalidRequests(t *testing.T) {
	for _, tc := range []struct{ method, route, body string }{
		{"GET", "https://example.org/api/projects", ""},
		{"GET", "//example.org/api/health", ""},
		{"GET", "/", ""},
		{"GET", "/api/%2e%2e/other", ""},
		{"CONNECT", "/api/health", ""},
		{"PUT", "/api/projects/123", strings.Repeat("a", (16<<20)+1)},
	} {
		if _, err := Dispatch(context.Background(), nil, tc.method, tc.route, tc.body, nil); err == nil {
			t.Errorf("accepted %s %s", tc.method, tc.route)
		}
	}
}

func TestExportTransaction(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "post.png")
	if err := os.WriteFile(path, []byte("older"), 0600); err != nil {
		t.Fatal(err)
	}
	out := Exporter{Choose: func(string) (string, error) { return path, nil }}
	chunk := base64.StdEncoding.EncodeToString([]byte("new"))
	begin := func() {
		t.Helper()
		if ok, err := out.Begin("post.png", 6); !ok || err != nil {
			t.Fatalf("begin: %v", err)
		}
		if err := out.Append(0, chunk); err != nil {
			t.Fatal(err)
		}
	}
	check := func(expected string) {
		t.Helper()
		b, err := os.ReadFile(path)
		if err != nil || string(b) != expected {
			t.Fatalf("unexpected file %q (%v)", b, err)
		}
		entries, err := os.ReadDir(dir)
		if err != nil || len(entries) != 1 {
			t.Fatalf("stale temporary files: %v (%v)", entries, err)
		}
	}
	begin()
	if ok, err := out.Begin("again.png", 1); ok || err == nil {
		t.Fatal("allowed simultaneous export")
	}
	if err := out.Append(0, chunk); err == nil {
		t.Fatal("accepted duplicate chunk")
	}
	if err := out.Append(3, "bad"); err == nil {
		t.Fatal("accepted bad base64")
	}
	if _, err := out.Finish(); err == nil {
		t.Fatal("accepted incomplete export")
	}
	out.Abort()
	check("older")
	begin()
	if err := out.Append(3, chunk); err != nil {
		t.Fatal(err)
	}
	if result, err := out.Finish(); err != nil || result != "saved" {
		t.Fatalf("%s %v", result, err)
	}
	check("newnew")
}

func TestMobileHandoff(t *testing.T) {
	dir := t.TempDir()
	old := filepath.Join(dir, "exports", "handoff-old")
	if err := os.MkdirAll(old, 0700); err != nil {
		t.Fatal(err)
	}
	past := time.Now().Add(-25 * time.Hour)
	if err := os.Chtimes(old, past, past); err != nil {
		t.Fatal(err)
	}
	called := false
	out := Exporter{Choose: ShareFolder(dir), Share: func(path, mime string) error {
		called = true
		if filepath.Base(path) != "Post 1.mp4" || filepath.Dir(filepath.Dir(path)) != filepath.Join(dir, "exports") || mime != "video/mp4" {
			t.Fatalf("unexpected handoff %s %s", path, mime)
		}
		b, err := os.ReadFile(path)
		if err != nil || string(b) != "abc" {
			t.Fatalf("unexpected file %s %v", b, err)
		}
		return nil
	}}
	if _, err := os.Stat(old); !os.IsNotExist(err) {
		t.Fatalf("previous handoff retained: %v", err)
	}
	if ok, err := out.Begin("Post 1.mp4", 3); !ok || err != nil {
		t.Fatalf("begin: %v", err)
	}
	if err := out.Append(0, "YWJj"); err != nil {
		t.Fatal(err)
	}
	if result, err := out.Finish(); result != "shared" || err != nil || !called {
		t.Fatalf("%s %v", result, err)
	}
}

func TestRejectInvalidExports(t *testing.T) {
	out := Exporter{}
	for _, name := range []string{"../post.png", "a\\b.zip", "file:post.png", "post", "file.exe", ""} {
		if ok, err := out.Begin(name, 3); err == nil || ok {
			t.Errorf("accepted %q", name)
		}
	}
	if ok, err := out.Begin("post.png", 0); err == nil || ok {
		t.Fatal("empty export")
	}
	out.Choose = func(string) (string, error) { return "", nil }
	if ok, err := out.Begin("post.png", 3); err != nil || ok {
		t.Fatal("file dialog cancellation should succeed without creating a file")
	}
}

func TestCancelledFilePickerDoesNotBeginExport(t *testing.T) {
	out := Exporter{Choose: func(string) (string, error) { return "", context.Canceled }}
	if ok, err := out.Begin("design.png", 4); err != nil || ok || out.temp != nil {
		t.Fatal("cancelled file picker should not stage a file", ok, err)
	}
}

func TestNoImplicitOverwrite(t *testing.T) {
	path := filepath.Join(t.TempDir(), "design")
	if err := os.WriteFile(path+".jpg", []byte("existing"), 0600); err != nil {
		t.Fatal(err)
	}
	out := Exporter{Choose: func(string) (string, error) { return path, nil }}
	if ok, err := out.Begin("design.jpg", 3); ok || err == nil {
		t.Fatal("allowed replacing a destination the user did not choose")
	}
}

func TestDismissedHandoffClearsTemporaryFileAndAllowsRetry(t *testing.T) {
	for _, item := range []struct{ name, mime string }{
		{"Page 1.jpg", "image/jpeg"}, {"Page 2.png", "image/png"}, {"Presentation.mp4", "video/mp4"},
		{"Interview.mov", "video/quicktime"}, {"Voice.mp3", "audio/mpeg"}, {"Live.m4a", "audio/mp4"},
		{"Original.wav", "audio/wav"}, {"Original.aac", "audio/aac"}, {"Original.ogg", "audio/ogg"}, {"Original.flac", "audio/flac"},
	} {
		t.Run(item.name, func(t *testing.T) {
			var path string
			var outcome error
			out := Exporter{Choose: ShareFolder(t.TempDir()), Share: func(location, mime string) error {
				if mime != item.mime || location == path {
					t.Fatal("unexpected or reused staging destination")
				}
				path = location
				return outcome
			}}
			for _, err := range []error{context.Canceled, os.ErrPermission, syscall.ENOSPC, nil} {
				outcome = err
				if ok, err := out.Begin(item.name, 3); err != nil || !ok {
					t.Fatal("begin", err)
				}
				if err := out.Append(0, "YWJj"); err != nil {
					t.Fatal(err)
				}
				status, err := out.Finish()
				_, statErr := os.Stat(path)
				switch outcome {
				case context.Canceled:
					if err != nil || status != "cancelled" || !os.IsNotExist(statErr) {
						t.Fatal("dismissed", status, err, statErr)
					}
				case os.ErrPermission, syscall.ENOSPC:
					if err != outcome || status != "" || !os.IsNotExist(statErr) {
						t.Fatal("handoff failed", outcome, status, err, statErr)
					}
				case nil:
					if err != nil || status != "shared" || statErr != nil {
						t.Fatal("shared", status, err, statErr)
					}
				}
			}
		})
	}
}

func TestDigitalBookExport(t *testing.T) {
	path := filepath.Join(t.TempDir(), "reading.epub")
	out := Exporter{Choose: func(name string) (string, error) { return path, nil }}
	if formats[".epub"] != "application/epub+zip" {
		t.Fatal("missing EPUB media type")
	}
	if ok, err := out.Begin("reading.epub", 3); err != nil || !ok {
		t.Fatalf("begin: %v", err)
	}
	out.Abort()
}

func TestStandaloneArticleExports(t *testing.T) {
	for _, item := range []struct{ name, mime, body string }{
		{"article.html", "text/html", "<!doctype html><title>Article</title>"},
		{"article.md", "text/markdown", "# Article\n\nText"},
	} {
		t.Run(item.name, func(t *testing.T) {
			target := filepath.Join(t.TempDir(), item.name)
			out := Exporter{Choose: func(name string) (string, error) {
				if name != item.name {
					t.Fatal("wrong filename")
				}
				return target, nil
			}}
			if formats[filepath.Ext(item.name)] != item.mime {
				t.Fatal("wrong MIME")
			}
			if ok, err := out.Begin(item.name, int64(len(item.body))); !ok || err != nil {
				t.Fatal("begin", err)
			}
			if err := out.Append(0, base64.StdEncoding.EncodeToString([]byte(item.body))); err != nil {
				t.Fatal(err)
			}
			if status, err := out.Finish(); status != "saved" || err != nil {
				t.Fatal("finish", status, err)
			}
			if bytes, err := os.ReadFile(target); err != nil || string(bytes) != item.body {
				t.Fatal("incorrect bytes", err)
			}
		})
	}
}
