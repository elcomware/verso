package host

import (
	"runtime/debug"
	"strings"
	"testing"
	"testing/fstest"
)

func TestHostNoticesMatchExactLinkedModuleIdentityAndTarget(t *testing.T) {
	const valid = `{"goVersion":"go1.26.0","os":"linux","arch":"amd64","cgo":"0","tags":"production","modules":[{"path":"example.test/lib","version":"v1.0.0","sum":"h1:fixture"}],"text":"Verso — linked Go notices\nactual license"}`
	info := &debug.BuildInfo{GoVersion: "go1.26.0", Settings: []debug.BuildSetting{{Key: "CGO_ENABLED", Value: "0"}, {Key: "-tags", Value: "production"}}, Deps: []*debug.Module{{Path: "example.test/lib", Version: "v1.0.0", Sum: "h1:fixture"}}}
	fixtures := []string{valid, strings.Replace(valid, "h1:fixture", "h1:wrong", 1), strings.Replace(valid, "v1.0.0", "v1.0.1", 1), strings.Replace(valid, "linux", "windows", 1), strings.Replace(valid, "go1.26.0", "go1.25.0", 1), strings.Replace(valid, "amd64", "arm64", 1), strings.Replace(valid, `"cgo":"0"`, `"cgo":"1"`, 1), strings.Replace(valid, "production", "server", 1), strings.Replace(valid, "actual license", "", 1), strings.Replace(valid, `[{"path":"example.test/lib","version":"v1.0.0","sum":"h1:fixture"}]`, `[]`, 1)}
	for i, raw := range fixtures {
		text, err := verifiedHostNotices(fstest.MapFS{"host-notices.json": {Data: []byte(raw)}}, info, "linux", "amd64")
		if i == 0 {
			if err != nil || !strings.Contains(string(text), "actual license") {
				t.Fatalf("valid: %q %v", text, err)
			}
		} else if err == nil {
			t.Errorf("accepted fixture %d", i)
		}
	}
	if _, err := verifiedHostNotices(fstest.MapFS{}, info, "linux", "amd64"); err == nil {
		t.Fatal("missing asset accepted")
	}
}
