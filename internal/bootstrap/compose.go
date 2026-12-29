// Package bootstrap connects host ports to provider factories. It has no
// dependency on a concrete shell, database driver or payment SDK.
package bootstrap

import (
	"io/fs"

	"github.com/elcomware/verso/internal/infrastructure/database"
	"github.com/elcomware/verso/internal/infrastructure/logging"
	"github.com/elcomware/verso/internal/infrastructure/payments"
	"github.com/elcomware/verso/internal/ports/hosting"
)

func Compose(assets fs.ReadFileFS, origin string) (hosting.Services, error) {
	billing, err := payments.New()
	if err != nil {
		return hosting.Services{}, err
	}
	return hosting.Services{
		Assets:        assets,
		AccountURL:    origin,
		Payments:      billing,
		OpenJournal:   logging.New,
		OpenWorkspace: database.OpenWorkspace,
		Storage:       database.Server{},
	}, nil
}

func Run(assets fs.ReadFileFS, origin string, start hosting.Start) error {
	services, err := Compose(assets, origin)
	if err != nil {
		return err
	}
	return start(services)
}
