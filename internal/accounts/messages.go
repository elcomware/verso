package accounts

import (
	_ "embed"
	"encoding/json"
	"mime"
	"strconv"
	"strings"
)

type language string

//go:embed messages.json
var messageCatalogue []byte

var messages = func() map[string]map[language]string {
	var entries map[string]map[language]string
	if err := json.Unmarshal(messageCatalogue, &entries); err != nil {
		panic(err)
	}
	return entries
}()

// Prefer the highest ranked supported language, keeping header order on ties.
func accountLanguage(header string) language {
	selected, best := language("en"), 0.0
	for _, choice := range strings.Split(header, ",") {
		tag, params, err := mime.ParseMediaType(choice)
		if err != nil {
			continue
		}
		base, _, _ := strings.Cut(tag, "-")
		if base != "fr" && base != "en" {
			continue
		}
		weight := 1.0
		if raw, ok := params["q"]; ok {
			weight, err = strconv.ParseFloat(raw, 64)
			if err != nil {
				continue
			}
		}
		if weight > best && weight <= 1 {
			selected, best = language(base), weight
		}
	}
	return selected
}

func (l language) text(code string) string {
	if message := messages[code][l]; message != "" {
		return message
	}
	return messages["account_error"][l]
}
