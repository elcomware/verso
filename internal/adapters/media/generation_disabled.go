//go:build studio_no_ai

package media

import "net/http"

const GenerationBuilt = false

func Mount(mux *http.ServeMux) { MountSearch(mux) }
