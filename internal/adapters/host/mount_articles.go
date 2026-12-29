//go:build !studio_no_articles

package host

import (
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/adapters/articles"
	"github.com/elcomware/verso/internal/domain/plans"
	features "github.com/elcomware/verso/internal/infrastructure/release"
)

const omittedArticles features.Module = 0

func (b release) mountArticles(mux *http.ServeMux, db *sql.DB, source plans.Source, preview bool) error {
	if !b.Enabled(features.Articles) {
		return nil
	}
	return articles.MountEditors(mux, db, source, !preview || b.build.Restricts("articles", "books"))
}
