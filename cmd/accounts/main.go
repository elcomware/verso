// Command accounts serves the shared identity API behind a TLS reverse proxy.
package main

import (
	"context"
	"database/sql"
	"errors"
	"flag"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/elcomware/social-studio/internal/accounts"
	"github.com/elcomware/social-studio/internal/plans"
	_ "modernc.org/sqlite"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
func run() error {
	devices := flag.Int("devices", accounts.DefaultDevices, "concurrent signed-in installations per account")
	projectSync := flag.Bool("project-sync", false, "enable the private opt-in project and original media pilot")
	listen := flag.String("listen", accounts.GoogleLocalListen, "loopback IP and port")
	googleLocal := flag.Bool("google-local-test", false, "Google-only development server on 127.0.0.1:7892, isolated database and explicit sandbox required")
	googleFile := flag.String("google-local-json", "", "private Google Web client JSON path for -google-local-test only")
	data := flag.String("data", "", "private account database directory")
	workspaceAccount := flag.String("workspace-account", "", "existing account ID to restrict or reinstate, with -workspace-role")
	workspaceRole := flag.String("workspace-role", "", "set owner, editor, brand-manager, reviewer or revoked in the private database and exit")
	flag.Parse()
	host, _, err := net.SplitHostPort(*listen)
	if err != nil || !net.ParseIP(host).IsLoopback() {
		return errors.New("listen must be a loopback address")
	}
	if *data == "" {
		return errors.New("specify -data for account storage")
	}
	if err = os.MkdirAll(*data, 0700); err != nil {
		return err
	}
	info, err := os.Lstat(*data)
	if err != nil || !info.IsDir() || info.Mode().Perm()&0077 != 0 {
		return errors.New("use a private account directory with mode 0700")
	}
	if *workspaceAccount != "" || *workspaceRole != "" {
		if *googleLocal || *googleFile != "" {
			return errors.New("Google test mode cannot change workspace roles")
		}
		return setWorkspaceRole(*data, *workspaceAccount, *workspaceRole)
	}
	mode := os.Getenv("STUDIO_FREEMIUS_SANDBOX")
	if mode != "" && mode != "true" && mode != "false" {
		return errors.New("STUDIO_FREEMIUS_SANDBOX must be true or false")
	}
	sandbox := mode != "false"
	google, err := googleSettings(*googleLocal, *googleFile, *listen)
	if err != nil {
		return err
	}
	database := "accounts.db"
	if *googleLocal {
		database = testDatabase
		log.Print("TEST ONLY. Google sign-in over loopback. Paid access is disabled.")
	}
	provider, err := accounts.NewFreemiusPlans(os.Getenv("STUDIO_FREEMIUS_PRODUCT_ID"), plans.FreemiusIDs(os.Getenv), os.Getenv("STUDIO_ACCOUNTS_FREEMIUS_TOKEN"), os.Getenv("STUDIO_FREEMIUS_CHECKOUT_PLAN_ID"), sandbox)
	if err != nil {
		return err
	}
	db, err := sql.Open("sqlite", filepath.Join(*data, database))
	if err != nil {
		return err
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if _, err = db.Exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL"); err != nil {
		return err
	}
	h, err := accounts.NewWithArchive(db, provider, os.Getenv("STUDIO_ACCOUNTS_PLAN_OWNER_ID"), os.Getenv("STUDIO_ACCOUNTS_PRIVATE_ARCHIVE"))
	if err != nil {
		return err
	}
	if err = google.configure(h, *googleLocal, *listen); err != nil {
		return err
	}
	if err = accounts.ConfigureAccess(h, *devices, *projectSync); err != nil {
		return err
	}
	if err = accounts.WithOfferDrafts(h, os.Getenv("STUDIO_ACCOUNTS_OFFER_DRAFTS"), sandbox); err != nil {
		return err
	}
	if err = accounts.WithAnnualSandbox(h, os.Getenv("STUDIO_ACCOUNTS_ANNUAL_SANDBOX"), sandbox); err != nil {
		return err
	}
	srv := http.Server{Addr: *listen, Handler: h, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 25 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16 << 10}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	done := make(chan error, 1)
	go func() { done <- srv.ListenAndServe() }()
	log.Printf("Studio accounts listening on %s", *listen)
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		deadline, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		if err = srv.Shutdown(deadline); err != nil {
			_ = srv.Close()
			return err
		}
		return nil
	}
}
