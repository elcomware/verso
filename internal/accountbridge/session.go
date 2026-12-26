package accountbridge

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"github.com/elcomware/social-studio/internal/projectsync"
	"io"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

type session struct {
	AccountID string
	Email     string
	Expiry    time.Time
	Token     string
}

func (s session) valid() bool {
	return validID.MatchString(s.AccountID) && s.Email != "" && len(s.Email) <= 320 && s.Expiry.After(time.Now()) && len(s.Token) > 0 && len(s.Token) < 4096 && !strings.ContainsAny(s.Token, " \t\r\n\x00")
}

func originDir(root, origin string) (string, error) {
	sum := sha256.Sum256([]byte(origin))
	dir := filepath.Join(root, "accounts", hex.EncodeToString(sum[:16]))
	if err := os.MkdirAll(dir, 0700); err != nil {
		return "", err
	}
	info, err := os.Lstat(dir)
	if err != nil || !info.IsDir() || (runtime.GOOS != "windows" && info.Mode().Perm()&0077 != 0) {
		return "", errors.New("a private account storage directory is required")
	}
	return dir, nil
}

const stateFile = "device-session.json"

// Retain only the role needed to reopen device-local work while offline.
// Network-backed operations still require a current authenticated response.
type sessionRecord struct {
	Organisation *projectsync.Organisation `json:"organisation,omitempty"`
	session
	WorkspaceRole string `json:"workspaceRole,omitempty"`
}

func readSession(dir string) (session, error) {
	rec, err := readRecord(dir)
	return rec.session, err
}

func readRecord(dir string) (sessionRecord, error) {
	path := filepath.Join(dir, stateFile)
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return sessionRecord{}, nil
	}
	if err != nil || !info.Mode().IsRegular() || info.Size() > 8192 || runtime.GOOS != "windows" && info.Mode().Perm()&0077 != 0 {
		return sessionRecord{}, errors.New("check the permissions on the private Studio session file")
	}
	f, err := os.Open(path)
	if err != nil {
		return sessionRecord{}, err
	}
	defer f.Close()
	var s sessionRecord
	dec := json.NewDecoder(io.LimitReader(f, 8193))
	if dec.Decode(&s) != nil || dec.Decode(new(any)) != io.EOF || !s.valid() {
		return sessionRecord{}, nil
	}
	if s.Organisation != nil && (!validID.MatchString(s.Organisation.ID) || s.Organisation.ID == s.AccountID || s.Organisation.Pending) {
		return sessionRecord{}, errors.New("invalid stored organisation")
	}
	return s, nil
}

// Each installation is private to the OS user. Never include the session file
// in project backups, exports, server logs or account service configuration.
func storeSession(dir string, s session) error             { return storeRecord(dir, s, "") }
func storeRecord(dir string, s session, role string) error { return storeSelection(dir, s, role, nil) }
func storeSelection(dir string, s session, role string, org *projectsync.Organisation) error {
	path := filepath.Join(dir, stateFile)
	if s.Token == "" {
		err := os.Remove(path)
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return err
	}
	f, err := os.CreateTemp(dir, ".new-session-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(sessionRecord{session: s, WorkspaceRole: role, Organisation: org})
	if err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}
