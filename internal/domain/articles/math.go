package articles

import (
	"html"
	"strings"
	"unicode"
	"unicode/utf8"
)

// DisplayMath follows frontend/src/features/articles/articleMath.ts. Input can only contribute escaped
// text to a fixed set of MathML tags. Invalid or too-deep formulae stay legible.
func DisplayMath(text string) string {
	p := formula{text}
	if group := p.group(0); group != "" && p.left == "" {
		return `<math display="block">` + group + "</math>"
	}
	return `<math display="block"><mtext>` + html.EscapeString(text) + "</mtext></math>"
}

type formula struct{ left string }

func (p *formula) take(token string) bool {
	rest, ok := strings.CutPrefix(p.left, token)
	p.left = rest
	return ok
}

func (p *formula) atom(depth int) string {
	if depth > 8 || p.left == "" {
		return ""
	}
	switch {
	case p.take("{"):
		row := p.group(depth + 1)
		if row == "" || !p.take("}") {
			return ""
		}
		return row
	case p.take(`\frac`):
		top, bottom := p.atom(depth+1), p.atom(depth+1)
		if top == "" || bottom == "" {
			return ""
		}
		return "<mfrac>" + top + bottom + "</mfrac>"
	case p.take(`\sqrt`):
		value := p.atom(depth + 1)
		if value == "" {
			return ""
		}
		return "<msqrt>" + value + "</msqrt>"
	}
	r, n := utf8.DecodeRuneInString(p.left)
	tag := "mo"
	switch {
	case r >= '0' && r <= '9':
		tag = "mn"
		for n < len(p.left) && p.left[n] >= '0' && p.left[n] <= '9' {
			n++
		}
	case unicode.IsLetter(r):
		tag = "mi"
	case unicode.IsSpace(r) || r == '\uFEFF':
		tag = "mtext"
	}
	token := p.left[:n]
	p.left = p.left[n:]
	return "<" + tag + ">" + html.EscapeString(token) + "</" + tag + ">"
}

func (p *formula) group(depth int) string {
	var out strings.Builder
	out.WriteString("<mrow>")
	for p.left != "" && p.left[0] != '}' {
		base := p.atom(depth)
		if base == "" {
			return ""
		}
		var sub, sup string
		for range 2 {
			if sup == "" && p.take("^") {
				sup = p.atom(depth + 1)
				if sup == "" {
					return ""
				}
			} else if sub == "" && p.take("_") {
				sub = p.atom(depth + 1)
				if sub == "" {
					return ""
				}
			} else {
				break
			}
		}
		switch {
		case sup != "" && sub != "":
			out.WriteString("<msubsup>" + base + sub + sup + "</msubsup>")
		case sup != "":
			out.WriteString("<msup>" + base + sup + "</msup>")
		case sub != "":
			out.WriteString("<msub>" + base + sub + "</msub>")
		default:
			out.WriteString(base)
		}
	}
	out.WriteString("</mrow>")
	return out.String()
}
