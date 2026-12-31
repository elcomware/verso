// Package accounts provides the shared identity and entitlement service.
// Only deploy this package on the account host, never in a Verso client.
package accounts

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"net/http"
	"strings"
	"sync/atomic"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/database/hosted"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	"github.com/elcomware/verso/internal/infrastructure/database/seeds"
	"github.com/elcomware/verso/internal/ports"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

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
)

type service struct {
	checkouts    map[plans.Tier]string
	current      atomic.Pointer[policyRevision]
	projectStore projectsync.HostedProjects
	history      projectsync.HostedHistory
	sourceStore  projectsync.HostedSources
	google       *googleAuth
	deviceLimit  int
	projectSync  bool
	annual       *registry
	drafts       map[string]plans.DraftIDs
	marks        [][]byte
	owner        string
	db           *sql.DB
	provider     Provider
	now          func() time.Time
}
type identity struct {
	sessionDigest    [32]byte
	device           string
	AccountID        string    `json:"accountId"`
	Email            string    `json:"email"`
	SessionExpiresAt time.Time `json:"sessionExpiresAt"`
}
type status struct {
	GoogleOnly  bool                     `json:"googleOnly,omitempty"`
	Workspace   projectsync.Workspace    `json:"workspace"`
	DeviceLimit int                      `json:"deviceLimit"`
	Sessions    []ports.DeviceSession    `json:"sessions,omitempty"`
	DevicesUsed int                      `json:"devicesUsed"`
	ProjectSync bool                     `json:"projectSync"`
	AnnualMode  bool                     `json:"annualMode,omitempty"`
	PackIssues  map[string]string        `json:"packIssues,omitempty"`
	Packs       map[string]time.Time     `json:"packs,omitempty"`
	Annual      map[string]plans.Listing `json:"annual,omitempty"`
	Matrix      plans.Matrix             `json:"matrix"`
	Version     int64                    `json:"policyVersion"`
	Owner       bool                     `json:"planOwner,omitempty"`
	Checkouts   map[plans.Tier]string    `json:"checkouts,omitempty"`
	Checkout    string                   `json:"checkout,omitempty"`
	identity
	CheckoutTier plans.Tier `json:"checkoutTier,omitempty"`
	Tier         plans.Tier `json:"tier"`
	Configured   bool       `json:"configured"`
	Sandbox      bool       `json:"sandbox"`
	Activated    bool       `json:"activated"`
	ExpiresAt    *time.Time `json:"expiresAt,omitempty"`
	Token        string     `json:"token,omitempty"`
	Code         string     `json:"code,omitempty"`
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
// leaves paid features unavailable. Configure Google separately before serving.
func New(db *sql.DB, provider Provider) (http.Handler, error) {
	return NewWithOwner(db, provider, "")
}

func NewWithOwner(db *sql.DB, provider Provider, owner string) (http.Handler, error) {
	return NewWithArchive(db, provider, owner, "")
}

func NewWithArchive(db *sql.DB, provider Provider, owner, archive string) (http.Handler, error) {
	var marks [][]byte
	var err error
	if localTrialBuild {
		// Omit the private archive reader and its filenames from the owner ZIP.
		if archive != "" {
			return nil, errors.New("the test helper cannot open a private archive")
		}
	} else if marks, err = readMarks(archive); err != nil {
		return nil, err
	}
	if db == nil {
		return nil, errors.New("account database required")
	}
	if owner != "" && !validTeamID(owner) {
		return nil, errors.New("invalid plan owner account ID")
	}
	if err := migrations.SQLiteAccounts(db); err != nil {
		return nil, err
	}
	if err := seeds.AccountPolicy(db); err != nil {
		return nil, err
	}
	store := hosted.New(db)
	s := &service{
		projectStore: store, history: store, sourceStore: store,
		deviceLimit: DefaultDevices, marks: marks, owner: owner, db: db, provider: provider, now: time.Now,
	}
	return s, nil
}

func randomHex(length int) string {
	v := make([]byte, length)
	rand.Read(v)
	return hex.EncodeToString(v)
}

// Only a verified Google identity reaches this point. The caller owns rollback.
func (s *service) createSession(ctx context.Context, tx *sql.Tx, email, device string) (status, error) {
	var err error
	now := s.now().UTC().Truncate(time.Second)
	u := identity{device: device, Email: email, SessionExpiresAt: now.Add(30 * 24 * time.Hour)}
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
	u.sessionDigest = hash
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
		st.Code = "subscription_retry"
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
	err := s.db.QueryRowContext(ctx, `SELECT a.id,a.email,d.until,d.device FROM sessions d JOIN accounts a ON a.id=d.account WHERE d.digest=? AND d.until>?`, hash[:], s.now().Unix()).Scan(&u.AccountID, &u.Email, &until, &u.device)
	if err == sql.ErrNoRows {
		return identity{}, nil, errSession
	}
	u.sessionDigest = hash
	u.SessionExpiresAt = time.Unix(until, 0).UTC()
	return u, hash[:], err
}

func (s *service) plan(ctx context.Context, u identity, action, key string) (status, error) {
	return s.resolve(ctx, u, action, "", key)
}
func (s *service) resolve(ctx context.Context, u identity, action, offer, key string) (status, error) {
	policy, version, loadErr := s.currentPolicy(ctx)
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
	st.Sessions, loadErr = s.activeDevices(ctx, u)
	if loadErr != nil {
		return status{}, loadErr
	}
	st.DevicesUsed = len(st.Sessions)
	if s.googleOnly() {
		if action != "" {
			return st, errDisabled
		}
		st.GoogleOnly = true
		st.Sandbox = true
		googleTrial(&st)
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
	if !st.Sandbox && plans.DirectChannel(u.device) {
		st.Checkouts = s.checkouts
	}
	// Older desktop clients reported "Desktop" instead of their OS name.
	if !st.Sandbox && (plans.DirectChannel(u.device) || u.device == "Desktop") {
		if c, ok := p.(interface{ Checkout() (string, plans.Tier) }); ok {
			st.Checkout, st.CheckoutTier = c.Checkout()
		}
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
		st.Code = "licence_inactive"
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

func (s *service) activeDevices(ctx context.Context, u identity) ([]ports.DeviceSession, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT device,until,digest,digest=? AS is_current FROM sessions
 WHERE account=? AND until>? ORDER BY is_current DESC,until DESC,device,digest`, u.sessionDigest[:], u.AccountID, s.now().Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var list []ports.DeviceSession
	for rows.Next() {
		var d ports.DeviceSession
		var until int64
		var digest []byte
		if err := rows.Scan(&d.Device, &until, &digest, &d.Current); err != nil {
			return nil, err
		}
		if !d.Current {
			d.Ref = u.deviceRef(digest)
		}
		d.ExpiresAt = time.Unix(until, 0).UTC()
		list = append(list, d)
	}
	return list, rows.Err()
}
