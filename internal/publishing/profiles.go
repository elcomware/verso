package publishing

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/elcomware/social-studio/internal/publishing/core"
)

const profileSchema = `
CREATE TABLE IF NOT EXISTS social_profiles(
 id TEXT PRIMARY KEY, channel TEXT NOT NULL, name TEXT NOT NULL,
 handle TEXT NOT NULL, unique_handle TEXT NOT NULL, kind TEXT NOT NULL,
 removed INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS social_active ON social_profiles(channel,unique_handle)
 WHERE removed IS NULL;
CREATE INDEX IF NOT EXISTS delivery_profile ON deliveries(profile_id);
CREATE INDEX IF NOT EXISTS delivery_series ON deliveries(series_id);
CREATE TABLE IF NOT EXISTS series_media(id TEXT PRIMARY KEY,image TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS immutable_series_media BEFORE UPDATE ON series_media
 BEGIN SELECT RAISE(ABORT,'Immutable series media'); END;
CREATE TRIGGER IF NOT EXISTS immutable_delivery_target BEFORE UPDATE OF profile_id,series_id,styles ON deliveries
 WHEN OLD.profile_id IS NOT NEW.profile_id OR OLD.series_id IS NOT NEW.series_id OR OLD.styles IS NOT NEW.styles
 BEGIN SELECT RAISE(ABORT,'Immutable delivery target'); END;
CREATE TRIGGER IF NOT EXISTS immutable_social_identity BEFORE UPDATE OF id,channel,name,handle,unique_handle,kind ON social_profiles
 BEGIN SELECT RAISE(ABORT,'Immutable social identity'); END;
CREATE TRIGGER IF NOT EXISTS hold_removed_social_profile AFTER UPDATE OF removed ON social_profiles
 WHEN NEW.removed IS NOT NULL
 BEGIN UPDATE deliveries SET status='held',error='The selected profile was removed. Review the destination again.',updated=NEW.removed
 WHERE profile_id=NEW.id AND auto=0 AND status IN ('queued','awaiting','manual'); END;`

const profileCols = "id,channel,name,handle,kind"
const savedImage = "CASE WHEN series_id IS NULL THEN image ELSE (SELECT m.image FROM series_media m WHERE m.id=deliveries.series_id) END"

var publicID = regexp.MustCompile(`^@?[[:alnum:]_.+-][[:alnum:]_.@+:-]{0,149}$`)

func (s store) activeProfiles(ctx context.Context) ([]core.Target, error) {
	rows, err := s.db.QueryContext(ctx, "SELECT "+profileCols+" FROM social_profiles WHERE removed IS NULL ORDER BY channel,name,handle")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []core.Target{}
	for rows.Next() {
		var v core.Target
		if err := rows.Scan(&v.ID, &v.Channel, &v.Name, &v.Handle, &v.Kind); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

func (s store) Profile(ctx context.Context, id, channel string) (*core.Target, error) {
	var v core.Target
	err := s.db.QueryRowContext(ctx, "SELECT "+profileCols+" FROM social_profiles WHERE id=? AND channel=? AND removed IS NULL", id, channel).Scan(&v.ID, &v.Channel, &v.Name, &v.Handle, &v.Kind)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, core.ErrTarget
	}
	return &v, err
}

func (s store) addProfile(ctx context.Context, v core.Target) (core.Target, error) {
	v.Handle = strings.TrimSpace(v.Handle)
	v.Name = strings.TrimSpace(v.Name)
	if v.ID != "" || v.Name == "" || len(v.Name) > 160 || strings.IndexFunc(v.Name, func(c rune) bool { return unicode.IsControl(c) || unicode.Is(unicode.Cf, c) }) != -1 || !publicID.MatchString(v.Handle) {
		return v, core.ErrTarget
	}
	switch v.Channel {
	case "facebook":
		if v.Kind != "page" {
			return v, core.ErrTarget
		}
	case "linkedin":
		if v.Kind != "organisation" && v.Kind != "profile" {
			return v, core.ErrTarget
		}
	case "pinterest":
		if v.Kind != "board" {
			return v, core.ErrTarget
		}
	case "youtube":
		if v.Kind != "channel" {
			return v, core.ErrTarget
		}
	case "instagram", "bluesky", "mastodon", "whatsapp", "threads", "x", "tiktok":
		if v.Kind != "profile" {
			return v, core.ErrTarget
		}
	default:
		return v, core.ErrTarget
	}
	var id [16]byte
	rand.Read(id[:])
	v.ID = hex.EncodeToString(id[:])
	key := strings.ToLower(strings.TrimPrefix(v.Handle, "@"))
	err := changed(s.db.ExecContext(ctx, `INSERT INTO social_profiles(id,channel,name,handle,unique_handle,kind)
 SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM social_profiles WHERE removed IS NULL)<500
 ON CONFLICT DO NOTHING`, v.ID, v.Channel, v.Name, v.Handle, key, v.Kind))
	return v, err
}

func registerProfiles(mux *http.ServeMux, q core.Queue) {
	s, ok := q.Store.(store)
	if !ok {
		return
	}
	mux.HandleFunc("POST /api/channels/disconnect", s.disconnectHandler(q))
	mux.HandleFunc("GET /api/channels/profiles", func(w http.ResponseWriter, r *http.Request) {
		targets, err := s.activeProfiles(r.Context())
		reply(w, targets, err)
	})
	mux.HandleFunc("POST /api/channels/profiles", func(w http.ResponseWriter, r *http.Request) {
		var v core.Target
		if !jsonBody(w, r, 2048, &v) {
			reply(w, nil, core.ErrTarget)
			return
		}
		saved, err := s.addProfile(r.Context(), v)
		reply(w, saved, err)
	})
	mux.HandleFunc("DELETE /api/channels/profiles/{id}", func(w http.ResponseWriter, r *http.Request) {
		err := changed(s.db.ExecContext(r.Context(), "UPDATE social_profiles SET removed=? WHERE removed IS NULL AND id=?", q.Now().UnixMilli(), r.PathValue("id")))
		reply(w, map[string]string{"status": "removed"}, err)
	})
	mux.HandleFunc("POST /api/deliveries/{id}/cancel-series", func(w http.ResponseWriter, r *http.Request) {
		var req struct{ SeriesID string }
		if !jsonBody(w, r, 1024, &req) || req.SeriesID == "" {
			reply(w, nil, core.ErrSeries)
			return
		}
		n, err := s.cancelSeries(r.Context(), r.PathValue("id"), req.SeriesID, q.Now())
		reply(w, map[string]any{"cancelled": n, "seriesId": req.SeriesID}, err)
	})
}

func (s store) cancelSeries(ctx context.Context, id, series string, now time.Time) (int64, error) {
	res, err := s.db.ExecContext(ctx, `UPDATE deliveries SET status='cancelled',updated=?
 WHERE series_id=? AND status IN ('queued','awaiting','held') AND scheduled>?
 AND scheduled >=(SELECT scheduled FROM deliveries WHERE id=? AND series_id=?)`, now.UnixMilli(), series, now.UnixMilli(), id, series)
	if err = changed(res, err); err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
