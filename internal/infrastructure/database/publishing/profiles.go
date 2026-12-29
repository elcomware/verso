package publishingdb

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
)

const profileCols = "id,channel,name,handle,kind"
const savedImage = "CASE WHEN series_id IS NULL THEN image ELSE (SELECT m.image FROM series_media m WHERE m.id=deliveries.series_id) END"

func (s Repository) ActiveProfiles(ctx context.Context) ([]core.Target, error) {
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

func (s Repository) Profile(ctx context.Context, id, channel string) (*core.Target, error) {
	var v core.Target
	err := s.db.QueryRowContext(ctx, "SELECT "+profileCols+" FROM social_profiles WHERE id=? AND channel=? AND removed IS NULL", id, channel).Scan(&v.ID, &v.Channel, &v.Name, &v.Handle, &v.Kind)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, core.ErrTarget
	}
	return &v, err
}

func (s Repository) AddProfile(ctx context.Context, v core.Target) (core.Target, error) {
	v, err := core.ValidateProfile(v)
	if err != nil {
		return v, err
	}
	var id [16]byte
	rand.Read(id[:])
	v.ID = hex.EncodeToString(id[:])
	key := strings.ToLower(strings.TrimPrefix(v.Handle, "@"))
	err = changed(s.db.ExecContext(ctx, `INSERT INTO social_profiles(id,channel,name,handle,unique_handle,kind)
 SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM social_profiles WHERE removed IS NULL)<500
 ON CONFLICT DO NOTHING`, v.ID, v.Channel, v.Name, v.Handle, key, v.Kind))
	return v, err
}

func (s Repository) CancelSeries(ctx context.Context, id, series string, now time.Time) (int64, error) {
	res, err := s.db.ExecContext(ctx, `UPDATE deliveries SET status='cancelled',updated=?
 WHERE series_id=? AND status IN ('queued','awaiting','held') AND scheduled>?
 AND scheduled >=(SELECT scheduled FROM deliveries WHERE id=? AND series_id=?)`, now.UnixMilli(), series, now.UnixMilli(), id, series)
	if err = changed(res, err); err != nil {
		return 0, err
	}
	return res.RowsAffected()
}

func (s Repository) RemoveProfile(ctx context.Context, id string, now time.Time) error {
	return changed(s.db.ExecContext(ctx, "UPDATE social_profiles SET removed=? WHERE removed IS NULL AND id=?", now.UnixMilli(), id))
}
