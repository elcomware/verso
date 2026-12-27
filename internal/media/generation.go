//go:build !studio_no_ai

package media

import (
	"net/http"

	"github.com/elcomware/social-studio/internal/generation"
)

const GenerationBuilt = true

func Mount(mux *http.ServeMux) {
	generation.Mount(mux)
	MountSearch(mux)
}
