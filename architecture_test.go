package main

import (
	"go/parser"
	"go/token"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

// Ensure the application can run unchanged with another host and store.
// Only portable domain logic and standard-library value operations belong here.
func TestCoreImports(t *testing.T) {
	const domain = "github.com/elcomware/social-studio/internal/project"
	allowed := map[string]bool{
		"bytes": true, "context": true, "encoding/base64": true, "errors": true,
		"image": true, "image/jpeg": true, "unicode/utf16": true, "image/png": true, "regexp": true,
		"sort": true, "strings": true, "time": true,
	}
	for _, dir := range []string{"internal/project", "internal/application", "internal/publishing/core"} {
		files, err := filepath.Glob(dir + "/*.go")
		if err != nil || len(files) == 0 {
			t.Fatalf("missing core package %s (%v)", dir, err)
		}
		for _, path := range files {
			if strings.HasSuffix(path, "_test.go") {
				continue
			}
			source, err := parser.ParseFile(token.NewFileSet(), path, nil, parser.ImportsOnly)
			if err != nil {
				t.Fatal(err)
			}
			for _, spec := range source.Imports {
				name, err := strconv.Unquote(spec.Path.Value)
				if err != nil {
					t.Fatal(err)
				}
				if !allowed[name] && !(dir == "internal/application" && name == domain) {
					t.Errorf("%s imports %s. Keep infrastructure in adapters or review a new portable dependency.", path, name)
				}
			}
		}
	}
}
