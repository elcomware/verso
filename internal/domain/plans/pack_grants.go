package plans

import (
	"fmt"
	"regexp"
)

// PackRelease identifies the precise signed manifest sold with an annual offer.
// The revision is the SHA-256 of its original JSON bytes. Never trust a name
// or a version number alone, even if two catalogues advertise the same title.
type PackRelease struct {
	ID       string `json:"id"`
	Version  int    `json:"version"`
	Revision string `json:"revision"`
}

var releaseID = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
var manifestDigest = regexp.MustCompile(`^[0-9a-f]{64}$`)

func (p PackRelease) Valid() bool {
	return p.ID != "studio-paper" && releaseID.MatchString(p.ID) && p.Version > 0 &&
		p.Version <= 1000000 && manifestDigest.MatchString(p.Revision)
}

// Only current, verified account decisions can add this transient rule.
// The plan matrix rejects keys outside the built-in feature list.
func (p PackRelease) GrantKey(rule string) string {
	return fmt.Sprintf("download:%s:%s:%d:%s", rule, p.ID, p.Version, p.Revision)
}
