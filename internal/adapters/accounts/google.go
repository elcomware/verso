package accounts

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"fmt"
	"html"
	"math/big"
	"net/http"
	"net/url"
	"strings"
	"time"
	"unicode/utf8"
)

type googleAttempt struct {
	state, verifier, mode, device, account, session string
	until                                           time.Time
	remaining                                       int
	digest                                          [32]byte
	user                                            googleUser
	drive                                           googleGrant
}

func (g *googleAuth) discard(id string) {
	if a := g.pending[id]; a != nil {
		delete(g.states, a.state)
		delete(g.pending, id)
	}
}

func (s *service) forgetGoogle(account, session string, others bool) {
	g := s.google
	if g == nil {
		return
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	for key, d := range g.drive {
		if d.account == account && (key != session) == others {
			delete(g.drive, key)
		}
	}
	for id, a := range g.pending {
		if a.account == account && (a.session != session) == others {
			g.discard(id)
		}
	}
}

func (s *service) googleAPI(w http.ResponseWriter, r *http.Request, reply func(any, error), fail func(int, string)) {
	g := s.google
	ctx := r.Context()
	route := r.Method + " " + r.URL.Path
	bad := func() { fail(400, "fields") }
	if r.URL.RawPath != "" {
		bad()
		return
	}
	var u identity
	var digest []byte
	if n := len(r.Header.Values("Authorization")); n > 0 {
		if n != 1 {
			reply(nil, errSession)
			return
		}
		var err error
		u, digest, err = s.authenticate(ctx, r.Header.Get("Authorization"))
		if err != nil {
			reply(nil, err)
			return
		}
	}
	session := string(digest)
	var linked string
	if u.AccountID != "" {
		err := s.db.QueryRowContext(ctx, "SELECT subject FROM google_identities WHERE account=?", u.AccountID).Scan(&linked)
		if err != nil && err != sql.ErrNoRows {
			reply(nil, err)
			return
		}
	}
	if route == "GET /v1/google/status" {
		active := g != nil && g.grant(session, linked, s.now()).token != ""
		reply(map[string]bool{"googleOnly": s.googleOnly(), "enabled": g != nil, "linked": linked != "", "drive": active}, nil)
		return
	}
	if g == nil {
		reply(nil, errGoogleDisabled)
		return
	}
	switch route {
	case "POST /v1/google/start":
		v, ok := fields(w, r, "mode", "device")
		mode := v["mode"]
		if !ok || v["device"] == "" || utf8.RuneCountInString(v["device"]) > 80 || mode != "login" && mode != "link" && mode != "drive" {
			bad()
			return
		}
		if (mode == "login") != (session == "") {
			reply(nil, errSession)
			return
		}
		if mode == "drive" && linked == "" {
			reply(nil, errGoogleLink)
			return
		}
		if mode == "drive" {
			if ok, err := s.permits(ctx, u, "sync.google"); err != nil || !ok {
				reply(nil, errGoogleDrive)
				return
			}
		}
		reply(g.start(s.now(), mode, v["device"], u.AccountID, session))
	case "POST /v1/google/finish":
		v, ok := fields(w, r, "requestId", "code")
		if !ok || !googleRequest.MatchString(v["requestId"]) || !otp.MatchString(v["code"]) {
			bad()
			return
		}
		reply(s.finishGoogle(ctx, u, session, linked, v["requestId"], v["code"]))
	case "POST /v1/google/drive-token", "POST /v1/google/drive-disconnect":
		if session == "" {
			reply(nil, errSession)
			return
		}
		if _, ok := fields(w, r); !ok {
			bad()
			return
		}
		if route == "POST /v1/google/drive-disconnect" {
			g.mu.Lock()
			delete(g.drive, session)
			for id, a := range g.pending {
				if a.session == session && a.mode == "drive" {
					g.discard(id)
				}
			}
			g.mu.Unlock()
			reply(map[string]bool{"ok": true}, nil)
			return
		}
		// Never rely on previously granted Google consent as proof that
		// the current subscription still includes Drive.
		if ok, err := s.permits(ctx, u, "sync.google"); err != nil || !ok {
			reply(nil, errGoogleDrive)
			return
		}
		d := g.grant(session, linked, s.now())
		if d.token == "" {
			reply(nil, errGoogleDrive)
			return
		}
		reply(map[string]any{"accessToken": d.token, "subject": d.subject, "googleOnly": s.googleOnly()}, nil)
	default:
		fail(404, "route")
	}
}

func (g *googleAuth) grant(session, linked string, now time.Time) googleGrant {
	g.mu.Lock()
	defer g.mu.Unlock()
	if d, ok := g.drive[session]; ok && d.subject == linked && d.until.After(now) {
		return d
	}
	delete(g.drive, session)
	return googleGrant{}
}

func (g *googleAuth) start(now time.Time, mode, device, account, session string) (map[string]string, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if !g.window.After(now) {
		g.window = now.Add(time.Minute)
		g.count = 0
	}
	for id, a := range g.pending {
		if !a.until.After(now) {
			g.discard(id)
		}
	}
	if g.count >= 100 || len(g.pending) >= 256 {
		return nil, errLimit
	}
	g.count++
	id := randomHex(32)
	a := &googleAttempt{state: randomHex(32), verifier: randomHex(32), mode: mode, device: device, account: account, session: session, until: now.Add(10 * time.Minute)}
	g.pending[id] = a
	g.states[a.state] = id
	time.AfterFunc(10*time.Minute, func() {
		g.mu.Lock()
		defer g.mu.Unlock()
		// A late callback has its own five-minute completion window.
		if pending := g.pending[id]; pending != nil && pending.remaining == 0 {
			g.discard(id)
		}
	})
	return map[string]string{"url": g.authorization(a), "requestId": id}, nil
}

// The only browser-facing route. Consume state before contacting Google.
// The independently random request ID stays with the initiating Verso host.
func (s *service) googleCallback(w http.ResponseWriter, r *http.Request, locale language) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Referrer-Policy", "no-referrer")
	nonce := randomHex(16)
	w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'nonce-"+nonce+"'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Cross-Origin-Opener-Policy", "same-origin")
	label := func(key string) string { return html.EscapeString(locale.text(key)) }
	head := `<!doctype html><html lang="` + string(locale) + `"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Verso</title><style nonce="` + nonce + `">
    body{background:#f4f6fb;color:#17243c;font:1rem/1.55 system-ui,sans-serif;padding:1rem;margin:0}
    main{background:white;border:1px solid #dbe2ee;border-radius:1.25rem;padding:clamp(1.2rem,4vw,2.4rem);margin:8vh auto;max-width:28rem;overflow-wrap:anywhere}
    strong{color:#5040c3}h1{font-size:1.55rem;line-height:1.2}code{display:block;color:#372ca8;background:#f2f1ff;border-radius:.6rem;text-align:center;font-size:clamp(1.1rem,6vw,1.8rem);letter-spacing:.18em;padding:.5em 0;user-select:all}
    </style><main><strong>Verso</strong>`
	bad := func() {
		w.WriteHeader(http.StatusBadRequest)
		fmt.Fprint(w, head, "<h1>", label("callback_title"), "</h1><p>", label("callback_failed"), "</p></main></html>")
	}
	g := s.google
	if g == nil || r.URL.RawPath != "" || !strings.EqualFold(r.Host, g.host) || len(r.URL.RawQuery) > 8192 {
		bad()
		return
	}
	q, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil || len(q["state"]) != 1 || !googleRequest.MatchString(q.Get("state")) {
		bad()
		return
	}
	g.mu.Lock()
	id := g.states[q.Get("state")]
	a := g.pending[id]
	delete(g.states, q.Get("state"))
	g.mu.Unlock()
	if a == nil {
		bad()
		return
	}
	var ready bool
	defer func() {
		if !ready {
			g.mu.Lock()
			g.discard(id)
			g.mu.Unlock()
		}
	}()
	now := s.now()
	if !a.until.After(now) || q.Has("error") || len(q["code"]) != 1 || q.Get("code") == "" || len(q.Get("code")) > 4096 ||
		q.Has("iss") && (len(q["iss"]) != 1 || q.Get("iss") != "https://accounts.google.com") {
		bad()
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	user, grant, err := g.exchange(ctx, a, q.Get("code"), now)
	if err != nil {
		bad()
		return
	}
	n, err := rand.Int(rand.Reader, big.NewInt(100000000))
	if err != nil {
		bad()
		return
	}
	completion := fmt.Sprintf("%08d", n)
	g.mu.Lock()
	if g.pending[id] == a && a.until.After(s.now()) {
		a.user, a.drive = user, grant
		a.digest = sha256.Sum256([]byte(completion))
		a.remaining = 5
		a.until = s.now().Add(5 * time.Minute)
		ready = true
		time.AfterFunc(5*time.Minute, func() {
			g.mu.Lock()
			defer g.mu.Unlock()
			g.discard(id)
		})
	}
	g.mu.Unlock()
	if !ready {
		bad()
		return
	}
	fmt.Fprintf(w, `%s<h1>%s</h1><p>%s</p><p>%s</p>
    <h2><code>%s</code></h2><p>%s</p></main></html>`, head, label("callback_"+a.mode), html.EscapeString(user.Email), label("callback_enter"), completion, label("callback_expiry"))
}

func (s *service) finishGoogle(ctx context.Context, u identity, session, linked, id, code string) (status, error) {
	g := s.google
	// Recheck a pending consent without holding the Google mutex over
	// entitlement I/O. Consume the request and validate its binding below.
	g.mu.Lock()
	pending := g.pending[id]
	checkDrive := pending != nil && pending.mode == "drive" && pending.session == session && pending.account == u.AccountID
	g.mu.Unlock()
	if checkDrive {
		if ok, err := s.permits(ctx, u, "sync.google"); err != nil || !ok {
			return status{}, errGoogleDrive
		}
	}
	g.mu.Lock()
	a := g.pending[id]
	now := s.now()
	if a == nil || a.session != session || a.account != u.AccountID || a.remaining == 0 || !a.until.After(now) {
		g.mu.Unlock()
		return status{}, errCode
	}
	provided := sha256.Sum256([]byte(code))
	if subtle.ConstantTimeCompare(provided[:], a.digest[:]) != 1 {
		a.remaining--
		if a.remaining == 0 {
			g.discard(id)
		}
		g.mu.Unlock()
		return status{}, errCode
	}
	g.discard(id)
	if a.mode == "drive" {
		d := a.drive
		if linked == "" || linked != d.subject || !d.until.After(now) {
			g.mu.Unlock()
			return status{}, errGoogleDrive
		}
		if d.until.After(u.SessionExpiresAt) {
			d.until = u.SessionExpiresAt
		}
		g.drive[session] = d
		expiry := d.until
		time.AfterFunc(expiry.Sub(now), func() {
			g.mu.Lock()
			defer g.mu.Unlock()
			if g.drive[session].until == expiry {
				delete(g.drive, session)
			}
		})
	}
	g.mu.Unlock()
	switch a.mode {
	case "login":
		return s.googleLogin(ctx, a.user, a.device)
	case "link":
		if a.user.Email != u.Email || linked != "" && linked != a.user.Subject {
			return status{}, errGoogleLink
		}
		res, err := s.db.ExecContext(ctx, `INSERT OR IGNORE INTO google_identities(account,subject)
            SELECT account,? FROM sessions WHERE account=? AND digest=? AND until>?`, a.user.Subject, u.AccountID, []byte(session), now.Unix())
		if err != nil {
			return status{}, err
		}
		if n, err := res.RowsAffected(); err != nil || n != 1 && linked != a.user.Subject {
			return status{}, errGoogleLink
		}
	}
	return s.plan(ctx, u, "", "")
}

// A verified email alone never merges with an existing Verso account. Once
// linked, the stable subject selects the account even if Google changes email.
func (s *service) googleLogin(ctx context.Context, user googleUser, device string) (status, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return status{}, err
	}
	defer tx.Rollback()
	var email string
	err = tx.QueryRowContext(ctx, `SELECT a.email FROM google_identities g JOIN accounts a ON a.id=g.account WHERE g.subject=?`, user.Subject).Scan(&email)
	if err == sql.ErrNoRows {
		// For a new identity, require an address managed by Google.
		if !strings.HasSuffix(user.Email, "@gmail.com") && strings.TrimSpace(user.Domain) == "" {
			return status{}, errGoogleLink
		}
		id := randomHex(16)
		email = user.Email
		res, err := tx.ExecContext(ctx, "INSERT INTO accounts(id,email) VALUES(?,?) ON CONFLICT(email) DO NOTHING", id, email)
		if err != nil {
			return status{}, err
		}
		if n, err := res.RowsAffected(); err != nil || n != 1 {
			return status{}, errGoogleLink
		}
		if _, err = tx.ExecContext(ctx, "INSERT INTO google_identities(account,subject) VALUES(?,?)", id, user.Subject); err != nil {
			return status{}, err
		}
	} else if err != nil {
		return status{}, err
	}
	return s.createSession(ctx, tx, email, device)
}
