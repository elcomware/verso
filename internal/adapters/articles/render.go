package articles

import (
	"html"
	"strconv"
	"strings"
	"unicode"

	"github.com/elcomware/verso/internal/domain/articles"
)

// All style tokens are selected from known values or validated numeric ranges.
// Never accept a CSS declaration, HTML fragment or local image URL as markup.
func styleAttr(styles []string) string {
	if len(styles) == 0 {
		return ""
	}
	return ` style="` + html.EscapeString(strings.Join(styles, ";")) + `"`
}

func blockStyles(b articles.Block) []string {
	var styles []string
	if b.Align != "" {
		styles = append(styles, "text-align:"+b.Align)
	}
	switch b.Font {
	case "sans":
		styles = append(styles, "font-family:Arial,sans-serif")
	case "serif":
		styles = append(styles, "font-family:Georgia,serif")
	case "mono":
		styles = append(styles, "font-family:monospace")
	}
	if b.Size != nil {
		styles = append(styles, "font-size:"+strconv.Itoa(*b.Size)+"px")
	}
	if b.Leading != nil {
		styles = append(styles, "line-height:"+strconv.Itoa(*b.Leading)+"%")
	}
	return styles
}

func literal(text string) string {
	return strings.ReplaceAll(html.EscapeString(text), "\n", "<br>")
}

func markup(r articles.Run, text string) string {
	value := literal(text)
	switch r.Script {
	case "super":
		value = "<sup>" + value + "</sup>"
	case "sub":
		value = "<sub>" + value + "</sub>"
	}
	if r.Strike {
		value = "<s>" + value + "</s>"
	}
	if r.Underline {
		value = "<u>" + value + "</u>"
	}
	if r.Italic {
		value = "<em>" + value + "</em>"
	}
	if r.Bold {
		value = "<strong>" + value + "</strong>"
	}
	var styles []string
	if r.Ink != "" {
		styles = append(styles, "color:"+r.Ink)
	}
	if r.Highlight != "" {
		styles = append(styles, "background-color:"+r.Highlight)
	}
	if r.Scale != nil {
		styles = append(styles, "font-size:"+strconv.Itoa(*r.Scale)+"%")
	}
	if len(styles) > 0 {
		value = "<span" + styleAttr(styles) + ">" + value + "</span>"
	}
	if r.Href != "" {
		value = `<a href="` + html.EscapeString(strings.TrimSpace(r.Href)) + `">` + value + "</a>"
	}
	return value
}

// Render one range (one list item or a whole paragraph) in the original
// coordinates. Runs spanning list items are clipped and reopened on each line.
func writeText(b articles.Block, out *strings.Builder) {
	list := b.Kind == "list" || b.Kind == "ordered"
	var bounds []int
	if len(b.Runs) > 0 {
		bounds = articles.TextOffsets(b.Text)
	}
	next := 0
	write := func(from, to int) {
		if len(b.Runs) == 0 && !b.Rich {
			out.WriteString(inline(b.Text[from:to]))
			return
		}
		for next < len(b.Runs) {
			r := b.Runs[next]
			left, right := bounds[r.From], bounds[r.To]
			if left >= to {
				break
			}
			if right > from {
				begin, end := max(left, from), min(right, to)
				out.WriteString(literal(b.Text[from:begin]))
				out.WriteString(markup(r, b.Text[begin:end]))
				from = end
			}
			if right > to {
				break
			}
			next++
		}
		out.WriteString(literal(b.Text[from:to]))
	}
	if !list {
		write(len(b.Text)-len(strings.TrimLeftFunc(b.Text, unicode.IsSpace)), len(strings.TrimRightFunc(b.Text, unicode.IsSpace)))
		return
	}
	start := 0
	for line := range strings.SplitSeq(b.Text, "\n") {
		if trimmed := strings.TrimSpace(line); trimmed != "" {
			end := start + len(strings.TrimRightFunc(line, unicode.IsSpace))
			out.WriteString("<li>")
			write(end-len(trimmed), end)
			out.WriteString("</li>")
			if out.Len() > maxHTML {
				return
			}
		}
		start += len(line) + 1
	}
}

func writeTable(b articles.Block, out *strings.Builder) {
	out.WriteString("<table" + styleAttr(blockStyles(b)) + "><thead>")
	for i, row := range b.Cells {
		if i == 1 {
			out.WriteString("</thead><tbody>")
		}
		out.WriteString("<tr>")
		for _, cell := range row {
			if i == 0 {
				out.WriteString(`<th scope="col">` + literal(cell) + "</th>")
			} else {
				out.WriteString("<td>" + literal(cell) + "</td>")
			}
		}
		out.WriteString("</tr>")
	}
	if len(b.Cells) == 1 {
		out.WriteString("</thead><tbody>")
	}
	out.WriteString("</tbody></table>")
}

func media(b articles.Block) string {
	link := html.EscapeString(strings.TrimSpace(b.URL))
	label := html.EscapeString(strings.TrimSpace(b.Alt))
	caption := html.EscapeString(strings.TrimSpace(b.Caption))
	figure := blockStyles(b)
	var image, legend []string
	switch b.Placement {
	case "left":
		figure = append(figure, "float:left", "width:42%", "margin:0 1.5em 1em 0")
	case "right":
		figure = append(figure, "float:right", "width:42%", "margin:0 0 1em 1.5em")
	case "behind":
		figure = append(figure, "position:relative", "margin:1em 0")
		legend = []string{"position:absolute", "bottom:0", "left:0", "right:0", "color:white", "background:#142622d9", "padding:1em"}
	case "front":
		figure = append(figure, "text-align:center", "width:70%", "margin:1em auto")
	}
	if b.Placement != "" {
		image = []string{"width:100%", "height:auto"}
	}
	body := `<img src="` + link + `" alt="` + label + `"` + styleAttr(image) + ">"
	if b.Kind == "audio" || b.Kind == "video" {
		body = "<" + b.Kind + ` controls preload="none" src="` + link + `" aria-label="` + label + `">` + label + "</" + b.Kind + ">"
	}
	if caption != "" {
		body += "<figcaption" + styleAttr(legend) + ">" + caption + "</figcaption>"
	}
	transcript := ""
	if (b.Kind == "audio" || b.Kind == "video") && strings.TrimSpace(b.Transcript) != "" {
		transcript = `<div class="media-transcript" style="white-space:pre-wrap">` + html.EscapeString(strings.TrimSpace(b.Transcript)) + "</div>"
	}
	return "<figure" + styleAttr(figure) + ">" + body + "</figure>" + transcript
}

func writeBlock(b articles.Block, out *strings.Builder) {
	styles := blockStyles(b)
	attr := styleAttr(styles)
	var open, close string
	switch b.Kind {
	case "divider":
		out.WriteString("<hr>")
		return
	case "pagebreak":
		out.WriteString(`<hr style="break-after:page">`)
		return
	case "equation":
		out.WriteString(articles.DisplayMath(strings.TrimSpace(b.Text)))
		return
	case "table":
		writeTable(b, out)
		return
	case "button":
		out.WriteString(`<p><a href="` + html.EscapeString(strings.TrimSpace(b.URL)) + `">` + html.EscapeString(strings.TrimSpace(b.Text)) + "</a></p>")
		return
	case "image", "video", "audio":
		out.WriteString(media(b))
		return
	case "paragraph":
		open, close = "<p"+attr+">", "</p>"
	case "h2", "h3":
		open, close = "<"+b.Kind+attr+">", "</"+b.Kind+">"
	case "list":
		open, close = "<ul"+attr+">", "</ul>"
	case "ordered":
		open, close = "<ol"+attr+">", "</ol>"
	case "quote":
		open, close = "<blockquote"+attr+"><p>", "</p></blockquote>"
	case "callout":
		tone := b.Tone
		if tone == "" {
			tone = "info"
		}
		tint := map[string]string{
			"note":    "background-color:#f1eeff;border-left:4px solid #6b51b0",
			"warning": "background-color:#fff4db;border-left:4px solid #945207",
			"success": "background-color:#e6f5ee;border-left:4px solid #137652",
			"info":    "background-color:#ecf4ff;border-left:4px solid #2965aa",
		}
		open = `<aside data-tone="` + tone + `"` + styleAttr(append(styles, tint[tone], "padding:1em")) + "><p>"
		close = "</p></aside>"
	}
	out.WriteString(open)
	writeText(b, out)
	out.WriteString(close)
}

// Limit the expanded payload too. A long link crossing many list items can
// generate far more HTML than its compact text and one formatting run.
const maxHTML = 8 << 20

func render(blocks []articles.Block) string {
	var out strings.Builder
	for i, b := range blocks {
		if i > 0 {
			out.WriteByte('\n')
		}
		writeBlock(b, &out)
		if out.Len() > maxHTML {
			return ""
		}
	}
	return out.String()
}
