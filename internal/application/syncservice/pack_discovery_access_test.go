package syncservice

import "testing"

func TestPackDiscoveryIsAssetsReadOnly(t *testing.T) {
	for _, method := range []string{"GET", "HEAD"} {
		if ResourceAction(method, "pack-media/discovery") != "assets.read" {
			t.Fatalf("%s discovery does not require asset read", method)
		}
	}
	for _, method := range []string{"POST", "PUT", "DELETE"} {
		if ResourceAction(method, "pack-media/discovery") != "" {
			t.Fatalf("%s discovery unexpectedly permits action", method)
		}
	}
	if ResourceAction("GET", "pack-media") != "projects.read" || ResourceAction("GET", "pack-media/preview") != "projects.read" {
		t.Fatal("legacy pack actions changed")
	}
}
