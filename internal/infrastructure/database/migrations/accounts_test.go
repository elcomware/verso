package migrations

import (
	"context"
	"database/sql"
	"testing"

	_ "modernc.org/sqlite"
)

func TestOrganisationProjectMigration(t *testing.T) {
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE accounts(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL);
 CREATE TABLE account_projects(account TEXT NOT NULL REFERENCES accounts(id),id TEXT NOT NULL,revision INTEGER NOT NULL,document BLOB,PRIMARY KEY(account,id));` + revisionSchema + sourceSchema + personalReviewSchema + `
 INSERT INTO accounts VALUES('a','a@example.test'),('b','b@example.test');
 INSERT INTO account_projects VALUES('a','p',1,'{"updated":"2026-01-01"}');
 UPDATE account_projects SET revision=2,document='{"updated":"2026-02-01"}';
 INSERT INTO account_reviews VALUES('r','a','b','p',2,'Current',100,200);
 INSERT INTO review_pages VALUES('r','p',0,x'01',NULL);
 INSERT INTO source_pieces VALUES('a','p','slot',0,'{}',x'ff',x'');`)
	if err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := initOrganisations(db); err != nil {
			t.Fatal(err)
		}
		for _, table := range []string{"account_projects", "account_versions", "account_reviews", "review_pages", "source_pieces"} {
			var count int
			if err := db.QueryRowContext(context.Background(), "SELECT COUNT(*) FROM "+table).Scan(&count); err != nil || count != 1 {
				t.Fatal(table, count, err)
			}
		}
	}
	var on bool
	if err := db.QueryRow("PRAGMA foreign_keys").Scan(&on); err != nil || !on {
		t.Fatal("FK mode", on, err)
	}
	if _, err := db.Exec("UPDATE account_projects SET revision=3,document=NULL"); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := db.QueryRow("SELECT (SELECT COUNT(*) FROM account_reviews)+(SELECT COUNT(*) FROM source_pieces)+(SELECT COUNT(*) FROM account_versions)").Scan(&n); err != nil || n != 0 {
		t.Fatal("dependent cleanup", n, err)
	}
}
