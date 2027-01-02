package accountbridge

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/elcomware/verso/internal/application/syncservice"
	"github.com/elcomware/verso/internal/domain/plans"
	features "github.com/elcomware/verso/internal/infrastructure/release"
	"github.com/elcomware/verso/internal/ports/projectsync"
)

const workspaceHeader = "X-Studio-Workspace"

// OpenWorkspace assembles an isolated data store and its queue. Its stop
// function joins the workers and closes the database before another user edits.
type OpenWorkspace func(directory string, connected bool, canPost plans.Source, cloud projectsync.Remote) (http.Handler, func(), error)

type Config struct {
	Build                                  plans.Build
	Features                               features.Set
	Origin, Directory, Device, PublisherID string
	Mobile, Commercial                     bool
	LocalRestore                           bool
	Open                                   OpenWorkspace
	CopyGuestPoster                        func(ctx context.Context, source, destination, id string, revision int64) error
	// InstallationTier is the direct desktop licence verifier. A Google
	// identity neither creates a licence nor supplies this value.
	InstallationTier func(context.Context) plans.Tier
}

type workspace struct {
	google       googlePending
	transfer     driveTransfer
	organisation *projectsync.Organisation
	localOrg     *localSpace
	accessMu     sync.Mutex
	draft        string
	rejected     bool
	role         string
	transfers    *atomic.Bool
	lease        editorLease
	session
	generation string
	api        http.Handler
	stop       func()
}

type bridge struct {
	device  *deviceAccess
	config  Config
	dir     string
	remote  remote
	mu      sync.RWMutex
	active  *workspace
	restore *pendingLocalRestore
}

func New(c Config) (http.Handler, func(), error) {
	origin, err := endpoint(c.Origin, !c.Commercial)
	if err != nil {
		return nil, nil, err
	}
	if c.Open == nil || c.Directory == "" || c.Device == "" || c.PublisherID != "" && !validID.MatchString(c.PublisherID) {
		return nil, nil, errors.New("invalid Verso workspace configuration or publisher account ID")
	}
	dir, err := originDir(c.Directory, origin)
	if err != nil {
		return nil, nil, err
	}
	record, err := readRecord(dir)
	if err != nil {
		return nil, nil, err
	}
	client := &http.Client{Timeout: 12 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	b := &bridge{config: c, dir: dir, remote: remote{origin, client, c.Commercial}}
	if err := b.switchWorkspace(record.session, record.Organisation, record.WorkspaceRole); err != nil {
		return nil, nil, err
	}

	return b, b.close, nil
}

func (b *bridge) close() {
	b.mu.Lock()
	defer b.mu.Unlock()
	_ = b.abandonRestore()
	if b.device != nil {
		b.device.disconnect()
	}
	if b.active != nil {
		b.active.transfer.stop()
		b.active.stop()
		b.active = nil
	}
}

// An immutable session is captured for the entire life of a worker. A
// subsequent login cannot lend an old delivery the new customer's access.
func (b *bridge) switchTo(s session) error { return b.switchWorkspace(s, nil, "") }
func (b *bridge) switchWorkspace(s session, org *projectsync.Organisation, role string) error {
	path := b.config.Directory
	var local *localSpace
	if s.Token != "" {
		path = filepath.Join(b.dir, "profile-"+s.AccountID)
	} else {
		var err error
		if local, err = b.restoredClient(path); err != nil {
			return err
		}
		path = spaceRoot(path, local)
	}
	if org != nil {
		if !s.valid() || !validID.MatchString(org.ID) || org.Pending || s.AccountID == org.ID {
			return errors.New("invalid organisation selection")
		}
		path = filepath.Join(path, "organisations", org.ID)
	}
	client := b.remote.scoped(org)
	connected := org == nil && s.AccountID != "" && s.AccountID == b.config.PublisherID
	workspaceID := s.AccountID
	if org != nil {
		workspaceID = org.ID
	}
	canPost := client.decisionsFor(s, connected, workspaceID, b.config.Build)
	transfers := new(atomic.Bool)
	var cloud projectsync.Remote
	if s.Token != "" {
		cloud = projectClient{client, s, transfers}
	}
	api, stop, err := b.config.Open(path, connected, canPost, cloud)
	if err != nil {
		return err
	}
	if b.active != nil || s.Token == "" {
		if err := storeSelection(b.dir, s, role, org); err != nil {
			stop()
			return err
		}
	}
	if b.active != nil {
		if b.active.Token != s.Token {
			b.forget(b.active.session)
		}
		_ = b.abandonRestore()
		b.active.transfer.stop()
		b.active.stop()
	}
	b.active = &workspace{localOrg: local, organisation: org, role: role, transfers: transfers, session: s, generation: rand.Text(), api: api, stop: stop}
	return nil
}

func reply(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, status int) {
	msg := map[int]string{
		400: "Check the account details and try again.",
		401: "Sign in again with Google.",
		403: "This action is unavailable on this device.",
		409: "Check the current account and subscription link.",
		410: "Sign-in expired. Start again.",
		422: "Check your key, plan and billing email.",
		423: "All device slots are in use. Sign out on another device first.",
		429: "Please wait before trying again.",
		500: "Could not open your private workspace.",
		503: "Account service unavailable. Try again shortly.",
	}[status]
	reply(w, status, map[string]string{"error": msg})
}

func (b *bridge) offerAllowed(v result, key string) bool {
	tier := plans.Free
	if v.entitled(time.Now()) {
		tier = v.Tier.Public()
	}
	return b.config.Features.Enabled(features.Packs) && b.config.Build.Allows(tier, "packs") && b.config.Build.Allows(tier, key)
}

func (b *bridge) report(w http.ResponseWriter, v result, message string) {
	// During bootstrap the host may replace a revoked or expired account
	// with the last guest client. Bind storage metadata to the final store.
	if b.localEnabled() {
		b.localHeader(w)
	}
	s := b.active.session
	b.active.lease.remember(v, time.Now())
	out := map[string]any{
		"accountEnabled": true, "signedIn": s.Token != "", "accountId": s.AccountID,
		"email": s.Email, "device": b.config.Device, "tier": "free",
		"sandbox": v.Sandbox, "configured": v.Configured, "activated": v.Activated, "needsKey": false,
	}
	if v.GoogleOnly {
		out["googleOnly"] = true
	}
	out["projectSync"] = v.ProjectSync
	if s.valid() && b.active.transfers != nil {
		if b.active.organisation != nil {
			out["organisationId"] = b.active.workspaceID()
		}
		if v.Workspace.ID == b.active.workspaceID() && v.AccountID == s.AccountID && v.Email == s.Email {
			// The report holds the installation write lock. Refresh display metadata
			// here so concurrent profile reads never observe a half-updated zone.
			if org := v.Workspace.Organisation; b.active.organisation != nil && org != nil &&
				org.ID == b.active.workspaceID() && org.Role == v.Workspace.Role && !org.Pending && *org != *b.active.organisation {
				next := *org
				b.active.organisation = &next
				if b.active.role == org.Role && b.dir != "" {
					_ = storeSelection(b.dir, s, org.Role, &next)
				}
			}
			b.recordMembership(v.Workspace, v.ProjectSync)
			out["workspace"] = v.Workspace
		} else {
			// Cached plans never contain a workspace. Only a known outage
			// may restore the last role for local drafts and review.
			if message == "" {
				b.recordMembership(syncservice.Membership(b.active.workspaceID(), "revoked", false), false)
			}
			b.active.transfers.Store(false)
			out["projectSync"] = false
			out["workspace"] = b.active.offline()
		}
	}
	if v.DeviceLimit > 0 && v.DeviceLimit <= 1000 {
		out["deviceLimit"] = v.DeviceLimit
		if s.Token != "" {
			out["devicesUsed"] = v.DevicesUsed
			if s.valid() && s.AccountID == v.AccountID && s.Email == v.Email && len(v.Sessions) > 0 && len(v.Sessions) == v.DevicesUsed && len(v.Sessions) <= v.DeviceLimit {
				out["sessions"] = v.Sessions
			}
		}
	}
	if v.Matrix != nil {
		out["matrix"] = v.Matrix
		out["policyVersion"] = v.Version
	}
	if b.config.Features.Enabled(features.Plans) && b.active.organisation == nil && v.Owner && s.Token != "" {
		out["planOwner"] = true
	}
	if v.entitled(time.Now()) {
		out["tier"] = v.Tier
	}
	if v.Expires != nil {
		out["expiresAt"] = v.Expires
	}
	if v.Activated && out["tier"] == "free" && message == "" {
		message = "The linked subscription is no longer active."
	}
	if message != "" {
		out["error"] = message
	}
	if v.AnnualMode && s.valid() && v.AccountID == s.AccountID {
		if b.config.Features.Enabled(features.Plans) {
			out["annualMode"] = true
		}
		if b.config.Features.Enabled(features.Packs) {
			out["packs"] = v.activePacks(time.Now())
			if issues := v.packIssues(time.Now()); len(issues) != 0 {
				out["packIssues"] = issues
			}
		}
	}
	if b.config.Features.Enabled(features.Plans) && !b.config.Mobile && !b.config.Commercial && v.Sandbox && s.valid() && v.AccountID == s.AccountID {
		listings := map[string]plans.Listing{}
		redeem := []string{}
		for key, l := range v.Annual {
			if strings.HasPrefix(key, "pack.") && !b.offerAllowed(v, key) {
				continue
			}
			if v.PackIssues[key] != "" || !l.Valid(key) || l.Channel != b.config.Device || (l.Devices != 0 && l.Devices != v.DeviceLimit) {
				continue
			}
			redeem = append(redeem, key)
			if v.Packs[key].After(time.Now()) || v.Activated && !strings.HasPrefix(key, "pack.") {
				continue
			}
			if l.Release != nil || v.Matrix[v.Tier.Public()][key] != 1 && string(v.Tier.Public()) != key {
				listings[key] = l
			}
		}
		if len(redeem) > 0 {
			out["redeem"] = redeem
		}
		if len(listings) > 0 {
			out["annual"] = listings
		}
	}
	if b.config.Features.Enabled(features.Plans) && !b.config.Mobile && b.config.Commercial && v.Configured && !v.Sandbox {
		if v.CheckoutTier.Paid() && validCheckout.MatchString(v.Checkout) {
			out["checkout"] = v.Checkout
			out["checkoutTier"] = v.CheckoutTier.Public()
		}
		if len(v.Checkouts) > 0 && !v.GoogleOnly && !v.AnnualMode && plans.DirectChannel(b.config.Device) &&
			s.valid() && v.valid(time.Now()) && v.AccountID == s.AccountID && v.Email == s.Email {
			routes := make(map[plans.Tier]string)
			for _, tier := range []plans.Tier{plans.Mini, plans.Max, plans.Ultimate} {
				if url := v.Checkouts[tier]; validCheckout.MatchString(url) {
					routes[tier] = url
				}
			}
			if len(routes) > 0 {
				out["checkouts"] = routes
			}
		}
	}
	w.Header().Set(workspaceHeader, b.active.generation)
	reply(w, 200, out)
}

func (b *bridge) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	path := r.URL.Path
	account := path == "/api/billing" || strings.HasPrefix(path, "/api/billing/") || strings.HasPrefix(path, "/api/account/")
	if account {
		b.mu.Lock()
		defer b.mu.Unlock()
	} else {
		b.mu.RLock()
		defer b.mu.RUnlock()
	}
	if b.active == nil {
		fail(w, 503)
		return
	}
	active := b.active
	w.Header().Set(workspaceHeader, active.generation)
	bootstrap := r.Method == "GET" && path == "/api/billing"
	supplied := r.Header.Get(workspaceHeader)
	localRoute := path == localPrefix || strings.HasPrefix(path, localPrefix+"/")
	if supplied != active.generation && (!bootstrap || supplied != "") && (localRoute || !b.unscopedGuest(supplied)) {
		reply(w, 409, map[string]any{"workspaceChanged": true, "error": "Workspace changed. Reload to continue."})
		return
	}
	if localRoute {
		b.localSpaces(w, r)
		return
	}
	if b.device != nil {
		if b.device.standalone && b.localEnabled() && (path == "/api/billing" || strings.HasPrefix(path, "/api/billing/")) {
			b.localHeader(w)
		}
		b.deviceAPI(w, r)
		return
	}
	if path == "/api/drive" || strings.HasPrefix(path, "/api/drive/") {
		b.driveAPI(w, r)
		return
	}
	if path == "/api/account/preferences" {
		b.preferences(w, r)
		return
	}
	if strings.HasPrefix(path, googlePrefix) {
		b.googleAccount(w, r)
		return
	}
	if path == organisationsPrefix || strings.HasPrefix(path, organisationsPrefix+"/") {
		b.organisations(w, r)
		return
	}
	// Private personal media and policy do not carry into a client profile.
	if active.organisation != nil && (path == "/api/account/collection" || path == "/api/account/legacy-marks" || path == "/api/account/policy") {
		fail(w, 403)
		return
	}
	if path == workspacePrefix || strings.HasPrefix(path, workspacePrefix+"/") {
		b.workspaceAPI(w, r)
		return
	}
	if path == reviewsPrefix || strings.HasPrefix(path, reviewsPrefix+"/") {
		b.reviews(w, r)
		return
	}
	if path == "/api/account/collection" {
		b.collection(w, r)
		return
	}
	if path == "/api/account/legacy-marks" {
		b.legacy(w, r)
		return
	}
	if path == "/api/account/policy" {
		b.policy(w, r)
		return
	}
	if !account {
		if active.Token != "" && !active.Expiry.After(time.Now()) {
			reply(w, 409, map[string]any{"workspaceChanged": true, "error": "Session expired. Reload to continue."})
			return
		}
		if active.Token != "" && path != "/api/health" && path != "/api/pack-catalog" {
			action := syncservice.ResourceAction(r.Method, strings.TrimPrefix(path, "/api/"))
			if action == "" {
				http.NotFound(w, r)
				return
			}
			draft := draftID(r)
			membership, status := b.authorise(r.Context(), action, true, draft)
			if status != 200 {
				fail(w, status)
				return
			}
			if path == "/api/draft-sets/mixed" && r.Method == "POST" && !membership.Allows("articles.write") {
				fail(w, 403)
				return
			}
			if draft != "" {
				w = &draftResponse{ResponseWriter: w, workspace: active, id: draft, remove: r.Method == "DELETE"}
			}
			if membership.Disconnected {
				w.Header().Set("X-Studio-Offline", "true")
				r = r.WithContext(syncservice.OfflineDraft(r.Context()))
			}
			if !membership.Allows("projects.sync") {
				r = r.WithContext(withoutTransfer(r.Context()))
			}
		}
		active.api.ServeHTTP(w, r)
		return
	}
	if bootstrap {
		if active.Token == "" {
			free, _ := b.remote.call(r.Context(), "free", "", nil)
			b.report(w, result{GoogleOnly: free.GoogleOnly, Matrix: free.Matrix, Version: free.Version, ProjectSync: free.ProjectSync, DeviceLimit: free.DeviceLimit}, "")
			return
		}
		v, code := b.accountRemote().status(r.Context(), active.session, "me", nil)
		// A request can outlive a session while the account service is offline.
		if active.rejected || !active.Expiry.After(time.Now()) {
			code = 401
		}
		switch code {
		case 200:
			b.report(w, v, "")
		case 401, 403:
			if b.switchTo(session{}) != nil {
				fail(w, 500)
				return
			}
			if supplied != "" {
				reply(w, 409, map[string]any{"workspaceChanged": true, "error": "Session expired. Reload to continue."})
				return
			}
			b.report(w, result{}, "Sign in again to open your account workspace.")
		default:
			lease := active.lease
			if cached := lease.offline(active.session, time.Now()); code == 503 && (cached.Activated || len(cached.Packs) > 0) {
				b.report(w, cached, "Offline. Temporary editing access ends at the displayed expiry.")
				active.lease = lease
			} else {
				b.report(w, result{}, "Could not check your subscription. Paid features are paused.")
			}
		}
		return
	}
	if r.Method != "POST" {
		http.NotFound(w, r)
		return
	}
	b.change(w, r)
}

func (b *bridge) change(w http.ResponseWriter, r *http.Request) {
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096))
	var fields map[string]string
	if media != "application/json" || r.URL.RawQuery != "" || dec.Decode(&fields) != nil || fields == nil || dec.Decode(new(any)) != io.EOF {
		fail(w, 400)
		return
	}
	ctx := r.Context()
	s := b.active.session
	switch r.URL.Path {
	case "/api/account/logout-others", "/api/account/logout-device":
		operation := strings.TrimPrefix(r.URL.Path, "/api/account/")
		single := operation == "logout-device"
		if !s.valid() || (single && (len(fields) != 1 || !validID.MatchString(fields["ref"]))) || (!single && len(fields) != 0) {
			fail(w, 400)
			return
		}
		v, status := b.remote.call(ctx, operation, s.Token, fields)
		if status != 200 {
			fail(w, status)
			return
		}
		if !v.OK {
			fail(w, 503)
			return
		}
		reply(w, 200, map[string]bool{"ok": true})
	case "/api/account/logout":
		if len(fields) != 0 {
			fail(w, 400)
			return
		}
		if s.Token != "" {
			if err := b.switchTo(session{}); err != nil {
				fail(w, 500)
				return
			}
			v, status := b.remote.call(ctx, "logout", s.Token, fields)
			if status != 401 && !v.OK {
				b.report(w, result{}, "Signed out locally. Remote sign-out could not be confirmed.")
				return
			}
		}
		b.report(w, result{}, "")
	case "/api/billing/activate", "/api/billing/deactivate":
		if b.config.Mobile {
			fail(w, 403)
			return
		}
		if key := fields["offer"]; strings.HasPrefix(key, "pack.") {
			if !b.config.Features.Enabled(features.Packs) {
				fail(w, 403)
				return
			}
			if b.config.Build.Restricts("packs", key) {
				current, code := b.accountRemote().status(ctx, s, "me", nil)
				if code != 200 || !b.offerAllowed(current, key) {
					fail(w, 403)
					return
				}
			}
		}
		action := strings.TrimPrefix(r.URL.Path, "/api/billing/")
		if action == "activate" && ((len(fields) != 1 && (len(fields) != 2 || fields["offer"] == "" || b.config.Commercial)) || strings.TrimSpace(fields["key"]) == "") || action == "deactivate" && len(fields) != 0 {
			fail(w, 400)
			return
		}
		v, status := b.accountRemote().status(ctx, s, action, fields)
		if status != 200 {
			fail(w, status)
			return
		}
		b.report(w, v, "")
	default:
		http.NotFound(w, r)
	}
}
