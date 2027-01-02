package generation

import (
	"context"
	"encoding/binary"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
)

// How long a voice waits, in milliseconds. Zero keeps the voice's own timing.
type pacing struct {
	Comma    int     `json:"comma"`
	Sentence int     `json:"sentence"`
	Line     int     `json:"line"`
	Speed    float64 `json:"speed"`
	// How to say names and unusual words, spelled the way they sound.
	Say []saying `json:"say"`
}
type saying struct {
	Word string `json:"word"`
	As   string `json:"as"`
}

const longestPause = 2 * time.Minute

func (p pacing) valid() bool {
	for _, ms := range []int{p.Comma, p.Sentence, p.Line} {
		if ms < 0 || ms > 10000 {
			return false
		}
	}
	if len(p.Say) > 100 {
		return false
	}
	for _, s := range p.Say {
		if strings.TrimSpace(s.Word) == "" || strings.TrimSpace(s.As) == "" || len([]rune(s.Word)) > 60 || len([]rune(s.As)) > 80 {
			return false
		}
	}
	return p.Speed == 0 || p.Speed >= 0.7 && p.Speed <= 1.2
}
func (p pacing) speed() float64 {
	if p.Speed == 0 {
		return 1
	}
	return p.Speed
}

// One stretch of speech, or a wait when Text is empty.
type passage struct {
	Text  string
	Wait  time.Duration
	Speed float64
	auto  bool
}

// [pause], [pause 0.5s], [pause for 0.5 mins], [break 800ms], [pause 2 secondes]
var pauseTag = regexp.MustCompile(`(?i)\[\s*(?:pause|break|stop)\b([^\]\n]*)\]`)
var pauseLength = regexp.MustCompile(`(?i)^(?:\s*(?:for|of|de|pendant|:|=))?\s*(\d{1,6}(?:[.,]\d{1,3})?)\s*(ms|milliseconds?|millisecondes?|s|secs?|seconds?|secondes?|m|mins?|minutes?)?\.?\s*$`)

func tagLength(text string) (time.Duration, bool) {
	if strings.TrimSpace(text) == "" {
		return time.Second, true
	}
	m := pauseLength.FindStringSubmatch(text)
	if m == nil {
		return 0, false
	}
	n, err := strconv.ParseFloat(strings.Replace(m[1], ",", ".", 1), 64)
	if err != nil {
		return 0, false
	}
	unit := float64(time.Second)
	switch u := strings.ToLower(m[2]); {
	case u == "ms" || strings.HasPrefix(u, "milli"):
		unit = float64(time.Millisecond)
	case strings.HasPrefix(u, "m"):
		unit = float64(time.Minute)
	}
	wait := time.Duration(n * unit)
	return wait, wait <= longestPause
}

var shortened = map[string]bool{}

func init() {
	for _, w := range strings.Fields("mr mrs ms dr prof st jr sr vs etc e.g i.e no fig approx m mm mme mlle p ex cf env") {
		shortened[w] = true
	}
}

// [speed 80%], [speed 0.8] or [speed normal] applies from there on.
var speedTag = regexp.MustCompile(`(?i)\[\s*(?:speed|vitesse)\b([^\]\n]*)\]`)
var speedValue = regexp.MustCompile(`^(\d{1,3}(?:[.,]\d{1,2})?)\s*(%?)$`)
var markTag = regexp.MustCompile(pauseTag.String() + "|" + speedTag.String())

// [Nguyen = win] is spoken as "win".
var sayTag = regexp.MustCompile(`\[([^\[\]=\n]{1,60})=([^\[\]=\n]{1,80})\]`)

func tagSpeed(text string, usual float64) (float64, bool) {
	text = strings.ToLower(strings.Trim(text, " :="))
	if text == "normal" || text == "normale" {
		return usual, true
	}
	m := speedValue.FindStringSubmatch(text)
	if m == nil {
		return 0, false
	}
	n, err := strconv.ParseFloat(strings.Replace(m[1], ",", ".", 1), 64)
	if m[2] == "%" {
		n /= 100
	}
	return n, err == nil && n >= 0.7 && n <= 1.2
}

// Split a script where a wait was asked for. Text between waits stays whole,
// so the voice keeps its intonation.
func passages(text string, p pacing) ([]passage, error) {
	text = sayTag.ReplaceAllStringFunc(text, func(tag string) string {
		if markTag.MatchString(tag) {
			return tag
		}
		return strings.TrimSpace(sayTag.FindStringSubmatch(tag)[2])
	})
	var out []passage
	last, speed := 0, p.speed()
	add := func(piece string) {
		for _, part := range punctuated(piece, p) {
			part.Speed = speed
			part.Text = pronounce(part.Text, p.Say)
			out = append(out, part)
		}
	}
	for _, at := range markTag.FindAllStringSubmatchIndex(text, -1) {
		add(text[last:at[0]])
		last = at[1]
		n := len(out)
		if at[2] < 0 {
			next, ok := tagSpeed(text[at[4]:at[5]], p.speed())
			if !ok {
				return nil, refusal("speed")
			}
			// Leave the short gap a speaker makes between two phrases.
			if next != speed && n > 0 && out[n-1].Text != "" {
				gap := 90 * time.Millisecond
				if strings.ContainsAny(out[n-1].Text[len(out[n-1].Text)-1:], ".!?") {
					gap = 350 * time.Millisecond
				}
				out = append(out, passage{Wait: gap, auto: true})
			}
			speed = next
			continue
		}
		wait, ok := tagLength(text[at[2]:at[3]])
		if !ok {
			return nil, refusal("pause")
		}
		// A typed pause replaces the automatic one beside it.
		if n > 0 && out[n-1].auto {
			out = out[:n-1]
		}
		out = append(out, passage{Wait: wait})
	}
	add(text[last:])
	if n := len(out); n > 0 && out[n-1].auto {
		out = out[:n-1] // No automatic wait after the last word.
	}
	return out, nil
}

// Replace whole words from the pronunciation list, longest first.
func pronounce(text string, list []saying) string {
	if text == "" || len(list) == 0 {
		return text
	}
	var out strings.Builder
	prev := 0
	for _, span := range expressionTag.FindAllStringIndex(text, -1) {
		tag := text[span[0]:span[1]]
		key := expressionKey(tag)
		_, native := expressionAliases[key]
		_, known := directionFor(key)
		if !native && !known {
			continue
		}
		out.WriteString(pronounceWords(text[prev:span[0]], list))
		out.WriteString(tag)
		prev = span[1]
	}
	out.WriteString(pronounceWords(text[prev:], list))
	return out.String()
}
func pronounceWords(text string, list []saying) string {
	if text == "" || len(list) == 0 {
		return text
	}
	list = slices.Clone(list)
	slices.SortStableFunc(list, func(a, b saying) int { return len(b.Word) - len(a.Word) })
	inside := func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }
	words := make([][]rune, len(list))
	for i := range list {
		words[i] = []rune(strings.TrimSpace(list[i].Word))
	}
	runes := []rune(text)
	var out strings.Builder
next:
	for i := 0; i < len(runes); {
		for n, word := range words {
			end := i + len(word)
			if len(word) > 0 && end <= len(runes) && (i == 0 || !inside(runes[i-1])) && (end == len(runes) || !inside(runes[end])) && strings.EqualFold(string(runes[i:end]), string(word)) {
				out.WriteString(strings.TrimSpace(list[n].As))
				i = end
				continue next
			}
		}
		out.WriteRune(runes[i])
		i++
	}
	return out.String()
}

func punctuated(text string, p pacing) (out []passage) {
	runes := []rune(text)
	start := 0
	cut := func(end int, ms int) {
		piece := strings.Join(strings.Fields(string(runes[start:end])), " ")
		start = end
		if strings.IndexFunc(piece, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }) >= 0 {
			out = append(out, passage{Text: piece})
		} else if len(out) == 0 {
			return
		}
		if ms == 0 {
			return
		}
		wait := time.Duration(ms) * time.Millisecond
		if n := len(out); n > 0 && out[n-1].Text == "" {
			out[n-1].Wait = max(out[n-1].Wait, wait)
		} else {
			out = append(out, passage{Wait: wait, auto: true})
		}
	}
	for i := 0; i < len(runes); i++ {
		r := runes[i]
		if r == '\n' {
			if p.Line > 0 {
				cut(i, p.Line)
			}
			continue
		}
		sentence, comma := strings.ContainsRune(".!?…", r), strings.ContainsRune(",;:", r)
		if !sentence && !comma {
			continue
		}
		end := i + 1
		for end < len(runes) && strings.ContainsRune(".!?…,;:\"'”’»)", runes[end]) {
			end++
		}
		// French puts a space before the closing mark: « Bonjour. »
		if end+1 < len(runes) && unicode.IsSpace(runes[end]) && runes[end] != '\n' && runes[end+1] == '»' {
			end += 2
		}
		if end < len(runes) && !unicode.IsSpace(runes[end]) || r == '.' && end == i+1 && abbreviation(runes[:i]) {
			i = end - 1
			continue
		}
		if sentence && p.Sentence > 0 {
			cut(end, p.Sentence)
		} else if comma && p.Comma > 0 {
			cut(end, p.Comma)
		}
		i = end - 1
	}
	cut(len(runes), 0)
	return
}
func abbreviation(before []rune) bool {
	i := len(before)
	for i > 0 && (unicode.IsLetter(before[i-1]) || before[i-1] == '.') {
		i--
	}
	word := string(before[i:])
	return shortened[strings.ToLower(word)] || len([]rune(word)) == 1 && unicode.IsUpper(before[i])
}

// One request to a voice. Joined asks for plain samples, to add waits around.
type line struct {
	Text, Before, After string
	Speed               float64
	Joined              bool
}
type sayer func(context.Context, line) (result, error)

// Speak each passage and join them with exact waits.
func narrate(ctx context.Context, text string, p pacing, say sayer) (result, error) {
	list, err := passages(text, p)
	if err != nil {
		return result{}, err
	}
	if len(list) == 1 && list[0].Text != "" {
		return say(ctx, line{Text: list[0].Text, Speed: list[0].Speed})
	}
	spoken := 0
	for _, part := range list {
		if part.Text != "" {
			spoken++
		}
	}
	if spoken == 0 {
		return result{}, invalid
	}
	var sound []byte
	rate := 0
	waiting := time.Duration(0)
	silence := func(d time.Duration) error {
		size := int(int64(d) * int64(rate) / int64(time.Second) * 2)
		if len(sound)+size+44 > maxBytes {
			return refusal("long")
		}
		sound = append(sound, make([]byte, size)...)
		return nil
	}
	for i, part := range list {
		if part.Text == "" {
			waiting += part.Wait
			continue
		}
		before, after := "", ""
		for j := i - 1; j >= 0 && before == ""; j-- {
			before = list[j].Text
		}
		for j := i + 1; j < len(list) && after == ""; j++ {
			after = list[j].Text
		}
		answer, err := say(ctx, line{part.Text, before, after, part.Speed, true})
		if err != nil {
			return result{}, err
		}
		pcm, hz, ok := samples(answer.Data)
		if !ok || rate != 0 && hz != rate {
			return result{}, invalid
		}
		rate = hz
		if err = silence(waiting); err != nil {
			return result{}, err
		}
		waiting = 0
		pcm = trimmed(pcm, rate)
		if len(sound)+len(pcm)+44 > maxBytes {
			return result{}, refusal("long")
		}
		sound = append(sound, pcm...)
	}
	if err = silence(waiting); err != nil {
		return result{}, err
	}
	return validate("voice", wave(sound, rate))
}

func wave(pcm []byte, rate int) []byte {
	head := make([]byte, 0, 44+len(pcm))
	head = append(head, "RIFF"...)
	head = binary.LittleEndian.AppendUint32(head, uint32(36+len(pcm)))
	head = append(head, "WAVEfmt "...)
	head = binary.LittleEndian.AppendUint32(head, 16)
	head = binary.LittleEndian.AppendUint16(head, 1)
	head = binary.LittleEndian.AppendUint16(head, 1)
	head = binary.LittleEndian.AppendUint32(head, uint32(rate))
	head = binary.LittleEndian.AppendUint32(head, uint32(rate*2))
	head = binary.LittleEndian.AppendUint16(head, 2)
	head = binary.LittleEndian.AppendUint16(head, 16)
	head = append(head, "data"...)
	head = binary.LittleEndian.AppendUint32(head, uint32(len(pcm)))
	return append(head, pcm...)
}

// The mono 16-bit samples of a WAV file.
func samples(raw []byte) (pcm []byte, rate int, ok bool) {
	if len(raw) < 12 || string(raw[:4]) != "RIFF" || string(raw[8:12]) != "WAVE" {
		return nil, 0, false
	}
	for raw = raw[12:]; len(raw) >= 8; {
		name, size := string(raw[:4]), int(binary.LittleEndian.Uint32(raw[4:8]))
		raw = raw[8:]
		size = min(size, len(raw))
		switch name {
		case "fmt ":
			if size < 16 || binary.LittleEndian.Uint16(raw) != 1 || binary.LittleEndian.Uint16(raw[2:]) != 1 || binary.LittleEndian.Uint16(raw[14:]) != 16 {
				return nil, 0, false
			}
			rate = int(binary.LittleEndian.Uint32(raw[4:]))
		case "data":
			return raw[:size&^1], rate, rate >= 8000 && rate <= 192000
		}
		raw = raw[min(size+size&1, len(raw)):]
	}
	return nil, 0, false
}

// Remove the voice's own silence at both ends, so a wait lasts what was asked.
func trimmed(pcm []byte, rate int) []byte {
	quiet := func(i int) bool {
		v := int16(binary.LittleEndian.Uint16(pcm[i:]))
		return v > -160 && v < 160
	}
	from, to := 0, len(pcm)
	for from < to && quiet(from) {
		from += 2
	}
	for to > from && quiet(to-2) {
		to -= 2
	}
	margin := rate / 50 * 2 // 20 ms keeps soft consonants.
	return pcm[max(0, from-margin):min(len(pcm), to+margin)]
}
