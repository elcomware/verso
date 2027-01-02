package accountbridge

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"net/http"
	"strconv"

	"github.com/elcomware/verso/internal/domain/project"
)

// A shared device gets one separate, durable guest store, independent of both
// the original device profile and every named client. Never repurpose a folder.
func guestStore(db *sql.DB, locale, zone string) (string, error) {
	tx, err := db.Begin()
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	var id string
	err = tx.QueryRow("SELECT id FROM guest_slot WHERE slot=1").Scan(&id)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return "", err
	}
	var raw [16]byte
	rand.Read(raw[:])
	id = hex.EncodeToString(raw[:])
	if _, err = tx.Exec("INSERT INTO clients(id,name,language,zone) VALUES(?,?,?,?)", id, "Guest · "+id[:8], locale, zone); err != nil {
		return "", err
	}
	if _, err = tx.Exec("INSERT INTO guest_slot(slot,id) VALUES(1,?)", id); err != nil {
		return "", err
	}
	return id, tx.Commit()
}

func (b *bridge) guestCommand(w http.ResponseWriter, r *http.Request, db *sql.DB, root, path string, in map[string]string) {
	if b.active.Token != "" || b.device != nil && b.device.profile.ID != "" || root != b.config.Directory {
		fail(w, 403)
		return
	}
	if path == "/guest" {
		var candidate localSpace
		candidate.Name, candidate.Locale, candidate.Zone = "Guest", in["locale"], in["zone"]
		if len(in) != 2 || !validLocal(&candidate) {
			fail(w, 400)
			return
		}
		id, err := guestStore(db, candidate.Locale, candidate.Zone)
		if err != nil || b.enterLocal(db, root, id) != nil {
			fail(w, 500)
			return
		}
		w.Header().Set(workspaceHeader, b.active.generation)
		reply(w, 200, map[string]bool{"ok": true})
		return
	}
	source := b.active.localOrg
	if source == nil || !source.Guest || b.config.CopyGuestPoster == nil {
		fail(w, 403)
		return
	}
	revision, err := strconv.ParseInt(in["revision"], 10, 64)
	if len(in) != 3 || !project.ValidID(in["project"]) || err != nil || revision < 1 {
		fail(w, 400)
		return
	}
	target, err := getClient(db, in["target"])
	if err != nil || target != nil && target.Guest {
		fail(w, 403)
		return
	}
	// Both directories come from the bridge's local index. User-entered names
	// and request paths never choose a location on disk.
	err = b.config.CopyGuestPoster(r.Context(), spaceRoot(root, source), spaceRoot(root, target), in["project"], revision)
	switch {
	case errors.Is(err, project.ErrConflict):
		fail(w, 409)
	case errors.Is(err, project.ErrInvalid):
		fail(w, 400)
	case err != nil:
		fail(w, 500)
	default:
		reply(w, 200, map[string]bool{"ok": true})
	}
}
