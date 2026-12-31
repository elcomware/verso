package application_test

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"testing"
	"time"

	"github.com/elcomware/verso/internal/application"
	"github.com/elcomware/verso/internal/domain/project"
	"github.com/elcomware/verso/internal/ports"
)

// Encoding on write avoids sharing pointers with the caller or test assertions.
type memoryStore struct {
	ports.ProjectStore
	data []byte
}

func (m *memoryStore) Get(_ context.Context, id string) (project.Project, error) {
	var p project.Project
	if len(m.data) == 0 {
		return p, project.ErrMissing
	}
	if err := json.Unmarshal(m.data, &p); err != nil {
		return p, err
	}
	if id != p.ID {
		return project.Project{}, project.ErrMissing
	}
	return p, nil
}
func (m *memoryStore) Put(ctx context.Context, p project.Project, expected int64) error {
	previous, err := m.Get(ctx, p.ID)
	if err != nil && !errors.Is(err, project.ErrMissing) {
		return err
	}
	if expected != previous.Revision {
		return project.ErrConflict
	}
	m.data, err = json.Marshal(p)
	return err
}

func TestVersionedRoundTrip(t *testing.T) {
	ctx := context.Background()
	clock := time.Date(2026, 12, 26, 0, 0, 0, 0, time.UTC)
	m := &memoryStore{}
	var studio ports.Projects = application.ProjectService{Repo: m, Now: func() time.Time { return clock }}
	p := project.Project{Schema: 1, ID: "one", Name: "Field notes", Locale: "fr", Format: "portrait",
		Pages: []project.Page{{ID: "a", Zoom: 100, Size: 60, Align: "left", Logo: "none", Accent: "silver", Duration: 5,
			EN: project.Copy{Title: "First"}, FR: project.Copy{Title: "Première"}}}}
	for _, version := range []int{1, 2} {
		p.Schema = version
		receipt, err := studio.Save(ctx, p)
		if err != nil || receipt.Revision != p.Revision+1 || receipt.Updated != clock {
			t.Fatalf("save: %+v %v", receipt, err)
		}
		if _, err := studio.Save(ctx, p); !errors.Is(err, project.ErrConflict) {
			t.Fatalf("stale save: %v", err)
		}
		p.Revision, p.Updated = receipt.Revision, clock
		got, err := studio.Load(ctx, p.ID)
		if err != nil || !reflect.DeepEqual(p, got) {
			t.Fatalf("round trip: %+v %v", got, err)
		}
		got.Pages[0].FR.Title = "Changed"
		got.Schema = 999
		if _, err := studio.Save(ctx, got); !errors.Is(err, project.ErrInvalid) {
			t.Fatalf("invalid version: %v", err)
		}
		if after, err := studio.Load(ctx, p.ID); err != nil || !reflect.DeepEqual(after, p) {
			t.Fatalf("original was lost: %+v %v", after, err)
		}
	}
	m.data = []byte(`{"schema":999,"id":"one"}`)
	if _, err := studio.Load(ctx, p.ID); !errors.Is(err, project.ErrInvalid) {
		t.Fatalf("read unknown schema: %v", err)
	}
}

func TestPrivateProjectRevocation(t *testing.T) {
	ctx := context.Background()
	s := application.ProjectService{Repo: &memoryStore{}, Now: time.Now}
	p := project.Project{Schema: 2, ID: "private", Name: "Elcomware — Test", Locale: "fr", Format: "portrait", Pages: []project.Page{{ID: "a", Zoom: 100, Size: 60, Align: "left", Logo: "none", Accent: "silver", Duration: 5}}}
	if _, err := s.Save(ctx, p); err == nil {
		t.Fatal("name granted access")
	}
	s.Owner = true
	if _, err := s.Save(ctx, p); err != nil {
		t.Fatal(err)
	}
	p.Name = "Renamed"
	p.Revision = 1
	if _, err := s.Save(ctx, p); err != nil {
		t.Fatal(err)
	}
	s.Owner = false
	if _, err := s.Load(ctx, p.ID); err == nil {
		t.Fatal("visible after revocation")
	}
	p.Revision++
	if _, err := s.Save(ctx, p); err == nil {
		t.Fatal("downgrade allowed")
	}
}
