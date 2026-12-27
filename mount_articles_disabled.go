//go:build studio_no_articles

package main

import (
	"database/sql"
	"net/http"

	"github.com/elcomware/verso/internal/features"
	"github.com/elcomware/verso/internal/plans"
)

const omittedArticles = features.Articles

func (release) mountArticles(*http.ServeMux, *sql.DB, plans.Source) error { return nil }
