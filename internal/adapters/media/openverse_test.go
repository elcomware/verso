package media

import "testing"

func TestOpenverseCollectionsMatchTheirAssetHosts(t *testing.T) {
	for _, tt := range []struct {
		file, landing string
		ok            bool
	}{
		{"https://pd.w.org/2025/12/one.jpg", "https://wordpress.org/photos/photo/123/", true},
		{"https://cdn.stocksnap.io/img/one.jpg", "https://stocksnap.io/photo/red-123", true},
		{"https://live.staticflickr.com/322/blue.jpg", "https://www.flickr.com/photos/test/2", true},
		{"https://upload.wikimedia.org/one.jpg", "https://commons.wikimedia.org/wiki/File:One.jpg", true},
		{"https://pd.w.org/one.jpg", "https://wordpress.org/themes/123/", false},
		{"https://cdn.stocksnap.io/one.jpg", "https://wordpress.org/photos/photo/123/", false},
		{"https://cdn.stocksnap.io/one.jpg", "https://stocksnap.io/about/", false},
		{"https://unrelated.example/test.jpg", "https://stocksnap.io/photo/red-123", false},
	} {
		if got := openverseOrigin(tt.file, tt.landing); got != tt.ok {
			t.Errorf("pair %s, %s: got %t, want %t", tt.file, tt.landing, got, tt.ok)
		}
	}
}
