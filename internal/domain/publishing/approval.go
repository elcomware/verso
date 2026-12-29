package publishing

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"
)

const (
	Awaiting = "awaiting"
	Held     = "held"
)

var (
	ErrApproval = errors.New("check the saved project revision, audience and local review details")
	validProof  = regexp.MustCompile("^[a-f0-9]{64}$")
)

// ApprovalSource refers to this workspace's saved revision. It is not a
// provider permission, an account identity or a remote client's signature.
type ApprovalSource struct {
	ProjectID string `json:"projectId"`
	PageID    string `json:"pageId"`
	Revision  int64  `json:"revision"`
	Audience  string `json:"audience"`
}

func (a ApprovalSource) valid(auto bool) bool {
	return validID.MatchString(a.ProjectID) && validID.MatchString(a.PageID) && a.Revision > 0 &&
		(a.Audience == "public" || !auto && a.Audience == "limited")
}

// Approval describes the original frozen output, even after withdrawal.
type Approval struct {
	ImageSetProof string `json:"imageSetProof,omitempty"`
	ApprovalSource
	Target        *Target    `json:"target,omitempty"`
	Channel       string     `json:"channel"`
	Account       string     `json:"account,omitempty"`
	Auto          bool       `json:"auto"`
	Output        string     `json:"output"`
	Fingerprint   string     `json:"fingerprint"`
	Approver      string     `json:"approver,omitempty"`
	ApprovedAt    *time.Time `json:"approvedAt,omitempty"`
	InvalidatedAt *time.Time `json:"invalidatedAt,omitempty"`
}

// A typed name is a local acknowledgement. It never grants access.
func (q Queue) Approve(ctx context.Context, id, fingerprint, name string, reviewed bool) (string, error) {
	name = strings.TrimSpace(name)
	if !reviewed || !validID.MatchString(id) || !validProof.MatchString(fingerprint) ||
		name == "" || len(name) > 240 || strings.ContainsAny(name, "\r\n\x00") {
		return "", ErrApproval
	}
	return q.Store.Decide(ctx, id, fingerprint, name, q.Now().UTC())
}

func (q Queue) Withdraw(ctx context.Context, id, fingerprint string) (string, error) {
	if !validID.MatchString(id) || !validProof.MatchString(fingerprint) {
		return "", ErrApproval
	}
	return q.Store.Decide(ctx, id, fingerprint, "", q.Now().UTC())
}
