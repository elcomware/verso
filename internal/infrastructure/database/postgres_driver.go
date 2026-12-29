//go:build server && postgres_integration

package database

// The existing rehearsal uses a pinned temporary module file. Normal server
// builds and all desktop targets keep their existing dependency set.
import _ "github.com/lib/pq"
