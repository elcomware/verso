package accounts

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"strconv"
	"strings"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

const sourceSchema = `
 CREATE TABLE IF NOT EXISTS source_pieces(
 account TEXT NOT NULL,project TEXT NOT NULL,slot TEXT NOT NULL,part INTEGER NOT NULL,
 metadata TEXT NOT NULL,checksum BLOB NOT NULL,payload BLOB NOT NULL,
 PRIMARY KEY(account,project,slot,part),
 FOREIGN KEY(account,project) REFERENCES account_projects(account,id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS source_blocks(
 account TEXT NOT NULL, checksum BLOB NOT NULL, payload BLOB NOT NULL,
 PRIMARY KEY(account,checksum)) WITHOUT ROWID;
 CREATE INDEX IF NOT EXISTS source_block_refs ON source_pieces(account,checksum);
 CREATE INDEX IF NOT EXISTS source_originals ON source_pieces(account,metadata) WHERE part=0;
 CREATE TRIGGER IF NOT EXISTS release_source_block AFTER DELETE ON source_pieces
 WHEN NOT EXISTS(SELECT 1 FROM source_pieces WHERE account=OLD.account AND checksum=OLD.checksum)
 BEGIN
 DELETE FROM source_blocks WHERE account=OLD.account AND checksum=OLD.checksum;
 END;
 CREATE TRIGGER IF NOT EXISTS delete_project_sources AFTER UPDATE OF document ON account_projects
 WHEN NEW.document IS NULL BEGIN
 DELETE FROM source_pieces WHERE account=NEW.account AND project=NEW.id;
 END;`

// Keep the old payload column empty for compatibility with pilot databases.
// Move existing bytes and references together or leave the old data intact.
func migrateSources(db *sql.DB) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec(`INSERT OR IGNORE INTO source_blocks(account,checksum,payload)
 SELECT account,checksum,payload FROM source_pieces WHERE length(payload)>0`); err != nil {
		return err
	}
	var mismatch bool
	if err = tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM source_pieces p
 LEFT JOIN source_blocks b USING(account,checksum)
 WHERE length(p.payload)>0 AND (b.payload IS NULL OR b.payload<>p.payload))`).Scan(&mismatch); err != nil {
		return err
	}
	if mismatch {
		return project.ErrInvalid
	}
	if _, err = tx.Exec("UPDATE source_pieces SET payload=x'' WHERE length(payload)>0"); err != nil {
		return err
	}
	return tx.Commit()
}

// Only reuse a complete original owned by this account. A pending upload
// cannot make its manifest available to other projects.
func reuseOriginal(ctx context.Context, tx *sql.Tx, account, id, slot, metadata string, count int, first []byte) (bool, error) {
	var from, source string
	err := tx.QueryRowContext(ctx, `SELECT project,slot FROM source_pieces p WHERE account=? AND metadata=? AND part=0 AND checksum=?
 AND (SELECT count(*) FROM source_pieces q WHERE q.account=p.account AND q.project=p.project AND q.slot=p.slot)=? LIMIT 1`,
		account, metadata, first, count).Scan(&from, &source)
	if err == sql.ErrNoRows {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO source_pieces(account,project,slot,part,metadata,checksum,payload)
 SELECT account,?,?,part,metadata,checksum,x'' FROM source_pieces WHERE account=? AND project=? AND slot=?`, id, slot, account, from, source)
	return err == nil, err
}

func (s *service) source(w http.ResponseWriter, r *http.Request, user identity, path []string, fail func(int, string)) {
	bad := func() { fail(400, "Check the source and piece number.") }
	conflict := func() { fail(409, "Project or source changed. Keep your local file.") }
	missing := func() { fail(404, "Source unavailable.") }
	unavailable := func() { fail(503, "Source transfer interrupted.") }
	if len(path) != 4 || path[1] != "sources" || !project.ValidID(path[0]) || !projectsync.ValidSlot(path[2]) {
		bad()
		return
	}
	id, slot := path[0], path[2]
	part, err := strconv.Atoi(path[3])
	rev, e := strconv.ParseInt(r.Header.Get("If-Match"), 10, 64)
	if err != nil || e != nil || part < -1 || part >= 800 || rev < 1 || len(r.Header.Values("If-Match")) != 1 {
		bad()
		return
	}
	put := r.Method == "PUT"
	var in projectsync.Piece
	if put {
		kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, projectsync.MaxEnvelope))
		dec.DisallowUnknownFields()
		if kind != "application/json" || dec.Decode(&in) != nil || dec.Decode(new(any)) != io.EOF || !in.CanUpload(slot, part) {
			bad()
			return
		}
	} else if r.Method != "GET" {
		bad()
		return
	}
	ctx := r.Context()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		unavailable()
		return
	}
	defer tx.Rollback()
	// Read only source references, never materialise all embedded photos per piece.
	var revision int64
	err = tx.QueryRowContext(ctx, `SELECT revision FROM account_projects WHERE account=? AND id=? AND document IS NOT NULL`, space(ctx, user.AccountID), id).Scan(&revision)
	if err == sql.ErrNoRows {
		missing()
		return
	}
	if err != nil {
		unavailable()
		return
	}
	if revision != rev {
		conflict()
		return
	}
	args := []any{space(ctx, user.AccountID), id, slot}
	var out projectsync.Piece
	var raw string
	err = tx.QueryRowContext(ctx, "SELECT metadata FROM source_pieces WHERE account=? AND project=? AND slot=? AND part=0", args...).Scan(&raw)
	switch err {
	case sql.ErrNoRows:
		if !put {
			missing()
			return
		}
		if part != 0 {
			conflict()
			return
		}
		if !projectsync.AudioSlot(slot) {
			var found bool
			err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM account_projects p,json_each(CAST(p.document AS TEXT),'$.pages') item WHERE p.account=? AND p.id=? AND json_extract(item.value,'$.timing.source.asset')=?)`, space(ctx, user.AccountID), id, strings.TrimPrefix(slot, "video-")).Scan(&found)
			if err != nil {
				unavailable()
				return
			}
			if !found {
				missing()
				return
			}
		}
		var reserved int64
		if tx.QueryRowContext(ctx, `SELECT coalesce(sum(json_extract(metadata,'$.size')),0) FROM source_pieces WHERE account=? AND part=0`, space(ctx, user.AccountID)).Scan(&reserved) != nil {
			unavailable()
			return
		}
		if reserved+int64(in.Size) > 1<<30 {
			fail(413, "Private test storage full.")
			return
		}
		out.Metadata = in.Metadata
		encoded, _ := json.Marshal(in.Metadata)
		raw = string(encoded)
		sum := sha256.Sum256(in.Data)
		reused, e := reuseOriginal(ctx, tx, space(ctx, user.AccountID), id, slot, raw, in.Count(), sum[:])
		if e != nil {
			unavailable()
			return
		}
		if reused {
			out.Next = in.Count()
		}
	case nil:
		if json.Unmarshal([]byte(raw), &out.Metadata) != nil || !out.Valid(slot) {
			unavailable()
			return
		}
		if tx.QueryRowContext(ctx, "SELECT count(*) FROM source_pieces WHERE account=? AND project=? AND slot=?", args...).Scan(&out.Next) != nil {
			unavailable()
			return
		}
	default:
		unavailable()
		return
	}
	if put {
		if out.Metadata != in.Metadata || part > out.Next {
			conflict()
			return
		}
		sum := sha256.Sum256(in.Data)
		if part == out.Next {
			if _, err = tx.ExecContext(ctx, "INSERT OR IGNORE INTO source_blocks VALUES(?,?,?)", space(ctx, user.AccountID), sum[:], in.Data); err != nil {
				unavailable()
				return
			}
			_, err = tx.ExecContext(ctx, "INSERT INTO source_pieces VALUES(?,?,?,?,?,?,x'')", space(ctx, user.AccountID), id, slot, part, raw, sum[:])
			if err != nil {
				unavailable()
				return
			}
			out.Next++
			if out.Next == out.Count() {
				rows, err := tx.QueryContext(ctx, "SELECT b.payload FROM source_pieces p JOIN source_blocks b USING(account,checksum) WHERE p.account=? AND p.project=? AND p.slot=? ORDER BY p.part", args...)
				if err != nil {
					unavailable()
					return
				}
				h := sha256.New()
				for rows.Next() {
					var payload []byte
					if rows.Scan(&payload) != nil {
						rows.Close()
						unavailable()
						return
					}
					digest := sha256.Sum256(payload)
					h.Write(digest[:])
				}
				if rows.Err() != nil || rows.Close() != nil {
					unavailable()
					return
				}
				if hex.EncodeToString(h.Sum(nil)) != out.Hash {
					bad()
					return
				}
			}
		} else {
			var same bool
			if tx.QueryRowContext(ctx, "SELECT checksum=? FROM source_pieces WHERE account=? AND project=? AND slot=? AND part=?", sum[:], space(ctx, user.AccountID), id, slot, part).Scan(&same) != nil || !same {
				conflict()
				return
			}
		}
	} else if part >= 0 {
		if out.Next != out.Count() || part >= out.Next {
			missing()
			return
		}
		var digest []byte
		if tx.QueryRowContext(ctx, "SELECT b.payload,b.checksum FROM source_pieces p JOIN source_blocks b USING(account,checksum) WHERE p.account=? AND p.project=? AND p.slot=? AND p.part=?", space(ctx, user.AccountID), id, slot, part).Scan(&out.Data, &digest) != nil {
			unavailable()
			return
		}
		actual := sha256.Sum256(out.Data)
		if !bytes.Equal(actual[:], digest) {
			unavailable()
			return
		}
	}
	if tx.Commit() != nil {
		unavailable()
		return
	}
	_ = json.NewEncoder(w).Encode(out)
}
