package accounts

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image/jpeg"
	"io"
	"mime"
	"net/http"
	"strings"
	"time"

	"github.com/elcomware/social-studio/internal/project"
	"github.com/elcomware/social-studio/internal/projectsync"
)

const personalReviewSchema = `
 CREATE TABLE IF NOT EXISTS account_reviews(
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, recipient TEXT NOT NULL REFERENCES accounts(id),
 project TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT NOT NULL,
 created INTEGER NOT NULL, expires INTEGER NOT NULL,
 FOREIGN KEY(owner,project) REFERENCES account_projects(account,id) ON DELETE CASCADE);
 CREATE INDEX IF NOT EXISTS reviews_sent ON account_reviews(owner,project);
 CREATE INDEX IF NOT EXISTS reviews_received ON account_reviews(recipient);
 CREATE INDEX IF NOT EXISTS reviews_expiry ON account_reviews(expires);
 CREATE TABLE IF NOT EXISTS review_pages(
 review TEXT NOT NULL REFERENCES account_reviews(id) ON DELETE CASCADE,
 page TEXT NOT NULL, position INTEGER NOT NULL, preview BLOB NOT NULL, original BLOB,
 PRIMARY KEY(review,page));
 CREATE TRIGGER IF NOT EXISTS discard_review_pages AFTER DELETE ON account_reviews
 BEGIN DELETE FROM review_pages WHERE review=OLD.id; END;
 CREATE TRIGGER IF NOT EXISTS invalidate_reviews AFTER UPDATE OF document,revision ON account_projects
 WHEN NEW.document IS NULL OR NEW.revision<>OLD.revision
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.account AND project=OLD.id; END;
 CREATE TRIGGER IF NOT EXISTS erase_reviews AFTER DELETE ON account_projects
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.account AND project=OLD.id; END;`

// account_reviews.owner is the project space. Store the individual sender
// separately so neither a colleague nor another tenant can reuse an invitation.
// Removing or changing either membership permanently revokes the old grant.
const reviewSchema = personalReviewSchema + `
 CREATE TABLE IF NOT EXISTS organisation_review_senders(
 review TEXT PRIMARY KEY REFERENCES account_reviews(id) ON DELETE CASCADE,
 sender TEXT NOT NULL REFERENCES accounts(id));
 CREATE INDEX IF NOT EXISTS reviews_by_sender ON organisation_review_senders(sender);
 CREATE TRIGGER IF NOT EXISTS discard_review_sender AFTER DELETE ON account_reviews
 BEGIN DELETE FROM organisation_review_senders WHERE review=OLD.id; END;
 CREATE TRIGGER IF NOT EXISTS remove_member_reviews AFTER DELETE ON organisation_members
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.organisation AND (recipient=OLD.account OR
 id IN (SELECT review FROM organisation_review_senders WHERE sender=OLD.account)); END;
 CREATE TRIGGER IF NOT EXISTS change_member_reviews AFTER UPDATE ON organisation_members
 WHEN OLD.role<>NEW.role OR OLD.pending<>NEW.pending OR OLD.account<>NEW.account OR OLD.organisation<>NEW.organisation
 BEGIN DELETE FROM account_reviews WHERE owner=OLD.organisation AND (recipient=OLD.account OR
 id IN (SELECT review FROM organisation_review_senders WHERE sender=OLD.account)); END;`

const reviewJPEG = "data:image/jpeg;base64,"

type reviewRequest struct {
	Project   string         `json:"project"`
	Revision  int64          `json:"revision"`
	Recipient string         `json:"recipient"`
	Hours     int            `json:"hours"`
	Pages     []reviewOutput `json:"pages"`
}
type reviewOutput struct {
	ID       string `json:"id"`
	Preview  string `json:"preview"`
	Original string `json:"original,omitempty"`
}

// Store pixels as a clean JPEG. Ancillary metadata, thumbnails and arbitrary
// bytes appended to an image must never travel to a review recipient.
func reviewPixels(value string, edge int) ([]byte, error) {
	encoded, ok := strings.CutPrefix(value, reviewJPEG)
	if !ok || strings.ContainsAny(encoded, "\r\n") {
		return nil, project.ErrInvalid
	}
	raw, err := base64.StdEncoding.Strict().DecodeString(encoded)
	if err != nil {
		return nil, project.ErrInvalid
	}
	cfg, err := jpeg.DecodeConfig(bytes.NewReader(raw))
	if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > edge || cfg.Height > edge {
		return nil, project.ErrInvalid
	}
	img, err := jpeg.Decode(bytes.NewReader(raw))
	if err != nil {
		return nil, project.ErrInvalid
	}
	var out bytes.Buffer
	if jpeg.Encode(&out, img, &jpeg.Options{Quality: 95}) != nil || out.Len() > projectsync.ReviewLimit {
		return nil, project.ErrInvalid
	}
	return out.Bytes(), nil
}

// Consent must not be ambiguous. Reject duplicate names and case aliases,
// including a second recipient or a second set of requested outputs.
func reviewFields(d *json.Decoder, fields map[string]any) bool {
	open, err := d.Token()
	if err != nil || open != json.Delim('{') {
		return false
	}
	for d.More() {
		k, err := d.Token()
		key, ok := k.(string)
		dst := fields[key]
		if err != nil || !ok || dst == nil {
			return false
		}
		delete(fields, key)
		if decode, ok := dst.(func() bool); ok {
			if !decode() {
				return false
			}
		} else if d.Decode(dst) != nil {
			return false
		}
	}
	close, err := d.Token()
	return err == nil && close == json.Delim('}')
}

func readReview(w http.ResponseWriter, r *http.Request) (reviewRequest, int) {
	var in reviewRequest
	kind, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || kind != "application/json" || r.Header.Get("Content-Encoding") != "" {
		return in, 400
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, projectsync.ReviewLimit))
	if err != nil {
		return in, 413
	}
	d := json.NewDecoder(bytes.NewReader(raw))
	pages := func() bool {
		open, err := d.Token()
		if err != nil || open != json.Delim('[') {
			return false
		}
		for d.More() {
			var page reviewOutput
			if len(in.Pages) >= 4 || !reviewFields(d, map[string]any{"id": &page.ID, "preview": &page.Preview, "original": &page.Original}) {
				return false
			}
			in.Pages = append(in.Pages, page)
		}
		close, err := d.Token()
		return err == nil && close == json.Delim(']')
	}
	ok := reviewFields(d, map[string]any{"project": &in.Project, "revision": &in.Revision, "recipient": &in.Recipient, "hours": &in.Hours, "pages": pages})
	if !ok || d.Decode(new(any)) != io.EOF || !project.ValidID(in.Project) ||
		in.Revision < 1 || in.Hours < 1 || in.Hours > 168 || len(in.Pages) < 1 || len(in.Pages) > 4 {
		return in, 400
	}
	in.Recipient = canonical(in.Recipient)
	if in.Recipient == "" {
		return in, 400
	}
	seen := map[string]bool{}
	for _, p := range in.Pages {
		if !project.ValidID(p.ID) || seen[p.ID] || p.Preview == "" {
			return in, 400
		}
		seen[p.ID] = true
	}
	return in, 200
}

func (s *service) reviews(w http.ResponseWriter, r *http.Request, u identity, session []byte, fail func(int, string)) {
	w.Header().Set("X-Studio-Account", u.AccountID)
	ctx := r.Context()
	team, scoped := ctx.Value(teamContext{}).(string)
	allowed := func(creator identity) bool {
		st, err := s.plan(ctx, creator, "", "")
		if err != nil {
			fail(503, "Could not confirm JPEG export access.")
			return false
		}
		if st.Matrix[st.Tier.Public()]["export.jpg"] != 1 {
			fail(403, "Full-size JPEG export is unavailable on this plan.")
			return false
		}
		return true
	}
	invalid := func() { fail(400, "Check the review, recipient, expiry and selected JPEG outputs.") }
	unavailable := func() { fail(503, "Could not open reviews.") }
	missing := func() { fail(404, "Review unavailable.") }
	if r.URL.RawPath != "" || r.URL.ForceQuery || r.Method != "POST" && r.ContentLength != 0 {
		invalid()
		return
	}
	now := s.now().Unix()
	if _, err := s.db.ExecContext(ctx, "DELETE FROM account_reviews WHERE expires<=?", now); err != nil {
		unavailable()
		return
	}
	if r.URL.Path == "/v1/reviews" {
		switch r.Method {
		case "GET":
			list, err := s.reviewList(ctx, u.AccountID, now)
			if err != nil {
				unavailable()
				return
			}
			_ = json.NewEncoder(w).Encode(list)
		case "POST":
			in, code := readReview(w, r)
			if code != 200 {
				fail(code, "Check the selected pages and stay within 12 MiB.")
				return
			}
			if in.Recipient == u.Email {
				invalid()
				return
			}
			for _, page := range in.Pages {
				if page.Original == "" {
					continue
				}
				if scoped {
					fail(403, "Organisation reviews accept previews only.")
					return
				}
				if !allowed(u) {
					return
				}
				break
			}
			summary, code := s.createReview(ctx, u, session, in)
			switch code {
			case 200:
				_ = json.NewEncoder(w).Encode(summary)
			case 400:
				invalid()
			case 401:
				fail(401, "Sign in again.")
			case 403:
				fail(403, "Private brand designs cannot be shared for review.")
			case 404:
				fail(404, "Check the synced project and recipient account.")
			case 409:
				fail(409, "The project revision changed. Sync again before inviting.")
			default:
				unavailable()
			}
		default:
			fail(405, "Unsupported review operation.")
		}
		return
	}
	parts := strings.Split(strings.TrimPrefix(r.URL.Path, "/v1/reviews/"), "/")
	if !project.ValidID(parts[0]) {
		invalid()
		return
	}
	if len(parts) == 1 && r.Method == "DELETE" {
		query := "DELETE FROM account_reviews WHERE id=? AND owner=?"
		args := []any{parts[0], space(ctx, u.AccountID)}
		if scoped {
			query += ` AND id IN (SELECT x.review FROM organisation_review_senders x
            JOIN organisation_members m ON m.account=x.sender AND m.organisation=?
            WHERE x.sender=? AND m.pending=0 AND m.role IN ('owner','editor'))`
			args = append(args, team, u.AccountID)
		}
		result, err := s.db.ExecContext(ctx, query, args...)
		if err != nil {
			unavailable()
			return
		}
		if n, _ := result.RowsAffected(); n != 1 {
			missing()
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]bool{"revoked": true})
		return
	}
	if r.Method != "GET" || len(parts) != 3 || !project.ValidID(parts[1]) || (parts[2] != "preview" && parts[2] != "original") {
		missing()
		return
	}
	const selectedPage = ` AND r.id=? AND q.page=?`
	if parts[2] == "original" {
		if scoped {
			missing()
			return
		}
		// The creator's authority to distribute a full-size JPEG can change
		// independently of the recipient's own subscription.
		var creator identity
		err := s.db.QueryRowContext(ctx, `SELECT a.id,a.email`+reviewAccess+selectedPage+` AND q.original IS NOT NULL`,
			u.AccountID, u.AccountID, now, parts[0], parts[1]).Scan(&creator.AccountID, &creator.Email)
		if errors.Is(err, sql.ErrNoRows) {
			missing()
			return
		}
		if err != nil {
			unavailable()
			return
		}
		if !allowed(creator) {
			return
		}
	}
	// A provider lookup can take time. Recheck the session, grant and project
	// revision in the same query that reads the requested JPEG.
	now = s.now().Unix()
	var raw []byte
	access, params := reviewQuery(ctx, u.AccountID, now)
	args := append([]any{parts[2] == "original"}, params...)
	args = append(args, parts[0], parts[1], session, u.AccountID, now)
	err := s.db.QueryRowContext(ctx, `SELECT CASE WHEN ? THEN q.original ELSE q.preview END`+access+selectedPage+
		` AND EXISTS (SELECT 1 FROM sessions WHERE digest=? AND account=? AND until>?)`, args...).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) || err == nil && len(raw) == 0 {
		missing()
		return
	}
	if err != nil {
		unavailable()
		return
	}
	_ = json.NewEncoder(w).Encode(map[string]string{"image": reviewJPEG + base64.StdEncoding.EncodeToString(raw)})
}

// Re-evaluate membership, expiry and the project head for every asset read.
const reviewAccess = `
 FROM account_reviews r JOIN review_pages q ON q.review=r.id
 JOIN account_projects p ON p.account=r.owner AND p.id=r.project AND p.revision=r.revision
 JOIN accounts a ON a.id=r.owner JOIN accounts b ON b.id=r.recipient
 JOIN workspace_memberships m ON m.account=r.owner AND m.revoked=0 AND m.role IN ('owner','editor')
 JOIN workspace_memberships c ON c.account=r.recipient AND c.revoked=0
 WHERE (r.owner=? OR r.recipient=?) AND r.expires>? AND p.document IS NOT NULL`

func reviewQuery(ctx context.Context, account string, now int64) (string, []any) {
	if team, ok := ctx.Value(teamContext{}).(string); ok {
		return `
 FROM account_reviews r JOIN review_pages q ON q.review=r.id
 JOIN account_projects p ON p.account=r.owner AND p.id=r.project AND p.revision=r.revision
 JOIN organisation_review_senders x ON x.review=r.id
 JOIN accounts a ON a.id=x.sender JOIN accounts b ON b.id=r.recipient
 JOIN workspace_memberships m ON m.account=a.id AND m.revoked=0
 JOIN workspace_memberships c ON c.account=b.id AND c.revoked=0
 JOIN organisation_members author ON author.organisation=r.owner AND author.account=a.id
   AND author.pending=0 AND author.role IN ('owner','editor')
 JOIN organisation_members reader ON reader.organisation=r.owner AND reader.account=b.id
   AND reader.pending=0 AND reader.role='reviewer'
 WHERE r.owner=? AND (a.id=? OR b.id=?) AND r.expires>? AND p.document IS NOT NULL AND q.original IS NULL`,
			[]any{team, account, account, now}
	}
	return reviewAccess, []any{account, account, now}
}

func (s *service) reviewList(ctx context.Context, account string, now int64) ([]projectsync.ReviewInvitation, error) {
	access, args := reviewQuery(ctx, account, now)
	rows, err := s.db.QueryContext(ctx, `SELECT r.id,a.email,b.email,r.project,r.name,r.revision,r.expires,q.page,q.position,q.original IS NOT NULL`+access+` ORDER BY r.created DESC,r.id,q.position`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []projectsync.ReviewInvitation{}
	for rows.Next() {
		var row projectsync.ReviewInvitation
		var expires int64
		var page projectsync.ReviewPage
		if err = rows.Scan(&row.ID, &row.Owner, &row.Recipient, &row.Project, &row.Name, &row.Revision, &expires, &page.ID, &page.Number, &page.Download); err != nil {
			return nil, err
		}
		if len(out) == 0 || out[len(out)-1].ID != row.ID {
			row.ExpiresAt = time.Unix(expires, 0).UTC()
			out = append(out, row)
		}
		entry := &out[len(out)-1]
		entry.Pages = append(entry.Pages, page)
	}
	return out, rows.Err()
}

func (s *service) createReview(ctx context.Context, u identity, session []byte, in reviewRequest) (projectsync.ReviewInvitation, int) {
	var out projectsync.ReviewInvitation
	type images struct{ preview, original []byte }
	files := make(map[string]images)
	for _, page := range in.Pages {
		preview, err := reviewPixels(page.Preview, 720)
		if err != nil {
			return out, 400
		}
		var original []byte
		if page.Original != "" {
			original, err = reviewPixels(page.Original, 8192)
			if err != nil {
				return out, 400
			}
		}
		files[page.ID] = images{preview, original}
	}
	// Avoid holding the database during decode. Pin the authenticated session
	// and project revision inside the same transaction as the selected outputs.
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return out, 503
	}
	defer tx.Rollback()
	now := s.now().UTC().Truncate(time.Second)
	var valid bool
	if err = tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM sessions WHERE digest=? AND account=? AND until>?)", session, u.AccountID, now.Unix()).Scan(&valid); err != nil {
		return out, 503
	}
	if !valid {
		return out, 401
	}
	var raw []byte
	var recipient string
	owner := space(ctx, u.AccountID)
	_, scoped := ctx.Value(teamContext{}).(string)
	if scoped {
		err = tx.QueryRowContext(ctx, `SELECT p.revision,p.document,a.id FROM account_projects p JOIN accounts a ON a.email=?
 JOIN organisation_members author ON author.organisation=p.account AND author.account=?
   AND author.pending=0 AND author.role IN ('owner','editor')
 JOIN organisation_members reader ON reader.organisation=p.account AND reader.account=a.id
   AND reader.pending=0 AND reader.role='reviewer'
 JOIN workspace_memberships m ON m.account=author.account AND m.revoked=0
 JOIN workspace_memberships c ON c.account=reader.account AND c.revoked=0
 WHERE p.account=? AND p.id=? AND p.document IS NOT NULL`, in.Recipient, u.AccountID, owner, in.Project).Scan(&out.Revision, &raw, &recipient)
	} else {
		err = tx.QueryRowContext(ctx, `SELECT p.revision,p.document,a.id FROM account_projects p JOIN accounts a ON a.email=?
 JOIN workspace_memberships m ON m.account=p.account AND m.revoked=0 AND m.role IN ('owner','editor')
 JOIN workspace_memberships c ON c.account=a.id AND c.revoked=0
 WHERE p.account=? AND p.id=? AND p.document IS NOT NULL`, in.Recipient, u.AccountID, in.Project).Scan(&out.Revision, &raw, &recipient)
	}
	if errors.Is(err, sql.ErrNoRows) {
		return out, 404
	}
	if err != nil {
		return out, 503
	}
	if out.Revision != in.Revision {
		return out, 409
	}
	var doc struct {
		Name  string
		Pages []struct{ ID, Edition string }
	}
	if json.Unmarshal(raw, &doc) != nil {
		return out, 503
	}
	for i, page := range doc.Pages {
		if page.Edition == "account-brand" {
			return out, 403
		}
		if images, ok := files[page.ID]; ok {
			out.Pages = append(out.Pages, projectsync.ReviewPage{ID: page.ID, Number: i + 1, Download: len(images.original) > 0})
		}
	}
	if len(out.Pages) != len(files) {
		return out, 400
	}
	out.ID = randomHex(16)
	out.Name = doc.Name
	out.Project = in.Project
	out.Owner = u.Email
	out.Recipient = in.Recipient
	out.ExpiresAt = now.Add(time.Duration(in.Hours) * time.Hour)
	if _, err = tx.ExecContext(ctx, "INSERT INTO account_reviews VALUES(?,?,?,?,?,?,?,?)", out.ID, owner, recipient, out.Project, out.Revision, out.Name, now.Unix(), out.ExpiresAt.Unix()); err != nil {
		return out, 503
	}
	if scoped {
		if _, err = tx.ExecContext(ctx, "INSERT INTO organisation_review_senders(review,sender) VALUES(?,?)", out.ID, u.AccountID); err != nil {
			return out, 503
		}
	}
	for _, page := range out.Pages {
		image := files[page.ID]
		if _, err = tx.ExecContext(ctx, "INSERT INTO review_pages VALUES(?,?,?,?,?)", out.ID, page.ID, page.Number, image.preview, image.original); err != nil {
			return out, 503
		}
	}
	if tx.Commit() != nil {
		return out, 503
	}
	return out, 200
}
