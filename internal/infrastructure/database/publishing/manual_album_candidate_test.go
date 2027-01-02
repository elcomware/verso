package publishingdb_test

import (
	"database/sql"
	"encoding/json"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	publishingdb "github.com/elcomware/verso/internal/infrastructure/database/publishing"
)

func candidateFixture(t *testing.T, repo publishingdb.Repository) (core.ManualAlbumReviewInput, time.Time) {
	t.Helper()
	target, err := repo.AddProfile(t.Context(), core.Target{Channel: "linkedin", Name: "Test organisation", Handle: "test-organisation", Kind: "organisation"})
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)
	return core.ManualAlbumReviewInput{ID: "closed-candidate", Project: "Album", Caption: "Review all three pages.", Audience: "public", Target: target, ScheduledAt: now.Add(time.Hour), TimeZone: "UTC", LocalTime: "2027-01-01T13:00"}, now
}

func TestClosedManualAlbumCandidateReopenAndLocalAcknowledgement(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "candidate.db")
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	seedAlbumSource(t, db)
	repo := publishingdb.New(db)
	input, now := candidateFixture(t, repo)
	frames := albumInputs(t)
	if _, _, err := repo.ReadManualAlbumReviewCandidate(ctx, input.ID); err != core.ErrMissing {
		t.Fatal("unexpected candidate before staging", err)
	}
	for _, bad := range []core.ManualAlbumReviewInput{
		func() core.ManualAlbumReviewInput { v := input; v.Project = "Wrong title"; return v }(),
		func() core.ManualAlbumReviewInput { v := input; v.Target.Name = "Wrong target"; return v }(),
	} {
		if _, err := repo.StageManualAlbumReviewCandidate(ctx, "album", 7, frames, bad, now); err == nil {
			t.Fatal("invalid input persisted")
		}
	}
	var tables int
	if err := db.QueryRow("SELECT count(*) FROM sqlite_schema WHERE name IN ('manual_album_review_candidates','manual_album_artifacts')").Scan(&tables); err != nil || tables != 0 {
		t.Fatal("invalid candidate created tables", tables, err)
	}
	record, err := repo.StageManualAlbumReviewCandidate(ctx, "album", 7, frames, input, now)
	if err != nil {
		t.Fatal(err)
	}
	if record.FrameCount != 3 || record.Source.Revision != 7 || record.Target != input.Target {
		t.Fatalf("wrong candidate %+v", record)
	}
	if _, err := db.Exec(`INSERT INTO manual_album_review_candidates(id,artifact_proof,fingerprint,creative_proof,target_id,scheduled_ms,prepared_ms,body,acknowledgement)
 SELECT 'pre-acknowledged',artifact_proof,?,creative_proof,target_id,scheduled_ms+1,prepared_ms,body,'{}' FROM manual_album_review_candidates WHERE id=?`,
		strings.Repeat("a", 64), record.ID); err == nil {
		t.Fatal("candidate inserted with pre-existing acknowledgement")
	}

	if _, err := repo.StageManualAlbumReviewCandidate(ctx, "album", 7, frames, input, now); err != core.ErrConflict {
		t.Fatal("duplicate candidate", err)
	}
	dup := input
	dup.ID = "same-creative"
	if _, err := repo.StageManualAlbumReviewCandidate(ctx, "album", 7, frames, dup, now); err != core.ErrConflict {
		t.Fatal("same creative/target/time accepted", err)
	}
	// A copied project has a different source proof, but the creative ordering
	// and content are identical. Reject and roll back the newly staged artifact.
	if _, err := db.Exec("INSERT INTO projects(id,name,revision,updated,document) SELECT 'copy','Copied album',1,updated,document FROM projects WHERE id='album'"); err != nil {
		t.Fatal(err)
	}
	dup.Project = "Copied album"
	if _, err := repo.StageManualAlbumReviewCandidate(ctx, "copy", 1, frames, dup, now); err != core.ErrConflict {
		t.Fatal("copied creative bypassed candidate dedupe", err)
	}
	var artifactCount int
	if err := db.QueryRow("SELECT count(*) FROM manual_album_artifacts").Scan(&artifactCount); err != nil || artifactCount != 1 {
		t.Fatal("failed copied candidate left orphan artifact", artifactCount, err)
	}

	if _, err := repo.RecordManualAlbumReviewAcknowledgement(ctx, input.ID, record.Fingerprint, "", true, now); err != core.ErrApproval {
		t.Fatal("empty name accepted", err)
	}
	if _, err := repo.RecordManualAlbumReviewAcknowledgement(ctx, input.ID, record.ArtifactProof, "Reviewer", true, now); err != core.ErrApproval {
		t.Fatal("artifact proof substituted for review", err)
	}
	if _, err := repo.RecordManualAlbumReviewAcknowledgement(ctx, input.ID, record.Fingerprint, "Reviewer", false, now); err != core.ErrApproval {
		t.Fatal("unchecked review", err)
	}
	if err = db.Close(); err != nil {
		t.Fatal(err)
	}
	reopened, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.Close()
	reopened.SetMaxOpenConns(1)
	repo = publishingdb.New(reopened)
	if err = repo.Migrate(); err != nil {
		t.Fatal(err)
	}
	got, ack, err := repo.ReadManualAlbumReviewCandidate(ctx, input.ID)
	if err != nil || ack != nil || !reflect.DeepEqual(record, got) {
		t.Fatalf("reopen mismatch: %v %+v", err, got)
	}
	// The historical candidate is reconstructed at its real preparation time;
	// reviewing later does not recalculate the schedule or artifact.
	decided, err := repo.RecordManualAlbumReviewAcknowledgement(ctx, input.ID, record.Fingerprint, " Test reviewer ", true, now.Add(24*time.Hour))
	if err != nil || decided.Approver != "Test reviewer" || decided.Fingerprint != record.Fingerprint {
		t.Fatal("typed evidence", err, decided)
	}
	got, ack, err = repo.ReadManualAlbumReviewCandidate(ctx, input.ID)
	if err != nil || ack == nil || !reflect.DeepEqual(*ack, decided) || !reflect.DeepEqual(record, got) {
		t.Fatal("durable acknowledgement", err, ack)
	}
	if _, err := repo.RecordManualAlbumReviewAcknowledgement(ctx, input.ID, record.Fingerprint, "Second reviewer", true, now.Add(25*time.Hour)); err != core.ErrConflict {
		t.Fatal("duplicate decision", err)
	}
	// Closed candidates are absent from the old queue, media, manual confirmation,
	// replacement/approval and all worker claiming paths, even with named evidence.
	if jobs, err := repo.List(ctx); err != nil || len(jobs) != 0 {
		t.Fatal("candidate exposed through queue", jobs, err)
	}
	if count, err := repo.Due(ctx); err != nil || count != 0 {
		t.Fatal("candidate became due", count, err)
	}
	if _, err := repo.Media(ctx, input.ID); err == nil {
		t.Fatal("candidate media exposed")
	}
	if err := repo.ConfirmManual(ctx, input.ID, now.Add(48*time.Hour), ""); err == nil {
		t.Fatal("candidate confirmed")
	}
	if _, err := repo.ForReplacement(ctx, input.ID); err == nil {
		t.Fatal("candidate replaced")
	}
	if _, err := repo.Decide(ctx, input.ID, record.Fingerprint, "Reviewer", now); err == nil {
		t.Fatal("legacy approval exposed candidate")
	}
	if _, err := repo.Claim(ctx, "linkedin", now.Add(48*time.Hour)); err == nil {
		t.Fatal("candidate worker claim")
	}
	if _, err := reopened.Exec("UPDATE manual_album_review_candidates SET body='{}' WHERE id=?", input.ID); err == nil {
		t.Fatal("candidate body mutated")
	}
	if _, err := reopened.Exec("UPDATE manual_album_review_candidates SET acknowledgement=NULL WHERE id=?", input.ID); err == nil {
		t.Fatal("decision erased")
	}
	// Simulate out-of-band database corruption, beyond normal trigger
	// protections. Canonical rehydration must reject a changed body.
	if _, err := reopened.Exec("DROP TRIGGER immutable_manual_album_candidate"); err != nil {
		t.Fatal(err)
	}
	if _, err := reopened.Exec("UPDATE manual_album_review_candidates SET body=json_set(CAST(body AS TEXT),'$.caption','different') WHERE id=?", input.ID); err != nil {
		t.Fatal(err)
	}
	if _, _, err := repo.ReadManualAlbumReviewCandidate(ctx, input.ID); err != core.ErrApproval {
		t.Fatal("altered candidate body", err)
	}
	body, err := json.Marshal(record)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := reopened.Exec("UPDATE manual_album_review_candidates SET body=? WHERE id=?", body, input.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := reopened.Exec("UPDATE projects SET revision=8 WHERE id='album'"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := repo.ReadManualAlbumReviewCandidate(ctx, input.ID); err != core.ErrApproval {
		t.Fatal("stale source", err)
	}
	if _, err := repo.RecordManualAlbumReviewAcknowledgement(ctx, input.ID, record.Fingerprint, "Reviewer", true, now); err != core.ErrApproval {
		t.Fatal("stale candidate accepted for decision", err)
	}

}

func TestClosedManualAlbumCandidateRollbackAndTargetDrift(t *testing.T) {
	ctx := t.Context()
	db := queueDB(t)
	seedAlbumSource(t, db)
	repo := publishingdb.New(db)
	input, now := candidateFixture(t, repo)
	tx, err := db.Begin()
	if err != nil {
		t.Fatal(err)
	}
	if err = migrations.SQLiteManualAlbumArtifacts(ctx, tx); err != nil {
		t.Fatal(err)
	}
	if err = migrations.SQLiteManualAlbumReviewCandidates(ctx, tx); err != nil {
		t.Fatal(err)
	}
	if err = tx.Commit(); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("CREATE TRIGGER refuse_candidate BEFORE INSERT ON manual_album_review_candidates BEGIN SELECT RAISE(ABORT,'test failure'); END"); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.StageManualAlbumReviewCandidate(ctx, "album", 7, albumInputs(t), input, now); err == nil {
		t.Fatal("expected late insert error")
	}
	var artifacts, frames, candidates int
	if err := db.QueryRow("SELECT (SELECT count(*) FROM manual_album_artifacts),(SELECT count(*) FROM manual_album_artifact_frames),(SELECT count(*) FROM manual_album_review_candidates)").Scan(&artifacts, &frames, &candidates); err != nil || artifacts != 0 || frames != 0 || candidates != 0 {
		t.Fatal("partial transaction", artifacts, frames, candidates, err)
	}
	if _, err = db.Exec("DROP TRIGGER refuse_candidate"); err != nil {
		t.Fatal(err)
	}
	staged, err := repo.StageManualAlbum(ctx, "album", 7, albumInputs(t))
	if err != nil {
		t.Fatal(err)
	}
	review, err := repo.StageManualAlbumReviewCandidate(ctx, "album", 7, albumInputs(t), input, now)
	if err != nil || review.ArtifactProof != staged.Proof {
		t.Fatal("valid sealed artifact not reused", err)
	}
	if _, err := db.Exec("DELETE FROM manual_album_artifact_frames WHERE proof=? AND slot=1", review.ArtifactProof); err != nil {
		t.Fatal(err)
	}
	if _, _, err := repo.ReadManualAlbumReviewCandidate(ctx, input.ID); err == nil {
		t.Fatal("corrupt stored frame accepted")
	}
	if _, err := repo.RecordManualAlbumReviewAcknowledgement(ctx, input.ID, review.Fingerprint, "Reviewer", true, now); err == nil {
		t.Fatal("corrupt stored frame acknowledged")
	}
	// The actual target catalogue keeps identity immutable; removal is the
	// real way an active target becomes unavailable.
	if err := repo.RemoveProfile(ctx, input.Target.ID, now.Add(time.Minute)); err != nil {
		t.Fatal(err)
	}
	if _, _, err := repo.ReadManualAlbumReviewCandidate(ctx, input.ID); err != core.ErrTarget {
		t.Fatal("removed target not rejected", err)
	}
	if _, err := repo.RecordManualAlbumReviewAcknowledgement(ctx, input.ID, review.Fingerprint, "Reviewer", true, now); err != core.ErrTarget {
		t.Fatal("removed target acknowledged", err)
	}

}

// Explicit admission is separate from closed review staging. The common
// queue may list and cancel an album, never expose its cover as a single post.
func TestReviewedManualAlbumAdmissionAndGuardedHandoff(t *testing.T) {
	ctx := t.Context()
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "admitted.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	seedAlbumSource(t, db)
	repo := publishingdb.New(db)
	input, now := candidateFixture(t, repo)
	record, err := repo.StageManualAlbumReviewCandidate(ctx, "album", 7, albumInputs(t), input, now)
	if err != nil {
		t.Fatal(err)
	}
	if err = repo.AdmitManualAlbumCandidate(ctx, record.ID, record.Fingerprint, 3, now); err == nil {
		t.Fatal("unacknowledged candidate admitted")
	}
	if _, err = repo.RecordManualAlbumReviewAcknowledgement(ctx, record.ID, record.Fingerprint, "Reviewer", true, now); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []struct {
		fingerprint string
		limit       int
		at          time.Time
	}{
		{record.ArtifactProof, 3, now}, {record.Fingerprint, 0, now}, {record.Fingerprint, 3, input.ScheduledAt.Add(core.LateLimit + time.Minute)},
	} {
		if err = repo.AdmitManualAlbumCandidate(ctx, record.ID, bad.fingerprint, bad.limit, bad.at); err == nil {
			t.Fatal("invalid admission accepted")
		}
	}
	if err = repo.AdmitManualAlbumCandidate(ctx, record.ID, record.Fingerprint, 3, now); err != nil {
		t.Fatal(err)
	}
	if err = repo.AdmitManualAlbumCandidate(ctx, record.ID, record.Fingerprint, 3, now); err == nil {
		t.Fatal("duplicate admission accepted")
	}
	jobs, err := repo.List(ctx)
	if err != nil || len(jobs) != 1 || jobs[0].Auto || jobs[0].Status != core.Queued || jobs[0].ManualAlbum == nil || jobs[0].ManualAlbum.FrameCount != 3 || jobs[0].ManualAlbum.Fingerprint != record.Fingerprint {
		t.Fatalf("queue %+v %v", jobs, err)
	}
	if _, err = repo.Media(ctx, record.ID); err == nil {
		t.Fatal("legacy media exposed album")
	}
	if _, err = repo.ForReplacement(ctx, record.ID); err == nil {
		t.Fatal("legacy replacement accepted album")
	}
	if _, _, err = repo.ReadManualAlbumHandoff(ctx, record.ID, record.Fingerprint, now); err == nil {
		t.Fatal("early handoff")
	}
	if err = repo.Advance(ctx, input.ScheduledAt); err != nil {
		t.Fatal(err)
	}
	if err = repo.ConfirmManual(ctx, record.ID, input.ScheduledAt, ""); err == nil {
		t.Fatal("legacy confirmation")
	}
	if err = repo.ConfirmManualAlbum(ctx, record.ID, record.Fingerprint, input.ScheduledAt, ""); err == nil {
		t.Fatal("confirmation without archive preparation")
	}
	album, review, err := repo.ReadManualAlbumHandoff(ctx, record.ID, record.Fingerprint, input.ScheduledAt)
	if err != nil || album.Manifest().Proof != record.ArtifactProof || review.Caption != record.Caption {
		t.Fatal("handoff integrity", err)
	}
	if err = repo.MarkManualAlbumArchivePrepared(ctx, record.ID, record.Fingerprint, input.ScheduledAt); err != nil {
		t.Fatal(err)
	}
	if err = repo.ConfirmManualAlbum(ctx, record.ID, record.Fingerprint, input.ScheduledAt, ""); err != nil {
		t.Fatal(err)
	}
	jobs, err = repo.List(ctx)
	if err != nil || len(jobs) != 1 || jobs[0].Status != core.Confirmed || jobs[0].Receipt != "" || jobs[0].ManualAlbum.ArchivePreparedAt == nil {
		t.Fatalf("manual receipt %+v %v", jobs, err)
	}
	if _, err = repo.Claim(ctx, "linkedin", input.ScheduledAt); err == nil {
		t.Fatal("manual album claimed by provider")
	}
}

func TestAdmittedManualAlbumHoldsWhenSourceChanges(t *testing.T) {
	ctx := t.Context()
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "stale.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	seedAlbumSource(t, db)
	repo := publishingdb.New(db)
	input, now := candidateFixture(t, repo)
	record, err := repo.StageManualAlbumReviewCandidate(ctx, "album", 7, albumInputs(t), input, now)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = repo.RecordManualAlbumReviewAcknowledgement(ctx, record.ID, record.Fingerprint, "Reviewer", true, now); err != nil {
		t.Fatal(err)
	}
	if err = repo.AdmitManualAlbumCandidate(ctx, record.ID, record.Fingerprint, 1, now); err != nil {
		t.Fatal(err)
	}
	for _, sql := range []string{"UPDATE deliveries SET caption='Changed' WHERE id='closed-candidate'", "UPDATE deliveries SET manual_album=NULL WHERE id='closed-candidate'"} {
		if _, err = db.Exec(sql); err == nil {
			t.Fatal("admitted data mutable")
		}
	}
	if _, err = db.Exec("UPDATE projects SET revision=8 WHERE id='album'"); err != nil {
		t.Fatal(err)
	}
	jobs, err := repo.List(ctx)
	if err != nil || len(jobs) != 1 || jobs[0].Status != core.Held {
		t.Fatalf("not held %+v %v", jobs, err)
	}
	if err = repo.Advance(ctx, input.ScheduledAt); err != nil {
		t.Fatal(err)
	}
	if _, _, err = repo.ReadManualAlbumHandoff(ctx, record.ID, record.Fingerprint, input.ScheduledAt); err == nil {
		t.Fatal("held source delivered")
	}
	if err = repo.Cancel(ctx, record.ID); err != nil {
		t.Fatal(err)
	}
}
