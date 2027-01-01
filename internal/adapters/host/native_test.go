//go:build !server

package host

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/elcomware/verso/internal/adapters/native"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Exercise Wails' actual argument decoding with the same wire shapes as platform.ts.
// The package path is "main" in the executable and the module path under go test.
func TestWailsBridge(t *testing.T) {
	dir := t.TempDir()
	h, closeStore, err := fixtureHost().studioHandler(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer closeStore()
	bridge := &Bridge{api: h, output: native.Exporter{Choose: func(name string) (string, error) { return filepath.Join(dir, name), nil }}}
	defer bridge.Abort()
	_ = application.New(application.Options{DisableDefaultSignalHandler: true})
	bindings := application.NewBindings(nil, nil)
	if err := bindings.Add(application.NewService(bridge)); err != nil {
		t.Fatal(err)
	}
	call := func(name string, args ...any) any {
		t.Helper()
		method := bindings.Get(&application.CallOptions{MethodName: reflect.TypeFor[Bridge]().PkgPath() + ".Bridge." + name})
		if method == nil {
			t.Fatalf("missing Wails method %s", name)
		}
		wire := make([]json.RawMessage, len(args))
		for i, arg := range args {
			wire[i], err = json.Marshal(arg)
			if err != nil {
				t.Fatal(err)
			}
		}
		result, err := method.Call(t.Context(), wire)
		if err != nil {
			t.Fatal(err)
		}
		return result
	}
	request := func(method, path, body string, status int) {
		t.Helper()
		result := call("Request", method, path, body, map[string]string{"if-match": "1", "content-type": "application/json"}).(native.Reply)
		if result.Status != status {
			t.Fatalf("%s %s returned %d: %s", method, path, result.Status, result.Body)
		}
	}
	request("GET", "/api/channels", "", 200)
	request("GET", "/api/deliveries", "", 200)
	const path = "/api/projects/demo"
	const project = `{"schema":1,"id":"demo","name":"Démo","locale":"fr","format":"square","pages":[{"id":"p","zoom":100,"size":60,"align":"left","accent":"gold","duration":1,"logo":"mark"}]}`
	request("PUT", path, project, 200)
	request("PUT", path, project, 409)
	request("GET", path, "", 200)
	request("DELETE", path, "", 204)
	request("GET", path, "", 404)
	if call("Begin", "caption.txt", 3) != true {
		t.Fatal("could not begin")
	}
	call("Append", 0, "YWJj")
	if call("Finish") != "saved" {
		t.Fatal("could not finish")
	}
	b, err := os.ReadFile(filepath.Join(dir, "caption.txt"))
	if err != nil || string(b) != "abc" {
		t.Fatalf("exported %q (%v)", b, err)
	}
	for _, name := range []string{"LocalConversionTargets", "ConvertLocalMedia", "DesktopVideoAvailable", "BeginVideo", "BeginVideoWithAudio", "AppendVideoAudio", "AppendVideo", "CommitFrame", "FinishVideo", "AbortVideo"} {
		method := bindings.Get(&application.CallOptions{MethodName: reflect.TypeFor[Bridge]().PkgPath() + ".Bridge." + name})
		if (method != nil) == phone {
			t.Fatalf("unexpected video binding on this platform: %s", name)
		}
	}
	if phone {
		return
	}
	if _, ok := call("LocalConversionTargets").([]string); !ok {
		t.Fatal("invalid native conversion capability response")
	}
	picker := bridge.output.Choose
	bridge.output.Choose = func(string) (string, error) { return "", nil }
	if call("BeginVideo", "trial.mp4", 128, 128, 1, 24) != false {
		t.Fatal("cancelled picker")
	}
	bridge.output.Choose = picker
	if os.Getenv("STUDIO_FFMPEG_TEST") == "1" {
		if call("DesktopVideoAvailable") != true {
			t.Fatal("missing installed desktop encoder")
		}
		var frame bytes.Buffer
		if err := png.Encode(&frame, image.NewGray(image.Rect(0, 0, 128, 128))); err != nil {
			t.Fatal(err)
		}
		for _, cancel := range []bool{true, false} {
			if call("BeginVideo", "trial.mp4", 128, 128, 1, 24) != true {
				t.Fatal("failed to start desktop encoder")
			}
			call("AppendVideo", 0, 0, base64.StdEncoding.EncodeToString(frame.Bytes()))
			call("CommitFrame", 0)
			if _, err := os.Stat(filepath.Join(dir, "trial.mp4")); !os.IsNotExist(err) {
				t.Fatal("premature video commit")
			}
			if cancel {
				call("AbortVideo")
			} else {
				call("FinishVideo")
			}
		}
		if call("BeginVideoWithAudio", "mix.mp4", 128, 128, 1, 24, 2) != true {
			t.Fatal("failed to start desktop video with audio")
		}
		call("AppendVideoAudio", 0, base64.StdEncoding.EncodeToString(make([]byte, 48000/24*2*2)))
		call("AppendVideo", 0, 0, base64.StdEncoding.EncodeToString(frame.Bytes()))
		call("CommitFrame", 0)
		call("FinishVideo")
		if data, err := os.ReadFile(filepath.Join(dir, "mix.mp4")); err != nil || !bytes.Contains(data, []byte("mp4a")) {
			t.Fatal("missing AAC stream", err)
		}
		if output, err := os.ReadFile(filepath.Join(dir, "trial.mp4")); err != nil || len(output) < 8 || string(output[4:8]) != "ftyp" {
			t.Fatal("missing desktop MP4", err)
		}
	}
}

func TestDesktopUsesStudioFrameOnly(t *testing.T) {
	d, m := windowOptions(false), windowOptions(true)
	if !d.Frameless || d.URL != "/?host=desktop" || d.DisableResize || d.MinWidth < 800 {
		t.Fatalf("desktop window options %+v", d)
	}
	if m.Frameless || m.URL != "/" || m.MinWidth != 0 {
		t.Fatal("desktop controls leaked into mobile")
	}
}
