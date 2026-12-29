package project

import (
	"strings"

	"github.com/elcomware/verso/internal/domain/video"
)

// Review coordinates describe the original document, including after reorder,
// removal or portable restore. They are annotations, never approval or access.
type ReviewComment struct {
	ID         string         `json:"id"`
	ProjectID  string         `json:"projectId"`
	Revision   int64          `json:"revision"`
	PageID     string         `json:"pageId"`
	PageNumber int            `json:"pageNumber"`
	Moment     *CommentMoment `json:"moment,omitempty"`
	Text       string         `json:"text"`
	Locale     string         `json:"locale"`
	State      string         `json:"state"`
	CreatedMs  int64          `json:"createdMs"`
}

// Zero is a valid first frame. Distinguish it from a missing timestamp.
type CommentMoment struct {
	AtMs     *int `json:"atMs"`
	OffsetMs *int `json:"offsetMs"`
}

type ReviewComments []ReviewComment

func (list ReviewComments) valid() bool {
	if len(list) == 0 || len(list) > 150 {
		return false
	}
	seen := map[string]bool{}
	for _, c := range list {
		if !ValidID(c.ID) || seen[c.ID] || !ValidID(c.PageID) || !ValidID(c.ProjectID) ||
			c.Revision < 1 || c.Revision > 9007199254740991 ||
			c.CreatedMs < 1 || c.CreatedMs > 253402300799999 ||
			c.PageNumber < 1 || c.PageNumber > video.MaxScenes ||
			c.Locale != "en" && c.Locale != "fr" ||
			c.State != "open" && c.State != "resolved" ||
			len(c.Text) > 4800 || strings.TrimSpace(c.Text) == "" || utf16Size(c.Text) > 1200 {
			return false
		}
		seen[c.ID] = true
		if t := c.Moment; t != nil {
			if t.AtMs == nil || t.OffsetMs == nil || *t.AtMs < 0 || *t.AtMs >= video.MaxSeconds*1000 || *t.OffsetMs < 0 || *t.OffsetMs >= 15000 {
				return false
			}
			start := *t.AtMs - *t.OffsetMs
			if start < (c.PageNumber-1)*1000 || start > (c.PageNumber-1)*15000 {
				return false
			}
		}
	}
	return true
}
