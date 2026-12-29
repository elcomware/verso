package hosted

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"strings"

	"github.com/elcomware/verso/internal/ports/projectsync"
)

// Only reuse a complete original owned by this account. A pending upload
// cannot make its manifest available to other projects.
func reuseOriginal(ctx context.Context, tx *sql.Tx, account, id, slot, metadata string, count int, first []byte) (bool, error) {
	var from, source string
	err := tx.QueryRowContext(ctx, `SELECT project,slot FROM source_pieces p WHERE account=? AND metadata=? AND part=0 AND checksum=? AND p.slot NOT LIKE 'pending-%'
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

// Source checks the project revision, accounts for storage and publishes a
// piece as one commit. Failed integrity checks roll back both inserts.
func (s *Store) Source(ctx context.Context, owner, id, slot string, part int, rev int64, in *projectsync.Piece) (projectsync.Piece, error) {
	if !projectsync.ValidPart(slot, part, in != nil) {
		return projectsync.Piece{}, projectsync.ErrInvalidPiece
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return projectsync.Piece{}, projectsync.ErrTransfer
	}
	defer tx.Rollback()
	// Read only source references, never materialise all embedded photos per piece.
	var revision int64
	err = tx.QueryRowContext(ctx, `SELECT revision FROM account_projects WHERE account=? AND id=? AND document IS NOT NULL`, owner, id).Scan(&revision)
	if err == sql.ErrNoRows {
		return projectsync.Piece{}, projectsync.ErrNotFound
	}
	if err != nil {
		return projectsync.Piece{}, projectsync.ErrTransfer
	}
	if revision != rev {
		return projectsync.Piece{}, projectsync.ErrChanged
	}
	if slot == "mix" {
		out, err := publishMix(ctx, tx, owner, id, in)
		if err != nil {
			return projectsync.Piece{}, err
		}
		if tx.Commit() != nil {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
		return out, nil
	}
	args := []any{owner, id, slot}
	var out projectsync.Piece
	var raw string
	err = tx.QueryRowContext(ctx, "SELECT metadata FROM source_pieces WHERE account=? AND project=? AND slot=? AND part=0", args...).Scan(&raw)
	// A sender can restart a different interrupted upload after observing
	// its hash. Never remove a newly staged file or an active original.
	if in != nil && in.ReplacePending != "" {
		if !projectsync.PendingSlot(slot) || part != 0 || err == sql.ErrNoRows {
			return projectsync.Piece{}, projectsync.ErrChanged
		}
		if err != nil || json.Unmarshal([]byte(raw), &out.Metadata) != nil {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
		if out.Metadata != in.Metadata {
			if in.ReplacePending != out.Hash {
				return projectsync.Piece{}, projectsync.ErrChanged
			}
			if _, err = tx.ExecContext(ctx, "DELETE FROM source_pieces WHERE account=? AND project=? AND slot=?", args...); err != nil {
				return projectsync.Piece{}, projectsync.ErrTransfer
			}
			err = sql.ErrNoRows
		}
	}
	switch err {
	case sql.ErrNoRows:
		if in == nil {
			return projectsync.Piece{}, projectsync.ErrNotFound
		}
		if part != 0 {
			return projectsync.Piece{}, projectsync.ErrChanged
		}
		if !projectsync.AudioSlot(slot) && !projectsync.PendingSlot(slot) {
			var found bool
			err = tx.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM account_projects p,json_each(CAST(p.document AS TEXT),'$.pages') item WHERE p.account=? AND p.id=? AND json_extract(item.value,'$.timing.source.asset')=?)`, owner, id, strings.TrimPrefix(slot, "video-")).Scan(&found)
			if err != nil {
				return projectsync.Piece{}, projectsync.ErrTransfer
			}
			if !found {
				return projectsync.Piece{}, projectsync.ErrNotFound
			}
		}
		var reserved int64
		if tx.QueryRowContext(ctx, `SELECT coalesce(sum(json_extract(metadata,'$.size')),0) FROM source_pieces WHERE account=? AND part=0`, owner).Scan(&reserved) != nil {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
		if reserved+int64(in.Size) > 1<<30 {
			return projectsync.Piece{}, projectsync.ErrQuota
		}
		out.Metadata = in.Metadata
		encoded, _ := json.Marshal(in.Metadata)
		raw = string(encoded)
		sum := sha256.Sum256(in.Data)
		reused, e := reuseOriginal(ctx, tx, owner, id, slot, raw, in.Count(), sum[:])
		if e != nil {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
		if reused {
			out.Next = in.Count()
		}
	case nil:
		if json.Unmarshal([]byte(raw), &out.Metadata) != nil || !out.Valid(slot) {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
		if tx.QueryRowContext(ctx, "SELECT count(*) FROM source_pieces WHERE account=? AND project=? AND slot=?", args...).Scan(&out.Next) != nil {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
	default:
		return projectsync.Piece{}, projectsync.ErrTransfer
	}
	if in != nil {
		if out.Metadata != in.Metadata || part > out.Next {
			return projectsync.Piece{}, projectsync.ErrChanged
		}
		sum := sha256.Sum256(in.Data)
		if part == out.Next {
			if _, err = tx.ExecContext(ctx, "INSERT OR IGNORE INTO source_blocks VALUES(?,?,?)", owner, sum[:], in.Data); err != nil {
				return projectsync.Piece{}, projectsync.ErrTransfer
			}
			_, err = tx.ExecContext(ctx, "INSERT INTO source_pieces VALUES(?,?,?,?,?,?,x'')", owner, id, slot, part, raw, sum[:])
			if err != nil {
				return projectsync.Piece{}, projectsync.ErrTransfer
			}
			out.Next++
			if out.Next == out.Count() {
				rows, err := tx.QueryContext(ctx, "SELECT b.payload FROM source_pieces p JOIN source_blocks b USING(account,checksum) WHERE p.account=? AND p.project=? AND p.slot=? ORDER BY p.part", args...)
				if err != nil {
					return projectsync.Piece{}, projectsync.ErrTransfer
				}
				h := sha256.New()
				for rows.Next() {
					var payload []byte
					if rows.Scan(&payload) != nil {
						rows.Close()
						return projectsync.Piece{}, projectsync.ErrTransfer
					}
					digest := sha256.Sum256(payload)
					h.Write(digest[:])
				}
				if rows.Err() != nil || rows.Close() != nil {
					return projectsync.Piece{}, projectsync.ErrTransfer
				}
				if hex.EncodeToString(h.Sum(nil)) != out.Hash {
					return projectsync.Piece{}, projectsync.ErrInvalidPiece
				}
			}
		} else {
			var same bool
			if tx.QueryRowContext(ctx, "SELECT checksum=? FROM source_pieces WHERE account=? AND project=? AND slot=? AND part=?", sum[:], owner, id, slot, part).Scan(&same) != nil || !same {
				return projectsync.Piece{}, projectsync.ErrChanged
			}
		}
	} else if part >= 0 {
		if out.Next != out.Count() || part >= out.Next {
			return projectsync.Piece{}, projectsync.ErrNotFound
		}
		var digest []byte
		if tx.QueryRowContext(ctx, "SELECT b.payload,b.checksum FROM source_pieces p JOIN source_blocks b USING(account,checksum) WHERE p.account=? AND p.project=? AND p.slot=? AND p.part=?", owner, id, slot, part).Scan(&out.Data, &digest) != nil {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
		actual := sha256.Sum256(out.Data)
		if !bytes.Equal(actual[:], digest) {
			return projectsync.Piece{}, projectsync.ErrTransfer
		}
	}
	if tx.Commit() != nil {
		return projectsync.Piece{}, projectsync.ErrTransfer
	}
	return out, nil
}
