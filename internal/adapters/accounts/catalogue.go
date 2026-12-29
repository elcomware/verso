//go:build !drivetrial || commercial

package accounts

import _ "embed"

//go:embed organisation.json
var catalogue []byte
