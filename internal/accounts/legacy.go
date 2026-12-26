package accounts

import (
	"archive/zip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
)

// These are the three exact resources expected by old, unbranded documents.
// The account service reads them from an operator-provided archive. Neither
// the private filenames nor the allow-list belong in a client executable.
var originalMarks = []struct{ file, digest string }{
	{"elcomware_mark_color_512.png", "abf0423353f1d3875781fa6e62604a7a6e1919655604a6c6465948a027cbaaed"},
	{"elcomware_logo_horizontal_color_dark_text.png", "ea4045b250ff3e7dd43f6136c288dd221b76460a3e623e9cc34e3027e3dbd476"},
	{"elcomware_logo_horizontal_color_white_text.png", "5f80af15c8f59924bebd08c668f6a2a9128aac47ee93c5f1ba000cf2c79640c8"},
}

func readMarks(path string) ([][]byte, error) {
	if path == "" {
		return nil, nil
	}
	z, err := zip.OpenReader(path)
	if err != nil {
		return nil, errors.New("cannot open private archive")
	}
	defer z.Close()
	tokens, err := z.Open("elcomware_brand_assets/brand_profile/brand_tokens.json")
	if err != nil {
		return nil, errors.New("missing private palette")
	}
	content, err := io.ReadAll(io.LimitReader(tokens, 65536))
	tokens.Close()
	sum := sha256.Sum256(content)
	if err != nil || hex.EncodeToString(sum[:]) != "7d5cfa6a0dfd9b283ecff2e94402a69bf04c7dcc49524cffdedb75c40948fb92" {
		return nil, errors.New("unreviewed private palette")
	}
	var marks [][]byte
	for _, m := range originalMarks {
		f, err := z.Open("elcomware_brand_assets/logos/color/" + m.file)
		if err != nil {
			return nil, errors.New("missing archived resource")
		}
		data, err := io.ReadAll(io.LimitReader(f, 200001))
		f.Close()
		digest := sha256.Sum256(data)
		if err != nil || hex.EncodeToString(digest[:]) != m.digest {
			return nil, errors.New("private resource failed integrity check")
		}
		marks = append(marks, data)
	}
	return marks, nil
}

func (s *service) legacy(w http.ResponseWriter, r *http.Request, u identity) {
	var until int64
	// No grant is inferred from a subscription, operator role or email.
	err := s.db.QueryRowContext(r.Context(), "SELECT until FROM private_pack_grants WHERE account=?", u.AccountID).Scan(&until)
	if err != nil || until <= s.now().Unix() || len(s.marks) != 3 {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	_ = json.NewEncoder(w).Encode(struct {
		AccountID string   `json:"accountId"`
		Marks     [][]byte `json:"marks"`
	}{u.AccountID, s.marks})
}
