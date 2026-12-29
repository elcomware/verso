package bootstrap_test

import (
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"
)

// Parse all build-tag variants, including mobile-only implementations.
// Review additions to the portable standard library allowlist with the core.
func TestDependencyDirection(t *testing.T) {
	const prefix = "github.com/elcomware/verso/internal/"
	rules := map[string]string{
		"domain":         "domain",
		"ports":          "domain ports",
		"application":    "domain ports application",
		"bootstrap":      "domain ports application infrastructure",
		"infrastructure": "domain ports infrastructure",
	}
	portable := strings.Fields(`
 bytes context crypto/sha256 embed encoding/base64 encoding/hex encoding/json
 errors fmt html image image/jpeg image/png io maps math net/url reflect
 regexp slices sort strconv strings sync time time/tzdata unicode unicode/utf16 unicode/utf8
 `)
	for layer, allow := range rules {
		t.Run(layer, func(t *testing.T) {
			files := 0
			err := filepath.WalkDir("../"+layer, func(path string, entry fs.DirEntry, err error) error {
				if err != nil {
					return err
				}
				if entry.IsDir() || !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
					return nil
				}
				files++
				source, err := parser.ParseFile(token.NewFileSet(), path, nil, parser.ImportsOnly)
				if err != nil {
					return err
				}
				for _, spec := range source.Imports {
					name, err := strconv.Unquote(spec.Path.Value)
					if err != nil {
						return err
					}
					target, local := strings.CutPrefix(name, prefix)
					first, _, _ := strings.Cut(target, "/")
					core := layer == "domain" || layer == "application" ||
						(layer == "ports" && !strings.HasPrefix(filepath.ToSlash(path), "../ports/hosting/"))
					if local {
						if core && target == "ports/hosting" {
							t.Errorf("process services cannot enter the core through %s", path)
						}
						if layer == "bootstrap" && first == "infrastructure" {
							switch target {
							case "infrastructure/database", "infrastructure/logging", "infrastructure/payments":
							default:
								t.Errorf("bootstrap cannot select an implementation directly: %s", name)
							}
						}
						if !slices.Contains(strings.Fields(allow), first) {
							t.Errorf("%s cannot import %s", path, name)
						}
						continue
					}
					if core && !slices.Contains(portable, name) {
						t.Errorf("move external dependency out of %s: %s", path, name)
					}
				}
				return nil
			})
			if err != nil || files == 0 {
				t.Fatalf("missing %s package: %v", layer, err)
			}
		})
	}
}

func TestCompositionRoots(t *testing.T) {
	for _, dir := range []string{"../..", "../../cmd/accounts"} {
		entries, err := os.ReadDir(dir)
		if err != nil {
			t.Fatal(err)
		}
		for _, f := range entries {
			if strings.HasSuffix(f.Name(), ".go") && f.Name() != "main.go" {
				t.Errorf("move %s into a named package", filepath.Join(dir, f.Name()))
			}
		}
	}
}
