package generation

import (
	"regexp"
	"strings"
)

// Canonical Chatterbox Nano/Turbo added tokens, from the upstream tokenizer.
// The script retains the author's words and aliases; only the engine receives
// the matching native token. Plain TTS must not read stage directions aloud.
var expressionTag = regexp.MustCompile(`(?i)\[\s*([a-z][a-z -]{0,40})\s*\]`)
var expressionAliases = map[string]string{
	"advertisement": "advertisement", "angry": "angry", "chuckle": "chuckle", "clear throat": "clear throat", "cough": "cough",
	"crying": "crying", "dramatic": "dramatic", "fear": "fear", "gasp": "gasp", "groan": "groan",
	"happy": "happy", "laugh": "laugh", "narration": "narration", "sarcastic": "sarcastic", "shush": "shush",
	"sigh": "sigh", "sniff": "sniff", "surprised": "surprised", "whispering": "whispering",
	"sarcastically": "sarcastic", "giggle": "chuckle", "giggles": "chuckle", "giggling": "chuckle",
	"chuckles": "chuckle", "chuckling": "chuckle", "laughs": "laugh", "laughing": "laugh",
	"whisper": "whispering", "whispers": "whispering", "sighs": "sigh", "sighing": "sigh",
	"coughs": "cough", "coughing": "cough", "gasps": "gasp", "gasping": "gasp",
	"sniffs": "sniff", "sniffing": "sniff", "groans": "groan", "groaning": "groan",
	"surprise": "surprised", "angrily": "angry", "happily": "happy", "scared": "fear",
	"clears throat": "clear throat", "clears their throat": "clear throat",
}

// These common directions have no exact native Nano token. Refuse rather
// than speaking them aloud or falsely promising a particular emotion.
var unsupportedExpressions = map[string]bool{"sad": true, "sadly": true, "excited": true, "excitedly": true, "shout": true, "shouting": true, "yell": true, "yelling": true, "softly": true, "calm": true, "calmly": true, "reassuring": true}

func expressionKey(tag string) string {
	m := expressionTag.FindStringSubmatch(tag)
	if m == nil {
		return ""
	}
	return strings.Join(strings.Fields(strings.ToLower(m[1])), " ")
}
func prepareExpression(text string, supported bool) (string, error) {
	text = normalizeWaitDirections(text)
	blocked := false
	result := expressionTag.ReplaceAllStringFunc(text, func(tag string) string {
		key := expressionKey(tag)
		native, ok := expressionAliases[key]
		if !ok {
			if _, known := directionFor(key); known || unsupportedExpressions[key] {
				blocked = true
			}
			return tag
		}
		if !supported {
			blocked = true
			return tag
		}
		return "[" + native + "]"
	})
	if blocked {
		return "", refusal("expression")
	}
	return result, nil
}
