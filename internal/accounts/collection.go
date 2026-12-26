package accounts

import (
	_ "embed"
	"encoding/json"
	"net/http"

	"github.com/elcomware/social-studio/internal/collection"
)

//go:embed organisation.json
var catalogue []byte

func (s *service) collection(w http.ResponseWriter, r *http.Request, u identity) {
	var until int64
	if err := s.db.QueryRowContext(r.Context(), "SELECT until FROM private_pack_grants WHERE account=?", u.AccountID).Scan(&until); err != nil || until <= s.now().Unix() || len(s.marks) != 3 {
		w.WriteHeader(404)
		return
	}
	_ = json.NewEncoder(w).Encode(collection.Pack{Account: u.AccountID, Until: min(until, u.SessionExpiresAt.Unix()), Marks: s.marks, Catalogue: catalogue})
}
