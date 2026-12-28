package editorial

import (
	"context"

	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	"github.com/elcomware/verso/internal/ports/editorial"
)

func (s *Store) Reserve(ctx context.Context, grant editorial.Attempt, siteKey string) error {
	if _, err := s.db.ExecContext(ctx, migrations.ArticleAttempts); err != nil {
		return err
	}
	result, err := s.db.ExecContext(ctx, `INSERT INTO article_attempts
 (article,revision,snapshot,account,cms,site,site_key,state)
 SELECT id,revision,?,?,?,?,?,'held' FROM articles WHERE id=? AND revision=? AND status='queued'
 ON CONFLICT(article) DO NOTHING`, grant.Snapshot[:], grant.Account, grant.CMS, grant.Site, siteKey, grant.Article, grant.Revision)
	if err != nil {
		return err
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return editorial.ErrHeld
	}
	return nil
}

func (s *Store) RecordReceipt(ctx context.Context, grant editorial.Attempt, id string) error {
	result, err := s.db.ExecContext(ctx, `UPDATE article_attempts SET provider_id=?
 WHERE article=? AND snapshot=? AND provider_id IS NULL`, id, grant.Article, grant.Snapshot[:])
	if err != nil {
		return editorial.ErrHeld
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return editorial.ErrHeld
	}
	return nil
}

func (s *Store) Confirm(ctx context.Context, grant editorial.Attempt, id string) error {
	result, err := s.db.ExecContext(ctx, `UPDATE article_attempts SET state='scheduled'
 WHERE article=? AND snapshot=? AND provider_id=? AND state='held'
 AND EXISTS (SELECT 1 FROM articles WHERE id=article_attempts.article
 AND revision=article_attempts.revision AND status='queued')`, grant.Article, grant.Snapshot[:], id)
	if err != nil {
		return editorial.ErrHeld
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return editorial.ErrHeld
	}
	return nil
}
