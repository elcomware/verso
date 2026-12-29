package seeds

import (
	"database/sql"
	"encoding/json"
	"time"

	"github.com/elcomware/verso/internal/domain/plans"
)

// AccountPolicy creates only the initial revision. Restarts leave published
// policies and the immutable audit history unchanged.
func AccountPolicy(db *sql.DB) error {
	raw, err := json.Marshal(plans.Default())
	if err != nil {
		return err
	}
	_, err = db.Exec("INSERT OR IGNORE INTO plan_revisions VALUES(1,'system',?,0,'[]',?)", time.Now().UTC().Format(time.RFC3339), string(raw))
	return err
}
