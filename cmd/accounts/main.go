// Command accounts serves the shared identity API behind a TLS reverse proxy.
package main

import (
	"context"
	"crypto/tls"
	"database/sql"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/mail"
	"net/smtp"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/elcomware/social-studio/internal/accounts"
	"github.com/elcomware/social-studio/internal/plans"
	_ "modernc.org/sqlite"
)

type outbox string

func (d outbox) Send(ctx context.Context, email, code string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	f, err := os.CreateTemp(string(d), ".pending-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(map[string]string{"email": email, "code": code})
	if e := f.Close(); e != nil {
		return e
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), filepath.Join(string(d), filepath.Base(f.Name())[1:]+".json"))
}

type delivery struct {
	address, hostname, from, user, password string
}

func (m delivery) Send(ctx context.Context, email, code string) error {
	dial := tls.Dialer{NetDialer: &net.Dialer{Timeout: 4 * time.Second}, Config: &tls.Config{ServerName: m.hostname, MinVersion: tls.VersionTLS12}}
	conn, err := dial.DialContext(ctx, "tcp", m.address)
	if err != nil {
		return err
	}
	defer conn.Close()
	stop := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stop()
	if err = conn.SetDeadline(time.Now().Add(6 * time.Second)); err != nil {
		return err
	}
	client, err := smtp.NewClient(conn, m.hostname)
	if err != nil {
		return err
	}
	defer client.Close()
	if err = client.Auth(smtp.PlainAuth("", m.user, m.password, m.hostname)); err != nil {
		return err
	}
	if err = client.Mail(m.from); err != nil {
		return err
	}
	if err = client.Rcpt(email); err != nil {
		return err
	}
	data, err := client.Data()
	if err != nil {
		return err
	}
	_, err = fmt.Fprintf(data, "From: Social Studio <%s>\r\nTo: <%s>\r\nDate: %s\r\nSubject: Your Social Studio sign-in code\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nUse %s to sign in to Social Studio. Your code expires in ten minutes.\r\nDo not share it with anyone. If you did not request this code, ignore this email.\r\n", m.from, email, time.Now().UTC().Format(time.RFC1123Z), code)
	if err != nil {
		return err
	}
	if err = data.Close(); err != nil {
		return err
	}
	_ = client.Quit()
	return nil
}

func mailer(sandbox bool) (accounts.Sender, error) {
	env := func(name string) string { return os.Getenv("STUDIO_ACCOUNTS_" + name) }
	m := delivery{address: env("SMTP_ADDR"), from: env("SMTP_FROM"), user: env("SMTP_USER"), password: env("SMTP_PASSWORD")}
	if d := env("DEV_OUTBOX"); d != "" {
		if !sandbox || m.address != "" || m.from != "" || m.password != "" || m.user != "" {
			return nil, errors.New("local outbox requires sandbox mode without SMTP")
		}
		if err := os.MkdirAll(d, 0700); err != nil {
			return nil, err
		}
		info, err := os.Lstat(d)
		if err != nil || !info.IsDir() || info.Mode().Perm()&0077 != 0 {
			return nil, errors.New("use a private outbox directory with mode 0700")
		}
		log.Print("TEST ONLY. Codes are delivered to a private local outbox. Do not proxy this endpoint.")
		return outbox(d), nil
	}
	host, port, err := net.SplitHostPort(m.address)
	a, e := mail.ParseAddress(m.from)
	if err != nil || e != nil || a.Address != m.from || strings.ContainsAny(m.from, "\r\n<>") || m.user == "" || m.password == "" || host == "" || port == "" {
		return nil, errors.New("configure STUDIO_ACCOUNTS_SMTP_ADDR, SMTP_FROM, SMTP_USER and SMTP_PASSWORD with the same prefix")
	}
	m.hostname = host
	return m, nil
}
func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
func run() error {
	devices := flag.Int("devices", accounts.DefaultDevices, "concurrent signed-in installations per account")
	projectSync := flag.Bool("project-sync", false, "enable the private opt-in project and original media pilot")
	listen := flag.String("listen", accounts.GoogleLocalListen, "loopback IP and port")
	googleLocal := flag.Bool("google-local-test", false, "Google-only development server on 127.0.0.1:7892, isolated database, sandbox and private outbox required")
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
	sender, err := mailer(sandbox)
	if err != nil {
		return err
	}
	google, err := googleSettings(*googleLocal, *googleFile, *listen, sender)
	if err != nil {
		return err
	}
	database := "accounts.db"
	if *googleLocal {
		database = testDatabase
		log.Print("TEST ONLY. Google sign-in over loopback. Paid access and email sign-in are disabled.")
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
	h, err := accounts.NewWithArchive(db, sender, provider, os.Getenv("STUDIO_ACCOUNTS_PLAN_OWNER_ID"), os.Getenv("STUDIO_ACCOUNTS_PRIVATE_ARCHIVE"))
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
