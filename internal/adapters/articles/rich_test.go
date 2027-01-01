package articles

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"image/jpeg"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/elcomware/verso/internal/domain/articles"
)

func localPhoto(t *testing.T, w, h int) string {
	t.Helper()
	var img bytes.Buffer
	if err := jpeg.Encode(&img, image.NewGray(image.Rect(0, 0, w, h)), nil); err != nil {
		t.Fatal(err)
	}
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(img.Bytes())
}

func TestRichArticleRoundTripAndPreview(t *testing.T) {
	now := start
	path := filepath.Join(t.TempDir(), "publication.db")
	s := setup(t, path, &now, nil)
	a := sample("rich")
	a.CMS = "ghost"
	photo := localPhoto(t, 2, 1)
	a.Blocks = []articles.Block{
		{ID: "photo", Kind: "image", Src: photo, Featured: true, Placement: "left", Alt: "Atelier de Lomé", Caption: "Studio & Co"},
		{ID: "text", Kind: "paragraph", Text: "😀été <x> **literal**", Rich: true, Align: "justify", Font: "serif", Size: intValue(21), Leading: intValue(152),
			Runs: []articles.Run{{From: 0, To: 2, Highlight: "#aabbCC", Ink: "#123456", Scale: intValue(125)},
				{From: 2, To: 5, Bold: true, Italic: true, Strike: true, Underline: true, Script: "super", Href: "https://example.org/?a=1&b=2"}}},
		{ID: "table", Kind: "table", Cells: [][]string{{"Quarter", "Profit"}, {"Q1", "<figure>\n&"}}},
		{ID: "separator", Kind: "divider"},
		{ID: "page", Kind: "pagebreak"},
		{ID: "attention", Kind: "callout", Tone: "warning", Rich: true, Text: "Review the **record**."},
		{ID: "list", Kind: "ordered", Text: "One\nDeux\n\nTrois", Runs: []articles.Run{{From: 1, To: 6, Bold: true}}},
		{ID: "formula", Kind: "equation", Text: `\frac{p_i^2}{\sqrt{12}}`},
		{ID: "video", Kind: "video", URL: "https://example.org/demo.mp4", Alt: "Watch <here>", Caption: "Demo", Transcript: "First line\n<script>unsafe</script>"},
		{ID: "audio", Kind: "audio", URL: "https://example.org/demo.mp3", Alt: "Listen"},
	}
	saved := s.read("PUT", "/rich", a)
	s.db.Close()
	s = setup(t, path, &now, nil)
	got := s.read("GET", "/rich", nil)
	if !reflect.DeepEqual(got.Blocks, a.Blocks) {
		t.Fatal("formatting or media lost on restart")
	}
	if bytes.Contains(s.call("GET", "", nil, 200), []byte("base64")) {
		t.Fatal("local image found in article summary")
	}
	approved := s.decide(s.decide(saved, "submit", ""), "approve", "Editor")
	s.call("GET", "/rich/ghost?revision=3", nil, 409) // image has no CMS URL
	approved.Blocks[0].URL = "https://example.org/cover.jpg"
	changed := s.read("PUT", "/rich", approved)
	if changed.Status != "draft" || changed.By != "" {
		t.Fatal("changing the image kept the previous approval")
	}
	published := s.decide(s.decide(changed, "submit", ""), "approve", "Editor")
	raw := s.call("GET", "/rich/ghost?revision=6", nil, 200)
	if bytes.Contains(raw, []byte("base64")) || bytes.Contains(raw, []byte("data:image")) {
		t.Fatal("private image leaked to CMS")
	}
	req, err := requestPreview(published, "ghost", start)
	if err != nil {
		t.Fatal(err)
	}
	fields := req.Body["posts"].([]map[string]any)[0]
	if fields["feature_image"] != approved.Blocks[0].URL || fields["feature_image_alt"] != approved.Blocks[0].Alt {
		t.Fatal("incorrect feature image")
	}
	html := fields["html"].(string)
	for _, want := range []string{
		"float:left", "width:42%", "font-size:21px", "line-height:152%", "text-align:justify",
		"background-color:#aabbCC", "font-size:125%", "color:#123456", "😀</span>",
		`<a href="https://example.org/?a=1&amp;b=2"><strong><em><u><s><sup>été</sup></s></u></em></strong></a>`,
		"&lt;x&gt; **literal**", `<th scope="col">Quarter</th>`, "<td>&lt;figure&gt;<br>&amp;</td>",
		"<hr>", `<hr style="break-after:page">`, `<aside data-tone="warning"`, "Review the **record**.",
		"<ol><li>O<strong>ne</strong></li><li><strong>De</strong>ux</li><li>Trois</li></ol>",
		"<mfrac><mrow><msubsup><mi>p</mi><mi>i</mi><mn>2</mn></msubsup></mrow>",
		"<msqrt><mrow><mn>12</mn></mrow></msqrt>",
		`<video controls preload="none"`, `aria-label="Watch &lt;here&gt;"`, `<audio controls preload="none"`, `class="media-transcript"`, "First line", "&lt;script&gt;unsafe&lt;/script&gt;",
	} {
		if !strings.Contains(html, want) {
			t.Errorf("missing %q from %s", want, html)
		}
	}
	published.CMS = "wordpress"
	wp, err := requestPreview(published, "wordpress", start)
	if err != nil || wp.Body["featured_media"] != nil || wp.Body["content"] != html {
		t.Fatal("WordPress requires a site media ID for featured_media", err)
	}
}

func intValue(n int) *int { return &n }

func TestRichArticleLimits(t *testing.T) {
	for _, r := range []articles.Run{
		{From: -1, To: 1}, {To: 0}, {From: 1, To: 2}, {To: 1}, {From: 0, To: 4},
		{To: 2, Ink: "#fff;anything"}, {To: 2, Highlight: "red"}, {To: 2, Script: "italic"},
		{To: 2, Scale: intValue(49)}, {To: 2, Scale: intValue(301)}, {To: 2, Scale: intValue(0)},
		{To: 2, Href: "http://example.org"}, {To: 2, Href: "https://login@site.example.org"},
	} {
		a := sample("bad")
		a.Blocks[1].Text = "😀x"
		a.Blocks[1].Runs = []articles.Run{r}
		if a.ValidateDraft() == nil {
			t.Errorf("accepted invalid run %+v", r)
		}
	}
	for _, b := range []articles.Block{
		{Kind: "paragraph", Text: "abc", Runs: []articles.Run{{To: 2}, {From: 1, To: 3}}},
		{Kind: "paragraph", Font: "random"}, {Kind: "paragraph", Size: intValue(0)},
		{Kind: "h2", Align: "invalid"}, {Kind: "h3", Size: intValue(97)}, {Kind: "h2", Leading: intValue(241)},
		{Kind: "paragraph", Featured: true}, {Kind: "quote", Src: localPhoto(t, 1, 1)},
		{Kind: "callout", Tone: "custom"}, {Kind: "table", Cells: [][]string{{"too", "many"}, {"values"}}},
		{Kind: "table", Cells: [][]string{{strings.Repeat("a", 501)}}},
		{Kind: "table", Cells: [][]string{make([]string, 9)}}, {Kind: "table", Cells: make([][]string, 21)},
		{Kind: "image", Placement: "custom"}, {Kind: "image", Src: "data:image/svg+xml;base64,QQ=="},
		{Kind: "image", Src: localPhoto(t, 4097, 1)}, {Kind: "image", Src: "data:image/jpeg;base64,/9j//9k="},
		{Kind: "image", Src: "data:image/jpeg;base64," + strings.Repeat("A", 600<<10)},
	} {
		a := sample("bad")
		b.ID = "invalid"
		a.Blocks = []articles.Block{b}
		if a.ValidateDraft() == nil {
			t.Errorf("invalid %s block admitted", b.Kind)
		}
	}
	a := sample("bad")
	a.Blocks[5].Featured = true
	a.Blocks = append(a.Blocks, articles.Block{ID: "other", Kind: "image", Featured: true})
	if a.ValidateDraft() == nil {
		t.Error("two covers admitted")
	}
	for _, b := range []articles.Block{
		{Kind: "image", Alt: "fruit"}, {Kind: "audio", URL: "https://example.org/track.wav"},
		{Kind: "video", Alt: "video", URL: "file:///demo.mp4"}, {Kind: "table", Cells: [][]string{{" "}}},
	} {
		b.ID = "partial"
		a.Blocks = []articles.Block{b}
		if a.ValidateDraft() != nil || a.ValidateSubmission() == nil {
			t.Errorf("incorrect incomplete %s block validation", b.Kind)
		}
	}
}

func TestFeaturedImageReceipt(t *testing.T) {
	a := sample("post")
	a.CMS, a.Status, a.By = "ghost", "queued", "Editor"
	a.Blocks[5].Featured = true
	f := recorder(t, a)
	req, err := requestPreview(a, "ghost", start)
	if err != nil {
		t.Fatal(err)
	}
	if providerReceipt(f.grant, req, f.accept) != "" {
		t.Fatal("accepted missing feature image")
	}
	var response map[string][]map[string]any
	if err := json.Unmarshal(f.accept, &response); err != nil {
		t.Fatal(err)
	}
	p := response["posts"][0]
	p["feature_image"], p["feature_image_alt"] = a.Blocks[5].URL, a.Blocks[5].Alt
	body, _ := json.Marshal(response)
	if providerReceipt(f.grant, req, body) == "" {
		t.Fatal("matching feature was not acknowledged")
	}
	p["feature_image"] = "https://example.org/another.jpg"
	body, _ = json.Marshal(response)
	if providerReceipt(f.grant, req, body) != "" {
		t.Fatal("accepted a different image")
	}
}
