package articles

import (
	"html"
	"regexp"
	"strings"
	"time"
)

// The response is inert data for review. This package has neither transport,
// provider credentials, nor a code path for submitting these payloads.
type request struct {
	Method string         `json:"method"`
	URL    string         `json:"url"`
	Body   map[string]any `json:"body"`
}

func (a article) requestPreview(cms string, now time.Time) (request, error) {
	if a.Status != "queued" || a.By == "" || cms != a.CMS || a.validate(true) != nil {
		return request{}, previewError
	}
	due, err := time.Parse(time.RFC3339, a.ScheduledAt)
	// WordPress can treat a post less than one minute away as an immediate
	// publication. Keep an extra minute of margin even for inert previews.
	if err != nil || due.Before(now.Add(2*time.Minute)) {
		return request{}, previewError
	}
	site := strings.TrimRight(a.Site, "/")
	content := render(a.Blocks)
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
		if a.Excerpt != "" {
			fields["custom_excerpt"] = a.Excerpt
		}
		return request{"POST", site + "/ghost/api/admin/posts/?source=html", map[string]any{"posts": []map[string]any{fields}}}, nil
	}
	return request{}, previewError
}

// Mirror the small, non-nesting inline subset in frontend/src/pro/articleText.ts.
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
			if _, ok := address(link, false); ok {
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

func render(blocks []block) string {
	var out strings.Builder
	safe := func(raw string) string { return html.EscapeString(strings.TrimSpace(raw)) }
	for i, b := range blocks {
		if i > 0 {
			out.WriteByte('\n')
		}
		t := strings.TrimSpace(b.Text)
		switch b.Kind {
		case "paragraph":
			out.WriteString("<p>" + inline(t) + "</p>")
		case "h2", "h3":
			out.WriteString("<" + b.Kind + ">" + inline(t) + "</" + b.Kind + ">")
		case "quote":
			out.WriteString("<blockquote><p>" + inline(t) + "</p></blockquote>")
		case "list":
			out.WriteString("<ul>")
			for line := range strings.SplitSeq(t, "\n") {
				if line = strings.TrimSpace(line); line != "" {
					out.WriteString("<li>" + inline(line) + "</li>")
				}
			}
			out.WriteString("</ul>")
		case "image":
			out.WriteString(`<figure><img src="` + safe(b.URL) + `" alt="` + safe(b.Alt) + `">`)
			if label := safe(b.Caption); label != "" {
				out.WriteString("<figcaption>" + label + "</figcaption>")
			}
			out.WriteString("</figure>")
		case "button":
			out.WriteString(`<p><a href="` + safe(b.URL) + `">` + safe(t) + "</a></p>")
		}
	}
	return out.String()
}
