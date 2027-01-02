package publishingdb_test

import (
	"bytes"
	"database/sql"
	"encoding/base64"
	"image"
	"image/color"
	"image/png"
	"path/filepath"
	"reflect"
	"testing"

	core "github.com/elcomware/verso/internal/domain/publishing"
	"github.com/elcomware/verso/internal/infrastructure/database/migrations"
	publishingdb "github.com/elcomware/verso/internal/infrastructure/database/publishing"
	"github.com/elcomware/verso/internal/infrastructure/publishingarchive"
)

func albumImage(t *testing.T, v uint8) string {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 2, 3))
	img.SetRGBA(0, 0, color.RGBA{R: v, A: 255})
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(b.Bytes())
}

func seedAlbumSource(t *testing.T, db *sql.DB) {
	t.Helper()
	if err := migrations.SQLiteProjects(db); err != nil {
		t.Fatal(err)
	}
	if err := publishingdb.New(db).Migrate(); err != nil {
		t.Fatal(err)
	}
	_, err := db.Exec(`INSERT INTO projects(id,name,revision,updated,document) VALUES(?,?,?,?,?)`, "album", "Album", 7, 0, []byte(`{"contentType":"carousel","pages":[{"id":"cover"},{"id":"second"},{"id":"third"}]}`))
	if err != nil {
		t.Fatal(err)
	}
}

func albumInputs(t *testing.T) []core.ManualAlbumInput {
	return []core.ManualAlbumInput{
		{PageID: "cover", Alt: "Cover", Image: albumImage(t, 10)},
		{PageID: "second", Alt: "Second", Image: albumImage(t, 20)},
		{PageID: "third", Alt: "Third", Image: albumImage(t, 30)},
	}
}

func TestManualAlbumArtifactReopenAndExactSource(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "workspace.db")
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	seedAlbumSource(t, db)
	repo := publishingdb.New(db)
	in := albumInputs(t)
	if _, err = repo.ReadManualAlbumArtifact(ctx, strings64()); err != core.ErrMissing {
		t.Fatalf("uncreated staging store: %v", err)
	}
	if _, err = repo.StageManualAlbum(ctx, "album", 6, in); err != core.ErrApproval {
		t.Fatalf("stale revision: %v", err)
	}
	if _, err = repo.StageManualAlbum(ctx, "elsewhere", 7, in); err != core.ErrApproval {
		t.Fatalf("missing source: %v", err)
	}
	wrong := append([]core.ManualAlbumInput(nil), in...)
	wrong[0], wrong[1] = wrong[1], wrong[0]
	if _, err = repo.StageManualAlbum(ctx, "album", 7, wrong); err != core.ErrApproval {
		t.Fatalf("wrong order: %v", err)
	}
	if _, err = repo.StageManualAlbum(ctx, "album", 7, in[:2]); err != core.ErrApproval {
		t.Fatalf("missing source page: %v", err)
	}
	var stagingTables int
	if err = db.QueryRow("SELECT count(*) FROM sqlite_schema WHERE name IN ('manual_album_artifacts','manual_album_artifact_frames')").Scan(&stagingTables); err != nil || stagingTables != 0 {
		t.Fatalf("rejected source created staging tables: %d %v", stagingTables, err)
	}
	if _, err = db.Exec(`UPDATE projects SET document='{"contentType":"poster","pages":[{"id":"cover"},{"id":"second"},{"id":"third"}]}' WHERE id='album'`); err != nil {
		t.Fatal(err)
	}
	if _, err = repo.StageManualAlbum(ctx, "album", 7, in); err != core.ErrApproval {
		t.Fatalf("wrong source kind: %v", err)
	}
	if _, err = db.Exec(`UPDATE projects SET document='{"contentType":"carousel","pages":[{"id":"cover"},{"id":"second"},{"id":"third"}]}' WHERE id='album'`); err != nil {
		t.Fatal(err)
	}
	manifest, err := repo.StageManualAlbum(ctx, "album", 7, in)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = repo.StageManualAlbum(ctx, "album", 7, in); err != core.ErrConflict {
		t.Fatalf("duplicate artifact: %v", err)
	}
	if _, err = db.Exec(`UPDATE manual_album_artifact_frames SET alt='changed' WHERE proof=? AND slot=0`, manifest.Proof); err == nil {
		t.Fatal("mutated immutable frame")
	}
	if _, err = db.Exec(`UPDATE manual_album_artifacts SET manifest='{}' WHERE proof=?`, manifest.Proof); err == nil {
		t.Fatal("mutated immutable manifest")
	}
	if _, err = db.Exec(`INSERT INTO manual_album_artifact_frames SELECT proof,3,'fourth',kind,alt,image FROM manual_album_artifact_frames WHERE proof=? AND slot=0`, manifest.Proof); err == nil {
		t.Fatal("appended after seal")
	}
	staged, err := repo.ReadManualAlbumArtifact(ctx, manifest.Proof)
	if err != nil {
		t.Fatal(err)
	}
	var originalArchive bytes.Buffer
	if err = publishingarchive.WriteManualAlbumArtifactArchive(&originalArchive, staged, "Exact caption"); err != nil {
		t.Fatal(err)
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
	frozen, err := repo.ReadManualAlbumArtifact(ctx, manifest.Proof)
	if err != nil || !reflect.DeepEqual(frozen.Manifest(), manifest) {
		t.Fatalf("reopen mismatch: %v", err)
	}
	for i, input := range in {
		data, ok := frozen.Frame(i)
		if !ok || input.Image != "data:image/png;base64,"+base64.StdEncoding.EncodeToString(data) {
			t.Fatalf("frame %d mismatch", i)
		}
	}
	var reopenedArchive bytes.Buffer
	if err = publishingarchive.WriteManualAlbumArtifactArchive(&reopenedArchive, frozen, "Exact caption"); err != nil || !bytes.Equal(originalArchive.Bytes(), reopenedArchive.Bytes()) {
		t.Fatalf("archive bytes changed on reopen: %v", err)
	}
	if _, err = reopened.Exec(`UPDATE projects SET revision=8 WHERE id='album'`); err != nil {
		t.Fatal(err)
	}
	if _, err = repo.StageManualAlbum(ctx, "album", 7, in); err != core.ErrApproval {
		t.Fatalf("stale state after edit: %v", err)
	}
	// Staged bytes remain readable for internal integrity; this is NOT a
	// download permission or re-admission after the source has changed.
	if _, err = repo.ReadManualAlbumArtifact(ctx, manifest.Proof); err != nil {
		t.Fatal(err)
	}
	if jobs, err := repo.List(ctx); err != nil || len(jobs) != 0 {
		t.Fatalf("staging exposed a delivery: %v %v", jobs, err)
	}
}

func strings64() string {
	return "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
}

func TestManualAlbumArtifactAtomicRollback(t *testing.T) {
	ctx := t.Context()
	db := queueDB(t)
	seedAlbumSource(t, db)
	tx, err := db.Begin()
	if err != nil {
		t.Fatal(err)
	}
	if err = migrations.SQLiteManualAlbumArtifacts(ctx, tx); err != nil {
		t.Fatal(err)
	}
	if err = tx.Commit(); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`CREATE TRIGGER refuse_second_album_frame BEFORE INSERT ON manual_album_artifact_frames WHEN NEW.slot=1 BEGIN SELECT RAISE(ABORT,'test failure'); END`); err != nil {
		t.Fatal(err)
	}
	if _, err = publishingdb.New(db).StageManualAlbum(ctx, "album", 7, albumInputs(t)); err == nil {
		t.Fatal("expected rollback")
	}
	var artifacts, frames int
	if err = db.QueryRow(`SELECT (SELECT count(*) FROM manual_album_artifacts),(SELECT count(*) FROM manual_album_artifact_frames)`).Scan(&artifacts, &frames); err != nil || artifacts != 0 || frames != 0 {
		t.Fatalf("partial stage %d %d %v", artifacts, frames, err)
	}
	if _, err = db.Exec(`DROP TRIGGER refuse_second_album_frame`); err != nil {
		t.Fatal(err)
	}
	manifest, err := publishingdb.New(db).StageManualAlbum(ctx, "album", 7, albumInputs(t))
	if err != nil {
		t.Fatal(err)
	}
	// Simulate corruption at rest: sealed media cannot be revalidated against
	// a header that still says three pages when a frame is missing.
	if _, err = db.Exec(`DELETE FROM manual_album_artifact_frames WHERE proof=? AND slot=1`, manifest.Proof); err != nil {
		t.Fatal(err)
	}
	if _, err = publishingdb.New(db).ReadManualAlbumArtifact(ctx, manifest.Proof); err == nil {
		t.Fatal("accepted partial corrupted artifact")
	}
}
