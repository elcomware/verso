package accounts

import (
	"bytes"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/elcomware/social-studio/internal/projectsync"
)

func TestResumeAndDeduplicateOriginals(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sync.db")
	start := func() *service {
		db, err := sql.Open("sqlite", path)
		if err != nil {
			t.Fatal(err)
		}
		db.SetMaxOpenConns(1)
		t.Cleanup(func() { db.Close() })
		if _, err = db.Exec("PRAGMA foreign_keys=ON"); err != nil {
			t.Fatal(err)
		}
		h, err := New(db, mailbox{}, nil)
		if err != nil {
			t.Fatal(err)
		}
		return h.(*service)
	}
	s := start()
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := s.db.Exec(query, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec("INSERT INTO accounts VALUES('a','first@example.test'),('b','second@example.test')")
	exec(`INSERT INTO account_projects VALUES('a','one',1,'{}'),('a','two',1,'{}'),('b','one',1,'{}')`)
	call := func(account, id string, part int, in *projectsync.Piece, want int) projectsync.Piece {
		t.Helper()
		method := "GET"
		var b bytes.Buffer
		if in != nil {
			method = "PUT"
			if err := json.NewEncoder(&b).Encode(in); err != nil {
				t.Fatal(err)
			}
		}
		path := fmt.Sprintf("/v1/projects/%s/sources/audio/%d", id, part)
		req := httptest.NewRequest(method, path, &b)
		req.Header.Set("If-Match", "1")
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		s.projects(w, req, identity{AccountID: account}, func(code int, _ string) { w.WriteHeader(code) })
		if w.Code != want {
			t.Fatalf("piece %d got %d expected %d", part, w.Code, want)
		}
		var out projectsync.Piece
		if want == 200 && json.Unmarshal(w.Body.Bytes(), &out) != nil {
			t.Fatal("response")
		}
		return out
	}
	// 32 MiB plus a short final piece. A repeated block is deliberate.
	const full = 128
	data := func(i int) []byte {
		if i == full {
			return []byte("end")
		}
		return bytes.Repeat([]byte{byte(i % 127)}, projectsync.Chunk)
	}
	h := sha256.New()
	for i := 0; i <= full; i++ {
		sum := sha256.Sum256(data(i))
		h.Write(sum[:])
	}
	p := projectsync.Piece{Metadata: projectsync.Metadata{Size: full*projectsync.Chunk + 3, Hash: hex.EncodeToString(h.Sum(nil)), MIME: "audio/wav", Gain: .5}}
	for i := 0; i <= full; i++ {
		if i == 64 {
			// Upgrade a partial transfer from the inline pilot and reopen the real database.
			exec("UPDATE source_pieces SET payload=(SELECT payload FROM source_blocks b WHERE b.checksum=source_pieces.checksum AND b.account=source_pieces.account)")
			exec("DELETE FROM source_blocks")
			if err := s.db.Close(); err != nil {
				t.Fatal(err)
			}
			s = start()
			if call("a", "one", -1, nil, 200).Next != i {
				t.Fatal("resume cursor")
			}
			call("a", "one", 0, nil, 404)
			call("b", "one", -1, nil, 404)
		}
		p.Data = data(i)
		if call("a", "one", i, &p, 200).Next != i+1 {
			t.Fatal("wrong offset")
		}
	}
	p.Data = data(0)
	if call("a", "two", 0, &p, 200).Next != full+1 {
		t.Fatal("reuploaded an existing original")
	}
	if call("b", "one", 0, &p, 200).Next != 1 {
		t.Fatal("cross-account match")
	}
	blocks := func(want int) {
		var n int
		if err := s.db.QueryRow("SELECT count(*) FROM source_blocks WHERE account='a'").Scan(&n); err != nil || n != want {
			t.Fatalf("got %d blocks, want %d", n, want)
		}
	}
	blocks(128)
	exec("UPDATE account_projects SET document=NULL WHERE account='a' AND id='one'")
	blocks(128)
	for _, i := range []int{0, 63, 64, 127, 128} {
		if !bytes.Equal(call("a", "two", i, nil, 200).Data, data(i)) {
			t.Fatal("changed content")
		}
	}
	// Create a private SQLite snapshot, exercise damage and deletion on the
	// source, then reopen the backup independently through the account service.
	backup := filepath.Join(t.TempDir(), "private.db")
	exec("VACUUM INTO ?", backup)
	exec("UPDATE source_blocks SET payload=x'01' WHERE account='a' AND length(payload)=3")
	call("a", "two", full, nil, 503)
	exec("UPDATE account_projects SET document=NULL WHERE account='a' AND id='two'")
	blocks(0)
	if call("b", "one", -1, nil, 200).Next != 1 {
		t.Fatal("unrelated account changed")
	}
	path = backup
	s = start()
	blocks(128)
	var result string
	if err := s.db.QueryRow("PRAGMA integrity_check").Scan(&result); err != nil || result != "ok" {
		t.Fatalf("backup integrity %s %v", result, err)
	}
	for i := 0; i <= full; i++ {
		if !bytes.Equal(call("a", "two", i, nil, 200).Data, data(i)) {
			t.Fatalf("backup piece %d", i)
		}
	}
	call("a", "one", 0, nil, 404)
	if call("b", "one", -1, nil, 200).Next != 1 {
		t.Fatal("backup lost the interrupted transfer")
	}

}
