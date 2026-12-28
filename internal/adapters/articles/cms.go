package articles

import (
	"html"
	"regexp"
	"strings"
	"time"

	"github.com/elcomware/verso/internal/domain/articles"
)

// The response is inert data for review. This package has neither transport,
// provider credentials, nor a code path for submitting these payloads.
type request struct {
	Method string         `json:"method"`
	URL    string         `json:"url"`
	Body   map[string]any `json:"body"`
}

func requestPreview(a articles.Article, cms string, now time.Time) (request, error) {
	if a.Status != "queued" || a.By == "" || cms != a.CMS || a.ValidateSubmission() != nil {
		return request{}, previewError
	}
	due, err := time.Parse(time.RFC3339, a.ScheduledAt)
	// WordPress can treat a post less than one minute away as an immediate
	// publication. Keep an extra minute of margin even for inert previews.
	if err != nil || due.Before(now.Add(2*time.Minute)) {
		return request{}, previewError
	}
	site := strings.TrimRight(a.Site, "/")
	var feature *articles.Block
	for i := range a.Blocks {
		b := &a.Blocks[i]
		if b.Kind == "image" && strings.TrimSpace(b.URL) == "" {
			return request{}, imageURLError
		}
		if b.Featured {
			feature = b
		}
	}
	content := render(a.Blocks)
	if content == "" {
		return request{}, contentError
	}
	fields := map[string]any{"title": a.Title}
	if a.Slug != "" {
		fields["slug"] = a.Slug
	}
	switch cms {
	case "wordpress":
		fields["status"] = "future"
		fields["date_gmt"] = due.UTC().Format("2006-01-02T15:04:05")
		// A literal bracket in user-supplied copy must not become a shortcode.
		literal := strings.NewReplacer("[", "&#91;", "]", "&#93;")
		fields["content"] = literal.Replace(content)
		fields["excerpt"] = literal.Replace(html.EscapeString(a.Excerpt))
		return request{"POST", site + "/wp-json/wp/v2/posts", fields}, nil
	case "ghost":
		fields["status"] = "scheduled"
		fields["published_at"] = due.UTC().Format("2006-01-02T15:04:05.000Z")
		fields["html"] = content
		if feature != nil {
			fields["feature_image"] = strings.TrimSpace(feature.URL)
			fields["feature_image_alt"] = strings.TrimSpace(feature.Alt)
		}
		if a.Excerpt != "" {
			fields["custom_excerpt"] = a.Excerpt
		}
		return request{"POST", site + "/ghost/api/admin/posts/?source=html", map[string]any{"posts": []map[string]any{fields}}}, nil
	}
	return request{}, previewError
}

// Retain the legacy, non-nesting syntax for articles saved before rich blocks.
// Unknown syntax stays literal. No author-supplied raw HTML is accepted.
var marks = regexp.MustCompile(`\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\[\]\n]+)\]\(([^()\s]+)\)`)

func inline(text string) string {
	var out strings.Builder
	literal := func(raw string) { out.WriteString(strings.ReplaceAll(html.EscapeString(raw), "\n", "<br>")) }
	end := 0
	for _, m := range marks.FindAllStringSubmatchIndex(text, -1) {
		literal(text[end:m[0]])
		switch {
		case m[2] >= 0:
			out.WriteString("<strong>" + html.EscapeString(text[m[2]:m[3]]) + "</strong>")
		case m[4] >= 0:
			out.WriteString("<em>" + html.EscapeString(text[m[4]:m[5]]) + "</em>")
		default:
			link := text[m[8]:m[9]]
			if _, ok := articles.ParseLink(link); ok {
				out.WriteString(`<a href="` + html.EscapeString(link) + `">` + html.EscapeString(text[m[6]:m[7]]) + "</a>")
			} else {
				literal(text[m[0]:m[1]])
			}
		}
		end = m[1]
	}
	literal(text[end:])
	return out.String()
}
