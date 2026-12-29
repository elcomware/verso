package host

import (
	"os"
	"path/filepath"
	"testing"
)

func TestVersoProfilePriority(t *testing.T) {
	for _, tc := range []struct {
		name   string
		web    bool
		suffix string
	}{
		{"desktop", false, ""},
		{"loopback", true, "Web"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			home := t.TempDir()
			root := filepath.Join(home, "Elcomware")
			current := filepath.Join(root, "Verso"+tc.suffix)
			old := filepath.Join(root, "SocialStudio"+tc.suffix)
			if got := profileDir(home, tc.web); got != current {
				t.Fatalf("fresh profile %q", got)
			}
			if err := os.MkdirAll(old, 0700); err != nil {
				t.Fatal(err)
			}
			if got := profileDir(home, tc.web); got != old {
				t.Fatalf("upgrade profile %q", got)
			}
			if got := profileDir(home, !tc.web); got == old {
				t.Fatal("crossed native and loopback boundaries")
			}
			if err := os.MkdirAll(current, 0700); err != nil {
				t.Fatal(err)
			}
			if got := profileDir(home, tc.web); got != current {
				t.Fatalf("current profile %q", got)
			}
			if _, err := os.Stat(old); err != nil {
				t.Fatal("original profile changed", err)
			}
		})
	}
}
