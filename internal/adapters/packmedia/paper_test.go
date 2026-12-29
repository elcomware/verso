package packmedia

import (
	"bytes"
	"encoding/json"
	"os"
	"testing"
)

func TestPaperPreviewAndOriginal(t *testing.T) {
	m := manifest{ID: "studio-paper", Name: "Studio paper", French: "Papiers du studio", Version: 1, Rule: "pack.Studio collection", Rights: "Free Studio originals. Edit, back up your projects and export finished posts.", RightsFr: "Fonds Studio gratuits. Modification, sauvegarde des projets et export des publications autorisés.", MinEditor: 1, AllowDelivery: true, AllowEditing: true, AllowExports: true, AllowProjectCopies: true, PreviewCleared: true}
	for i, s := range paperStyles {
		original := paperJPEG(i, false)
		preview := paperJPEG(i, true)
		m.Items = append(m.Items, item{ID: s.id, Name: s.en, French: s.fr, Mime: "image/jpeg", Bytes: int64(len(original)), Digest: hash(original), Preview: hash(preview)})
	}
	data, _ := json.MarshalIndent(m, "", "  ")
	data = append(data, '\n')
	if os.Getenv("STUDIO_WRITE_PAPER_INDEX") == "1" {
		if err := os.WriteFile("paper.json", data, 0600); err != nil {
			t.Fatal(err)
		}
		return
	}
	if !bytes.Equal(data, paperIndex) {
		t.Fatal("paper index does not match this renderer")
	}
}
