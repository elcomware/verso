//go:build !studio_no_articles

package main

import (
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/articles"
	"github.com/elcomware/verso/internal/features"
	"github.com/elcomware/verso/internal/plans"
)

const omittedArticles features.Module = 0

func (b release) mountArticles(mux *http.ServeMux, db *sql.DB, source plans.Source) error {
	if !b.Enabled(features.Articles) {
		return nil
	}
	return articles.MountEditors(mux, db, source, b.build.Restricts("articles", "books"))
}
