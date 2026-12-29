//go:build studio_no_articles

package host

import (
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/domain/plans"
	features "github.com/elcomware/verso/internal/infrastructure/release"
)

const omittedArticles = features.Articles

func (release) mountArticles(*http.ServeMux, *sql.DB, plans.Source, bool) error { return nil }
