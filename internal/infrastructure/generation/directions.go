package generation

import (
	"sort"
	"strings"
)

// The editor's vocabulary is distinct from any model's control vocabulary.
// A provider adapter may offer only cues mapped to documented controls.
type direction struct {
	Group  string
	Kind   string
	Gemini string
	Qwen   string
	Wait   string
}

var directions = func() map[string]direction {
	m := map[string]direction{}
	add := func(group, kind, tags string, d direction) {
		d.Group = group
		d.Kind = kind
		for _, tag := range strings.Split(tags, "|") {
			m[tag] = d
		}
	}
	event := func(tags, token string) { add("reaction", "event", tags, direction{Gemini: token}) }
	event("giggles|giggle|giggling", "giggle")
	event("chuckles|chuckle|chuckling", "chuckle")
	event("laughs|laugh|laughing", "laugh")
	event("snickers", "snicker")
	event("cackles", "cackle")
	event("sighs|sigh|sighing", "sigh")
	event("gasps|gasp|gasping", "gasp")
	event("exhales", "exhales")
	event("pants", "pant")
	event("yawns", "yawn")
	event("sobs", "sob")
	event("cries|crying", "cry")
	event("whimpers", "whimper")
	event("groans|groan|groaning", "groan")
	event("moans", "moan")
	event("clears throat|clear throat|clears their throat", "throat-clearing")
	event("coughs|cough|coughing", "cough")
	event("tsks", "tsk")
	// A similar sound is not necessarily the same requested performance.
	event("shush", "")
	event("laughs softly|wheezes|sighs heavily|inhales sharply|sniffs|sniff|sniffing|gulps|swallows|scoffs|hums|smacks lips", "")
	style := func(group, tags, description string) {
		add(group, "style", tags, direction{Gemini: description, Qwen: description})
	}
	style("projection", "whispers|whisper|whispering", "whispering")
	for _, tag := range strings.Fields("murmurs mumbles softly quietly shouts yells screams bellows loudly booming") {
		style("projection", tag, tag)
	}
	style("projection", "under breath", "speaking under the breath")
	for _, tag := range strings.Fields("happily excitedly cheerfully warmly fondly enthusiastically playfully sadly angrily furiously bitterly grumpily coldly fearfully nervously panicked tearfully desperately pleadingly solemnly dramatically ominously") {
		style("emotion", tag, tag)
	}
	style("emotion", "happy", "happily")
	style("emotion", "angry", "angrily")
	style("emotion", "fear|scared", "fearfully")
	style("emotion", "dramatic", "dramatically")
	style("emotion", "surprised|surprise", "surprised")
	style("emotion", "sad", "sadly")
	style("emotion", "excited", "excitedly")
	style("emotion", "calm|calmly", "calmly")
	style("emotion", "reassuring", "reassuring")
	style("delivery", "sarcastically|sarcastic", "sarcastic")
	for _, tag := range strings.Fields("ironically dryly deadpan teasingly smugly mockingly hesitantly uncertainly curiously thoughtfully skeptically confused seriously firmly urgently commandingly sternly matter-of-factly") {
		style("delivery", tag, tag)
	}
	style("delivery", "narration", "neutral narration")
	style("delivery", "advertisement", "professional advertisement voice")
	for _, tag := range strings.Fields("rushed frantically deliberately drawls stammers stutters") {
		style("pacing", tag, tag)
	}
	style("pacing", "quickly", "speaking rapidly")
	style("pacing", "slowly", "speaking slowly")
	style("pacing", "trails off", "trailing off at the end")
	add("pacing", "wait", "pause", direction{Wait: "1s"})
	add("pacing", "wait", "short pause", direction{Wait: "0.4s"})
	add("pacing", "wait", "long pause", direction{Wait: "1.2s"})
	add("pacing", "wait", "beat", direction{Wait: "0.25s"})
	return m
}()

func directionFor(key string) (direction, bool) { d, ok := directions[key]; return d, ok }

func normalizeWaitDirections(text string) string {
	return expressionTag.ReplaceAllStringFunc(text, func(tag string) string {
		if d, ok := directionFor(expressionKey(tag)); ok && d.Wait != "" {
			return "[pause " + d.Wait + "]"
		}
		return tag
	})
}

type directionOption struct {
	Tag       string   `json:"tag"`
	Group     string   `json:"group"`
	Kind      string   `json:"kind"`
	Supported []string `json:"supported"`
}

func directionOptions() []directionOption {
	out := make([]directionOption, 0, len(directions))
	for tag, d := range directions {
		modes := []string{}
		if d.Wait != "" {
			modes = append(modes, "all")
		}
		if d.Gemini != "" {
			modes = append(modes, "gemini")
		}
		if d.Wait == "" {
			modes = append(modes, "fish")
		}
		if d.Qwen != "" {
			modes = append(modes, "qwen")
		}
		if _, ok := expressionAliases[tag]; ok {
			modes = append(modes, "chatterbox")
		}
		out = append(out, directionOption{tag, d.Group, d.Kind, modes})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Tag < out[j].Tag })
	return out
}

type directedTurn struct{ Text, Style string }

// The transcript stays verbatim apart from converting supported vocal events
// into native tags. Directions never become words spoken by the model.
// A turn-level style applies until the next delivery direction or explicit
// timing boundary. Consecutive styles before words are combined.
func speechTurns(text, mode string) ([]directedTurn, error) {
	if mode == "fish" {
		for _, tag := range expressionTag.FindAllString(text, -1) {
			if d, ok := directionFor(expressionKey(tag)); !ok || d.Wait != "" {
				return nil, refusal("expression")
			}
		}
		if strings.TrimSpace(text) == "" {
			return nil, invalid
		}
		return []directedTurn{{Text: text}}, nil
	}
	var out []directedTurn
	var part strings.Builder
	style := ""
	flush := func() {
		if v := strings.TrimSpace(part.String()); v != "" {
			out = append(out, directedTurn{v, style})
		}
		part.Reset()
	}
	last := 0
	for _, span := range expressionTag.FindAllStringIndex(text, -1) {
		part.WriteString(text[last:span[0]])
		tag := text[span[0]:span[1]]
		last = span[1]
		key := expressionKey(tag)
		cue, ok := directionFor(key)
		if !ok {
			return nil, refusal("expression")
		}
		value := cue.Gemini
		if mode == "qwen" {
			value = cue.Qwen
		}
		if (mode != "qwen" && mode != "gemini") || value == "" {
			return nil, refusal("expression")
		}
		if cue.Kind == "event" {
			part.WriteString("<" + value + ">")
		} else if cue.Kind == "style" {
			had := strings.TrimSpace(part.String()) != ""
			if had {
				flush()
				style = value
			} else if style != "" && key != "narration" {
				style += ", " + value
			} else {
				style = value
			}
		} else {
			return nil, refusal("expression")
		}
	}
	part.WriteString(text[last:])
	flush()
	if len(out) == 0 || len(out) > 32 {
		return nil, refusal("expressionLength")
	}
	return out, nil
}

// Validate every passage before invoking a provider or spending any quota.
func validateDirectedScript(text string, p pacing, mode string) error {
	items, err := passages(text, p)
	if err != nil {
		return err
	}
	count := 0
	for _, item := range items {
		if item.Text == "" {
			continue
		}
		if item.Speed != 1 {
			return refusal("voiceSpeed")
		}
		turns, err := speechTurns(item.Text, mode)
		if err != nil {
			return err
		}
		count += len(turns)
		if count > 32 {
			return refusal("expressionLength")
		}
		if mode == "qwen" {
			for _, turn := range turns {
				if len([]rune(turn.Text)) > 420 {
					return refusal("expressionLength")
				}
			}
		}
	}
	if count == 0 {
		return invalid
	}
	return nil
}
