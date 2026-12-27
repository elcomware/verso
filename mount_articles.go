//go:build !studio_no_articles

package main

import (
	"database/sql"
	"net/http"

	"github.com/elcomware/social-studio/internal/articles"
	"github.com/elcomware/social-studio/internal/features"
	"github.com/elcomware/social-studio/internal/plans"
)

const omittedArticles features.Module = 0

func (b release) mountArticles(mux *http.ServeMux, db *sql.DB, source plans.Source) error {
	if !b.Enabled(features.Articles) {
		return nil
	}
	return articles.MountPolicy(mux, db, source)
}
