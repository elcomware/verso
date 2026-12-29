// Package payments selects the installation licence provider. A release
// cannot silently fall back to a free preview after a configuration mistake.
package payments

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"os"

	"github.com/elcomware/verso/internal/domain/plans"
	billing "github.com/elcomware/verso/internal/infrastructure/payments/freemius"
	"github.com/elcomware/verso/internal/ports/hosting"
)

type installation struct{}

// New preserves automatic provider detection for existing installations.
func New() (hosting.Payments, error) {
	switch os.Getenv("STUDIO_PAYMENTS") {
	case "", "auto":
	case "freemius":
		if !billing.Configured() {
			return nil, errors.New("Freemius requires installation settings")
		}
	case "off":
		if billing.Configured() || os.Getenv("STUDIO_FREEMIUS_PACKS") != "" {
			return nil, errors.New("payment settings conflict with STUDIO_PAYMENTS=off")
		}
		return disabled{}, nil
	default:
		return nil, errors.New("unknown installation payment provider")
	}
	return installation{}, nil
}

func (installation) Configured() bool { return billing.Configured() }
func (installation) Mount(m *http.ServeMux, db *sql.DB, preview bool) (func(context.Context) plans.Tier, error) {
	if !preview && os.Getenv("STUDIO_FREEMIUS_SANDBOX") != "false" {
		return nil, errors.New("commercial builds require a production licensing configuration")
	}
	return billing.MountWithTier(m, db)
}
func (installation) Catalogue(m *http.ServeMux, commercial bool, device string) error {
	var offers string
	if commercial && os.Getenv("STUDIO_FREEMIUS_SANDBOX") == "false" {
		offers = os.Getenv("STUDIO_FREEMIUS_PACKS")
	}
	return billing.MountCatalog(m, offers, device)
}

// An explicitly disabled installation cannot acquire a provider later.
type disabled struct{}

func (disabled) Configured() bool { return false }
func (disabled) Mount(*http.ServeMux, *sql.DB, bool) (func(context.Context) plans.Tier, error) {
	return nil, errors.New("installation licensing disabled")
}
func (disabled) Catalogue(m *http.ServeMux, _ bool, device string) error {
	return billing.MountCatalog(m, "", device)
}
