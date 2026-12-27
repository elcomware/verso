// Package accounts provides the shared identity and entitlement service.
// Only deploy this package on the account host, never in a Studio client.
package accounts

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/elcomware/social-studio/internal/plans"
	"github.com/elcomware/social-studio/internal/projectsync"
)

type Sender interface {
	Send(ctx context.Context, email, code string) error
}
type Grant struct {
	Tier      plans.Tier
	ID        string
	ExpiresAt time.Time
}
type Provider interface {
	Scope() string
	Sandbox() bool
	Verify(ctx context.Context, email, key string) (Grant, error)
	Refresh(ctx context.Context, email, id string) (Grant, error)
}

var (
	ErrIneligible = errors.New("no active subscription matching this account")
	errSlots      = errors.New("device limit reached")
	errSession    = errors.New("sign in again")
	errCode       = errors.New("code is invalid or expired")
	errLimit      = errors.New("request limit reached")
	errDisabled   = errors.New("subscription linking is unavailable")
	errConflict   = errors.New("subscription link conflict")
	errProvider   = errors.New("subscription check failed")
	errMail       = errors.New("email delivery failed")
)

type challenge struct {
	digest      [32]byte
	until, next time.Time
	remaining   int
}
type service struct {
	google      *googleAuth
	deviceLimit int
	projectSync bool
	annual      *registry
	drafts      map[string]plans.DraftIDs
	marks       [][]byte
	owner       string
	db          *sql.DB
	sender      Sender
	provider    Provider
	now         func() time.Time
	mu          sync.Mutex
	codes       map[string]challenge
	// An installation-independent ceiling supplements per-email limits.
	rateWindow time.Time
	requests   int
}
type identity struct {
	AccountID        string    `json:"accountId"`
	Email            string    `json:"email"`
	SessionExpiresAt time.Time `json:"sessionExpiresAt"`
}
type status struct {
	GoogleOnly  bool                     `json:"googleOnly,omitempty"`
	Workspace   projectsync.Workspace    `json:"workspace"`
	DeviceLimit int                      `json:"deviceLimit"`
	DevicesUsed int                      `json:"devicesUsed"`
	ProjectSync bool                     `json:"projectSync"`
	AnnualMode  bool                     `json:"annualMode,omitempty"`
	PackIssues  map[string]string        `json:"packIssues,omitempty"`
	Packs       map[string]time.Time     `json:"packs,omitempty"`
	Annual      map[string]plans.Listing `json:"annual,omitempty"`
	Matrix      plans.Matrix             `json:"matrix"`
	Version     int64                    `json:"policyVersion"`
	Owner       bool                     `json:"planOwner,omitempty"`
	Checkout    string                   `json:"checkout,omitempty"`
	identity
	CheckoutTier plans.Tier `json:"checkoutTier,omitempty"`
	Tier         plans.Tier `json:"tier"`
	Configured   bool       `json:"configured"`
	Sandbox      bool       `json:"sandbox"`
	Activated    bool       `json:"activated"`
	ExpiresAt    *time.Time `json:"expiresAt,omitempty"`
	Token        string     `json:"token,omitempty"`
	Error        string     `json:"error,omitempty"`
	// Exact edition references accompany only active pack licences.
	PackReleases map[string]plans.PackRelease `json:"packReleases,omitempty"`
}

const DefaultDevices = 3

// ConfigureAccess runs before serving. A slot is one active installation
// session. A platform name is a display label, never a unique identifier.
func ConfigureAccess(h http.Handler, devices int, projectSync bool) error {
	s, ok := h.(*service)
	if !ok || devices < 1 || devices > 1000 {
		return errors.New("choose between 1 and 1000 devices per account")
	}
	s.deviceLimit, s.projectSync = devices, projectSync
	return nil
}

// New creates tables in an operator-owned SQLite database. A nil provider
// allows email sign-in while paid features stay unavailable.
func New(db *sql.DB, sender Sender, provider Provider) (http.Handler, error) {
	return NewWithOwner(db, sender, provider, "")
}

func NewWithOwner(db *sql.DB, sender Sender, provider Provider, owner string) (http.Handler, error) {
	return NewWithArchive(db, sender, provider, owner, "")
}

func NewWithArchive(db *sql.DB, sender Sender, provider Provider, owner, archive string) (http.Handler, error) {
	marks, err := readMarks(archive)
	if err != nil {
		return nil, err
	}
	if db == nil || sender == nil {
		return nil, errors.New("account database and mail delivery required")
	}
	_, err = db.Exec(`
 CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS google_identities(account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, subject TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS private_pack_grants(account TEXT PRIMARY KEY REFERENCES accounts(id), until INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(digest BLOB PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), device TEXT NOT NULL, until INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS account_sessions ON sessions(account,until);
 CREATE INDEX IF NOT EXISTS session_lifetime ON sessions(until);

 CREATE TABLE IF NOT EXISTS grants(scope TEXT NOT NULL, account TEXT NOT NULL REFERENCES accounts(id), reference TEXT NOT NULL, PRIMARY KEY(scope,account), UNIQUE(scope,reference));`)
	if err != nil {
		return nil, err
	}
	if err := initOrganisations(db); err != nil {
		return nil, err
	}
	if _, err := db.Exec(preferenceSchema); err != nil {
		return nil, err
	}
	if err := initMemberships(db); err != nil {
		return nil, err
	}
	if err := migrateSources(db); err != nil {
		return nil, err
	}
	if err := initPolicy(db, owner); err != nil {
		return nil, err
	}
	s := &service{deviceLimit: DefaultDevices, marks: marks, owner: owner, db: db, sender: sender, provider: provider, now: time.Now, codes: make(map[string]challenge)}
	return s, nil
}

func (s *service) issue(ctx context.Context, email string) error {
	n, err := rand.Int(rand.Reader, big.NewInt(100000000))
	if err != nil {
		return err
	}
	code := fmt.Sprintf("%08d", n)
	s.mu.Lock()
	now := s.now()
	if !s.rateWindow.After(now) {
		for key, entry := range s.codes {
			if !entry.until.After(now) {
				delete(s.codes, key)
			}
		}
		s.rateWindow = now.Add(time.Minute)
		s.requests = 0
	}
	if s.requests >= 100 || s.codes[email].next.After(now) {
		s.mu.Unlock()
		return errLimit
	}
	s.requests++
	c := challenge{digest: sha256.Sum256([]byte(code)), until: now.Add(10 * time.Minute), next: now.Add(45 * time.Second), remaining: 5}
	s.codes[email] = c
	s.mu.Unlock()
	if err = s.sender.Send(ctx, email, code); err != nil {
		s.mu.Lock()
		if s.codes[email] == c {
			delete(s.codes, email)
		}
		s.mu.Unlock()
		return errMail
	}
	return nil
}

func (s *service) consume(email, code string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	challenge, ok := s.codes[email]
	if !ok || challenge.remaining <= 0 || !challenge.until.After(s.now()) {
		return false
	}
	submitted := sha256.Sum256([]byte(code))
	if subtle.ConstantTimeCompare(submitted[:], challenge.digest[:]) != 1 {
		challenge.remaining--
		s.codes[email] = challenge
		return false
	}
	delete(s.codes, email)
	return true
}

func randomHex(length int) string {
	v := make([]byte, length)
	rand.Read(v)
	return hex.EncodeToString(v)
}

func (s *service) login(ctx context.Context, email, code, device string) (status, error) {
	if !s.consume(email, code) {
		return status{}, errCode
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return status{}, err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, "INSERT INTO accounts(id,email) VALUES(?,?) ON CONFLICT(email) DO NOTHING", randomHex(16), email); err != nil {
		return status{}, err
	}
	return s.createSession(ctx, tx, email, device)
}

// Email proof and Google proof share the same device limit, session lifetime,
// workspace and entitlement checks. The caller owns rollback on every failure.
func (s *service) createSession(ctx context.Context, tx *sql.Tx, email, device string) (status, error) {
	var err error
	now := s.now().UTC().Truncate(time.Second)
	u := identity{Email: email, SessionExpiresAt: now.Add(30 * 24 * time.Hour)}
	if err = tx.QueryRowContext(ctx, "SELECT id FROM accounts WHERE email=?", email).Scan(&u.AccountID); err != nil {
		return status{}, err
	}
	if _, err = tx.ExecContext(ctx, "DELETE FROM sessions WHERE until<=?", now.Unix()); err != nil {
		return status{}, err
	}
	// The earlier writes hold SQLite's writer lock until commit, so simultaneous
	// sign-ins cannot claim the same final slot.
	var used int
	if err = tx.QueryRowContext(ctx, "SELECT COUNT(*) FROM sessions WHERE account=?", u.AccountID).Scan(&used); err != nil {
		return status{}, err
	}
	if used >= s.deviceLimit {
		return status{}, errSlots
	}
	token := randomHex(32)
	hash := sha256.Sum256([]byte(token))
	if _, err = tx.ExecContext(ctx, "INSERT INTO sessions(digest,account,device,until) VALUES(?,?,?,?)", hash[:], u.AccountID, device, u.SessionExpiresAt.Unix()); err != nil {
		return status{}, err
	}
	if err = tx.Commit(); err != nil {
		return status{}, err
	}
	st, err := s.plan(ctx, u, "", "")
	if err != nil && !errors.Is(err, errProvider) {
		_, _ = s.db.ExecContext(context.WithoutCancel(ctx), "DELETE FROM sessions WHERE digest=?", hash[:])
		return status{}, err
	}
	if err != nil {
		st.Tier = plans.Free
		st.Error = "Subscription check unavailable. Refresh your plan."
	}
	st.Token = token
	return st, nil
}

func (s *service) authenticate(ctx context.Context, bearer string) (identity, []byte, error) {
	token, ok := strings.CutPrefix(bearer, "Bearer ")
	if !ok || len(token) != 64 {
		return identity{}, nil, errSession
	}
	hash := sha256.Sum256([]byte(token))
	var u identity
	var until int64
	err := s.db.QueryRowContext(ctx, `SELECT a.id,a.email,d.until FROM sessions d JOIN accounts a ON a.id=d.account WHERE d.digest=? AND d.until>?`, hash[:], s.now().Unix()).Scan(&u.AccountID, &u.Email, &until)
	if err == sql.ErrNoRows {
		return identity{}, nil, errSession
	}
	u.SessionExpiresAt = time.Unix(until, 0).UTC()
	return u, hash[:], err
}

func (s *service) plan(ctx context.Context, u identity, action, key string) (status, error) {
	return s.resolve(ctx, u, action, "", key)
}
func (s *service) resolve(ctx context.Context, u identity, action, offer, key string) (status, error) {
	policy, version, loadErr := s.snapshot(ctx, 0)
	if loadErr != nil {
		return status{}, loadErr
	}
	st := status{identity: u, Tier: plans.Free, Version: version, Matrix: policy.Matrix, Owner: u.AccountID != "" && u.AccountID == s.owner}
	st.Workspace, loadErr = s.membership(ctx, u.AccountID)
	if loadErr != nil {
		return status{}, loadErr
	}
	st.ProjectSync = s.projectSync
	st.DeviceLimit = s.deviceLimit
	if err := s.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM sessions WHERE account=? AND until>?", u.AccountID, s.now().Unix()).Scan(&st.DevicesUsed); err != nil {
		return status{}, err
	}
	if s.googleOnly() {
		if action != "" {
			return st, errDisabled
		}
		st.GoogleOnly = true
		st.Sandbox = true
		return st, nil
	}
	if s.annual != nil {
		st.Sandbox = true
		st.AnnualMode = true
		st.Annual = s.annual.list(policy)
		return s.restoreAnnual(ctx, st, action, offer, key)
	}
	p := s.provider
	if p == nil {
		if action != "" {
			return st, errDisabled
		}
		return st, nil
	}
	st.Configured = true
	st.Sandbox = p.Sandbox()
	if c, ok := p.(interface{ Checkout() (string, plans.Tier) }); ok && !st.Sandbox {
		st.Checkout, st.CheckoutTier = c.Checkout()
	}
	if action == "deactivate" {
		_, err := s.db.ExecContext(ctx, "DELETE FROM grants WHERE scope=? AND account=?", p.Scope(), u.AccountID)
		return st, err
	}
	var g Grant
	var err error
	if action == "activate" {
		g, err = p.Verify(ctx, u.Email, key)
	} else {
		var id string
		err = s.db.QueryRowContext(ctx, "SELECT reference FROM grants WHERE scope=? AND account=?", p.Scope(), u.AccountID).Scan(&id)
		if err == sql.ErrNoRows {
			return st, nil
		}
		if err != nil {
			return st, err
		}
		st.Activated = true
		g, err = p.Refresh(ctx, u.Email, id)
		if err == nil && g.ID != id {
			err = ErrIneligible
		}
	}
	if err != nil && !errors.Is(err, ErrIneligible) {
		return st, errProvider
	}
	if err != nil || !g.Tier.Paid() || g.ID == "" || !g.ExpiresAt.IsZero() && !s.now().Before(g.ExpiresAt) {
		if action == "activate" {
			return st, ErrIneligible
		}
		st.Error = "The linked licence is no longer active for this account."
		return st, nil
	}
	if action == "activate" {
		_, err = s.db.ExecContext(ctx, `INSERT OR IGNORE INTO grants(scope,account,reference) VALUES(?,?,?)`, p.Scope(), u.AccountID, g.ID)
		if err != nil {
			return st, err
		}
	}
	// A concurrent unlink during a network refresh must take effect before
	// returning a grant. Unique constraints also prevent dual ownership.
	var linked string
	err = s.db.QueryRowContext(ctx, "SELECT reference FROM grants WHERE scope=? AND account=?", p.Scope(), u.AccountID).Scan(&linked)
	if err != nil && err != sql.ErrNoRows {
		return st, err
	}
	if linked != g.ID {
		return st, errConflict
	}
	st.Activated = true
	st.Tier = g.Tier
	if !g.ExpiresAt.IsZero() {
		end := g.ExpiresAt.UTC()
		st.ExpiresAt = &end
	}
	return st, nil
}
