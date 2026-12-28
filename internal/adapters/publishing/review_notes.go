package publishing

import (
	"net/http"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

func registerThreads(mux *http.ServeMux, q core.Queue) {
	mux.HandleFunc("GET /api/deliveries/{id}/comments", func(w http.ResponseWriter, r *http.Request) {
		thread, err := q.Store.Thread(r.Context(), r.PathValue("id"))
		reply(w, thread, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/comments", func(w http.ResponseWriter, r *http.Request) {
		var n core.NoteInput
		if !jsonBody(w, r, 8192, &n) {
			reply(w, nil, core.ErrApproval)
			return
		}
		thread, err := q.Comment(r.Context(), r.PathValue("id"), n)
		reply(w, thread, err)
	})
}
