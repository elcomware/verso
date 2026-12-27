package publishing

import (
	"encoding/json"
	"net/http"
	"testing"
)

func TestManualChangesIdentifyDelivery(t *testing.T) {
	mux := http.NewServeMux()
	stop, err := MountScoped(mux, database(t, ":memory:"), nil, false)
	if err != nil {
		t.Fatal(err)
	}
	defer stop()
	const path = "/api/deliveries"
	for _, change := range []struct{ id, method, suffix, status string }{
		{"first", "DELETE", "", "cancelled"},
		{"second", "POST", "/confirm", "confirmed"},
	} {
		api(t, mux, "POST", path, map[string]any{"id": change.id, "channel": "linkedin", "project": "Workshop", "image": photo(t, "jpeg")}, 200)
		target := path + "/" + change.id + change.suffix
		body := map[string]bool{"posted": true}
		var receipt map[string]string
		raw := api(t, mux, change.method, target, body, 200)
		if json.Unmarshal([]byte(raw), &receipt) != nil || receipt["id"] != change.id || receipt["status"] != change.status {
			t.Fatalf("wrong receipt %s", raw)
		}
		raw = api(t, mux, change.method, target, body, 409)
		var failure map[string]string
		if json.Unmarshal([]byte(raw), &failure) != nil || failure["code"] != "conflict" || failure["status"] != "" {
			t.Fatalf("wrong conflict %s", raw)
		}
	}
}
