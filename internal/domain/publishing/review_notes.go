package publishing

import (
	"context"
	"strings"
	"time"
	"unicode/utf16"
)

// A note belongs to this frozen delivery. Saving the editable project
// would invalidate the very approval under discussion.
type NoteInput struct {
	ID          string `json:"id"`
	Fingerprint string `json:"fingerprint"`
	PageID      string `json:"pageId"`
	AtMs        *int   `json:"atMs"`
	Locale      string `json:"locale"`
	Text        string `json:"text"`
}
type DeliveryNote struct {
	NoteInput
	PageNumber int       `json:"pageNumber"`
	OffsetMs   int       `json:"offsetMs"`
	CreatedAt  time.Time `json:"createdAt"`
}
type ReviewThread struct {
	StartMs     *int           `json:"startMs,omitempty"`
	Delivery    string         `json:"delivery"`
	Fingerprint string         `json:"fingerprint"`
	Revision    int64          `json:"revision"`
	Status      string         `json:"status"`
	Notes       []DeliveryNote `json:"notes"`
}
type Threads interface {
	Thread(context.Context, string) (ReviewThread, error)
	AddNote(context.Context, string, NoteInput, time.Time) error
}

func (q Queue) Comment(ctx context.Context, id string, n NoteInput) (ReviewThread, error) {
	n.Text = strings.TrimSpace(n.Text)
	if !validID.MatchString(id) || !validID.MatchString(n.ID) || !validProof.MatchString(n.Fingerprint) ||
		!validID.MatchString(n.PageID) || n.AtMs == nil || *n.AtMs < 0 || *n.AtMs >= 300000 ||
		(n.Locale != "en" && n.Locale != "fr") || n.Text == "" || len(n.Text) > 2400 ||
		len(utf16.Encode([]rune(n.Text))) > 600 {
		return ReviewThread{}, ErrApproval
	}
	if err := q.Store.AddNote(ctx, id, n, q.Now().UTC()); err != nil {
		return ReviewThread{}, err
	}
	return q.Store.Thread(ctx, id)
}
