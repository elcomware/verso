//go:build !studio_no_google

package nativegoogle

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"regexp"
	"sync"
)

const authorizeURL = "https://accounts.google.com/o/oauth2/v2/auth"

var (
	errUnavailable = errors.New("Google sign-in unavailable")
	errCancelled   = errors.New("Google sign-in cancelled or expired")
	clientPattern  = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,180}\.apps\.googleusercontent\.com$`)
)

// Pending belongs to exactly one sign-in attempt. No OAuth data goes to disk.
type Pending struct {
	mu     sync.Mutex
	ctx    context.Context
	cancel context.CancelFunc
	ready  bool
	result Identity
	err    error
}

func (p *Pending) finish(id Identity, err error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.ctx.Err() == nil && !p.ready {
		p.result, p.err, p.ready = id, err, true
	}
}

// Poll returns without waiting for browser input or a network operation.
// Even a successful result can only be consumed once.
func (p *Pending) Poll() (Identity, bool, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.ctx.Err() != nil {
		return Identity{}, true, errCancelled
	}
	if !p.ready {
		return Identity{}, false, nil
	}
	id := p.result
	p.result = Identity{}
	p.cancel()
	return id, true, p.err
}

// Cancel discards both an in-flight exchange and an unclaimed result.
func (p *Pending) Cancel() {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.cancel()
	p.result = Identity{}
}

func randomURLToken() string {
	var b [32]byte
	rand.Read(b[:])
	return base64.RawURLEncoding.EncodeToString(b[:])
}
