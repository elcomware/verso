package hosted

import (
	"context"
	"time"

	"github.com/elcomware/verso/internal/ports/projectsync"
)

func (s *Store) Version(ctx context.Context, owner, id string, revision int64) ([]byte, error) {
	const documents = `
 SELECT revision,document FROM account_projects WHERE account=?1 AND id=?2 AND document IS NOT NULL
 UNION ALL
 SELECT v.revision,v.document FROM account_versions v JOIN account_projects p
 ON v.account=p.account AND v.project=p.id WHERE v.account=?1 AND v.project=?2 AND p.document IS NOT NULL`

	return document(s.db.QueryRowContext(ctx, `SELECT document FROM (`+documents+`) WHERE revision=?3`, owner, id, revision))
}

func (s *Store) Versions(ctx context.Context, owner, id, fallbackAuthor string) ([]projectsync.Version, error) {
	// Return only metadata. Preview images are rendered on demand by Studio.
	rows, err := s.db.QueryContext(ctx, `
 SELECT v.revision,v.updated,coalesce(a.email,?3) FROM (
 SELECT revision,json_extract(CAST(document AS TEXT),'$.updated') AS updated
 FROM account_projects WHERE account=?1 AND id=?2 AND document IS NOT NULL
 UNION ALL
 SELECT revision,updated FROM account_versions WHERE account=?1 AND project=?2
 ) v LEFT JOIN organisation_authors e ON e.organisation=?1 AND e.project=?2 AND e.revision=v.revision
 LEFT JOIN accounts a ON a.id=e.author
 ORDER BY v.revision DESC`, owner, id, fallbackAuthor)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var versions []projectsync.Version
	for rows.Next() {
		var v projectsync.Version
		var date string
		if err := rows.Scan(&v.Revision, &date, &v.Author); err != nil {
			return nil, err
		}
		v.Updated, err = time.Parse(time.RFC3339Nano, date)
		if err != nil {
			return nil, err
		}

		versions = append(versions, v)
	}
	return versions, rows.Err()
}
