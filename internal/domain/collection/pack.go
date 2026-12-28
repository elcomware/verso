// Package collection defines the wire format of a private organisation kit.
// Only the accounts adapter knows the organisation and its creative assets.
package collection

import (
	"bytes"
	"image/png"
)

type Pack struct {
	Account   string   `json:"accountId"`
	Until     int64    `json:"until"`
	Marks     [][]byte `json:"marks,omitempty"`
	Catalogue []byte   `json:"catalogue,omitempty"`
}

func (p Pack) Valid(account string, now int64) bool {
	if p.Account != account || p.Until <= now || len(p.Marks) != 3 || len(p.Catalogue) == 0 || len(p.Catalogue) > 64000 {
		return false
	}
	for _, m := range p.Marks {
		c, err := png.DecodeConfig(bytes.NewReader(m))
		if err != nil || len(m) > 200000 || c.Width > 4096 || c.Height > 4096 {
			return false
		}
	}
	return true
}
