package projectsync

import "time"

const ReviewLimit = 12 << 20

// Only a summary crosses the review-list boundary. All project and source
// media remain in the owner's normal sync store.
type ReviewInvitation struct {
	ID        string       `json:"id"`
	Owner     string       `json:"owner"`
	Recipient string       `json:"recipient"`
	Project   string       `json:"project"`
	Name      string       `json:"name"`
	Revision  int64        `json:"revision"`
	ExpiresAt time.Time    `json:"expiresAt"`
	Pages     []ReviewPage `json:"pages"`
}
type ReviewPage struct {
	ID       string `json:"id"`
	Number   int    `json:"number"`
	Download bool   `json:"download"`
}
