package draftset

import (
	"encoding/json"
	"github.com/elcomware/verso/internal/domain/plans"
	"os"
	"testing"
)

func fixture(t *testing.T) Request {
	t.Helper()
	raw, e := os.ReadFile("testdata/agent-v1-en.json")
	if e != nil {
		t.Fatal(e)
	}
	var r Request
	if e = json.Unmarshal(raw, &r); e != nil {
		t.Fatal(e)
	}
	return r
}
func TestRealAgentV1SevenFormatContract(t *testing.T) {
	r := fixture(t)
	receipt, e := r.Validate(true)
	if e != nil {
		for i, o := range r.Outputs {
			v := r.Source.Variants[i]
			if o.Project != nil {
				t.Log(o.Kind, validProject(*o.Project, o.ID, v, r.Source), o.Project.Validate())
			} else {
				t.Log(o.Kind, validDocument(*o.Document, o.ID, v, r.Source.Language, r.Source.Platform), o.Document.ValidateDraft())
			}
		}
		t.Fatal(e)
	}
	if len(receipt.Outputs) != 7 || len(receipt.SourceDigest) != 64 || len(receipt.RequestDigest) != 64 {
		t.Fatal(receipt)
	}
	if e = r.CheckRules(plans.Default().Matrix[plans.Ultimate], true, true); e != nil {
		t.Fatal(e)
	}
	if _, e = r.Validate(false); e != ErrAccess {
		t.Fatal(e)
	}
	if e = r.CheckRules(plans.Default().Matrix[plans.Free], true, true); e != ErrAccess {
		t.Fatal(e)
	}
	if e = r.CheckRules(plans.Default().Matrix[plans.Ultimate], false, true); e != ErrAccess {
		t.Fatal(e)
	}
	r.Outputs[0].Project.Pages[0].EN.Body = "tampered"
	if _, e = r.Validate(true); e != ErrInvalid {
		t.Fatal(e)
	}
}
