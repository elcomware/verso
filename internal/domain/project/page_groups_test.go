package project

import "testing"

func TestPageGroupIdentity(t *testing.T) {
	a := OutlineGroup{ID: "a", Name: "A"}
	b := OutlineGroup{ID: "b", Name: "B"}
	other := OutlineGroup{ID: "c", Name: "C"}
	page := func(path ...OutlineGroup) Page { return Page{OutlineGroups: path} }
	if !validPageGroups([]Page{page(a, b), {}, page(a), page(a, b)}, 2) {
		t.Fatal("continued group lost")
	}
	for _, pages := range [][]Page{
		{page(a, b), page(other, b)},
		{page(a), page(OutlineGroup{ID: "a", Name: "Other"})},
		{page(a, a)},
		{page(a, b, other, OutlineGroup{ID: "d", Name: "D"}, OutlineGroup{ID: "e", Name: "E"})},
		{page(OutlineGroup{ID: "bad id", Name: "A"})},
		{page(OutlineGroup{ID: "a", Name: "bad\nname"})},
		{Page{OutlineGroups: []OutlineGroup{}}},
	} {
		if validPageGroups(pages, 2) {
			t.Fatalf("invalid nested group accepted: %+v", pages)
		}
	}
	if validPageGroups([]Page{page(a)}, 1) {
		t.Fatal("legacy schema accepted groups")
	}
}
