package accounts

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strconv"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

func (s *service) source(w http.ResponseWriter, r *http.Request, user identity, path []string, fail func(int, string)) {
	bad := func() { fail(400, "source_piece") }
	conflict := func() { fail(409, "source_changed") }
	missing := func() { fail(404, "source_missing") }
	unavailable := func() { fail(503, "source_interrupted") }
	if len(path) != 4 || path[1] != "sources" || !project.ValidID(path[0]) || !projectsync.ValidSlot(path[2]) {
		bad()
		return
	}
	id, slot := path[0], path[2]
	part, err := strconv.Atoi(path[3])
	rev, e := strconv.ParseInt(r.Header.Get("If-Match"), 10, 64)
	if err != nil || e != nil || !projectsync.ValidPart(slot, part, r.Method == "PUT") || rev < 1 || len(r.Header.Values("If-Match")) != 1 {
		bad()
		return
	}
	put := r.Method == "PUT"
	var in projectsync.Piece
	if put {
		kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, projectsync.MaxEnvelope))
		dec.DisallowUnknownFields()
		if kind != "application/json" || dec.Decode(in.Wire(slot)) != nil || dec.Decode(new(any)) != io.EOF || !syncservice.CanUpload(in, slot, part) {
			bad()
			return
		}
	} else if r.Method != "GET" {
		bad()
		return
	}
	ctx := r.Context()
	var input *projectsync.Piece
	if put {
		input = &in
	}
	out, err := s.sourceStore.Source(ctx, space(ctx, user.AccountID), id, slot, part, rev, input)
	switch {
	case errors.Is(err, projectsync.ErrNotFound):
		missing()
	case errors.Is(err, projectsync.ErrChanged):
		conflict()
	case errors.Is(err, projectsync.ErrInvalidPiece):
		bad()
	case errors.Is(err, projectsync.ErrQuota):
		fail(413, "storage_full")
	case err != nil:
		unavailable()
	default:
		_ = json.NewEncoder(w).Encode(out.Wire(slot))
	}
}
