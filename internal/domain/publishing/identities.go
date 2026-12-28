package publishing

import (
	"sort"
	"time"
)

// Connection excludes credentials. Only active grants are selectable. The
// immutable provider identity is distinct from a user-entered manual target.
type Connection struct {
	Account     string    `json:"account"`
	Subject     string    `json:"subject"`
	Role        string    `json:"role"`
	Permissions []string  `json:"permissions"`
	ExpiresAt   time.Time `json:"expiresAt"`
}

func (q Queue) publisher(channel, account string) Publisher {
	var found Publisher
	for _, p := range append([]Publisher{q.Providers[channel]}, q.Additional[channel]...) {
		if p != nil && p.Account() == account {
			if found != nil {
				return nil
			}
			found = p
		}
	}
	return found
}

func (q Queue) Channels() []Channel {
	channels := destinations()
	if q.Now == nil {
		return channels
	}
	now := q.Now().UTC()
	for i, ch := range channels {
		c := &channels[i]
		for _, p := range append([]Publisher{q.Providers[ch.ID]}, q.Additional[ch.ID]...) {
			if p == nil {
				continue
			}
			g, ok := q.grant(ch.ID, p.Account(), now)
			if !ok {
				continue
			}
			c.Accounts = append(c.Accounts, Connection{g.Account, g.Subject, g.Role, g.Permissions, g.ExpiresAt})
		}
		sort.Slice(c.Accounts, func(i, j int) bool { return c.Accounts[i].Account < c.Accounts[j].Account })
		if len(c.Accounts) > 0 {
			c.Connected = true
			// With several choices the client must select an explicit identity.
			if len(c.Accounts) == 1 {
				c.Account = c.Accounts[0].Account
			}
		}
	}
	return channels
}
