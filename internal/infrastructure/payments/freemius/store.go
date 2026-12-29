package freemius

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"os"
	"strconv"
	"strings"

	"github.com/elcomware/verso/internal/domain/plans"
	"github.com/elcomware/verso/internal/infrastructure/payments/gateways"
)

// Each product and environment has a separate persistent installation.
// A checkout key is memory-only unless a host supplies an external wrapping key.
type store struct {
	db          *sql.DB
	scope       string
	aead        cipher.AEAD
	fingerprint []byte
}

// Configured prevents incomplete operator configuration from enabling the
// unlocked private preview instead of reporting a configuration error.
func Configured() bool {
	return os.Getenv(gateways.Environment) != "" || os.Getenv("STUDIO_FREEMIUS_PRODUCT_ID") != "" ||
		plans.FreemiusIDs(os.Getenv) != (plans.IDs{}) ||
		os.Getenv("STUDIO_FREEMIUS_CHECKOUT_PLAN_ID") != ""
}

func settings() (freemius, store, error) {
	get := func(name string) string { return strings.TrimSpace(os.Getenv("STUDIO_FREEMIUS_" + name)) }
	f := freemius{sandbox: true}
	var s store
	switch get("SANDBOX") {
	case "", "true":
	case "false":
		f.sandbox = false
	default:
		return f, s, fmt.Errorf("STUDIO_FREEMIUS_SANDBOX must be true or false")
	}
	if !Configured() {
		return f, s, nil
	}
	product, err := strconv.ParseInt(get("PRODUCT_ID"), 10, 64)
	if err != nil || product < 1 {
		return f, s, fmt.Errorf("set STUDIO_FREEMIUS_PRODUCT_ID to a positive product ID")
	}
	f.product = product
	f.plans, err = plans.FreemiusIDs(os.Getenv).Mapping()
	if err != nil {
		return f, s, err
	}
	if value := get("CHECKOUT_PLAN_ID"); value != "" {
		id, err := strconv.ParseInt(value, 10, 64)
		if err != nil || !f.plans[value].Paid() || f.sandbox || !allowCheckout {
			return f, s, fmt.Errorf("checkout requires an allowed production plan on a direct commercial build")
		}
		f.checkout = checkoutURL(f.product, id)
		f.checkoutTier = f.plans[value].Public()
	}
	f.checkouts, err = gateways.Load(os.Getenv(gateways.Environment), strconv.FormatInt(product, 10), f.plans, allowCheckout && !f.sandbox, f.checkoutTier, f.checkout)
	if err != nil {
		return f, s, err
	}
	s.scope = fmt.Sprintf("freemius:%d:%t", product, f.sandbox)
	if raw := get("STORAGE_KEY"); raw != "" {
		key, err := base64.StdEncoding.DecodeString(raw)
		if err != nil || len(key) != 32 {
			return f, s, fmt.Errorf("STUDIO_FREEMIUS_STORAGE_KEY must encode 32 bytes in base64")
		}
		block, err := aes.NewCipher(key)
		if err != nil {
			return f, s, errStorage
		}
		s.aead, err = cipher.NewGCMWithRandomNonce(block)
		if err != nil {
			return f, s, errStorage
		}
	}
	return f, s, nil
}

func (s *store) load(c *credentials) error {
	if _, err := s.db.Exec(`CREATE TABLE IF NOT EXISTS billing_installs (
		scope TEXT PRIMARY KEY, uid TEXT NOT NULL, install INTEGER NOT NULL DEFAULT 0,
		fingerprint BLOB, sealed BLOB)`); err != nil {
		return errStorage
	}
	uid := make([]byte, 16)
	rand.Read(uid)
	if _, err := s.db.Exec("INSERT OR IGNORE INTO billing_installs(scope, uid) VALUES(?, ?)", s.scope, hex.EncodeToString(uid)); err != nil {
		return errStorage
	}
	var sealed []byte
	if err := s.db.QueryRow("SELECT uid, install, fingerprint, sealed FROM billing_installs WHERE scope=?", s.scope).
		Scan(&c.UID, &c.Install, &s.fingerprint, &sealed); err != nil {
		return errStorage
	}
	if _, err := hex.DecodeString(c.UID); err != nil || len(c.UID) != 32 || c.Install < 0 ||
		(c.Install > 0 && len(s.fingerprint) != sha256.Size) {
		return errStorage
	}
	if s.aead != nil && len(sealed) > 0 && c.Install > 0 {
		key, err := s.aead.Open(nil, nil, sealed, s.binding(*c))
		if err == nil && s.matches(*c, string(key)) {
			c.Key = string(key)
		}
	}
	return nil
}

func (s *store) binding(c credentials) []byte {
	return fmt.Appendf(nil, "%s:%s:%d", s.scope, c.UID, c.Install)
}

func fingerprint(uid, key string) []byte {
	sum := sha256.Sum256([]byte(uid + ":" + key))
	return sum[:]
}

func (s *store) matches(c credentials, key string) bool {
	return bytes.Equal(s.fingerprint, fingerprint(c.UID, key))
}

func (s *store) save(c credentials) error {
	var digest, sealed []byte
	if c.Install > 0 {
		digest = fingerprint(c.UID, c.Key)
		if s.aead != nil {
			sealed = s.aead.Seal(nil, nil, []byte(c.Key), s.binding(c))
		}
	}
	result, err := s.db.Exec(`UPDATE billing_installs SET install=?, fingerprint=?, sealed=?
		WHERE scope=? AND uid=? AND fingerprint IS ?`, c.Install, digest, sealed, s.scope, c.UID, s.fingerprint)
	if err != nil {
		return errStorage
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return errStorage
	}
	s.fingerprint = digest
	return nil
}
