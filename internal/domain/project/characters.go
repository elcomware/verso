package project

import (
	"encoding/json"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

// A scene stores its own snapshot of each performer. Removing or changing
// a saved character does not affect scenes already on the timeline.
type Look struct {
	Profile    string `json:"profile,omitempty"`
	FacialHair string `json:"facialHair,omitempty"`
	Finish     string `json:"finish,omitempty"`
	Accessory  string `json:"accessory,omitempty"`
	Edition    string `json:"edition,omitempty"`
	Earrings   string `json:"earrings,omitempty"`
	Name       string `json:"name"`
	Hair       string `json:"hair"`
	HairColor  string `json:"hairColor"`
	Eyes       string `json:"eyes"`
	Brows      string `json:"brows"`
	Nose       string `json:"nose"`
	Mouth      string `json:"mouth"`
	Top        string `json:"top"`
	Bottom     string `json:"bottom"`
	Shoes      string `json:"shoes"`
}

type Character struct {
	Look   Look   `json:"look"`
	Skin   string `json:"skin"`
	Outfit string `json:"outfit"`
	Model  string `json:"model"`
}

type Characters []Character

func (l Look) fits(model string) bool {
	return l.Edition == "" || l.Edition == "ada" && model == "maya" || l.Edition == "eli" && model == "leo"
}

func (l Look) valid() bool {
	if l.Finish != "" {
		if !slices.Contains([]string{"", "soft", "defined"}, l.Profile) || !slices.Contains([]string{"", "smooth", "stubble"}, l.FacialHair) {
			return false
		}
		if l.Edition != "" || l.Finish != "ink" && l.Finish != "portrait" || !slices.Contains([]string{"", "none", "hoops", "glasses"}, l.Accessory) {
			return false
		}
	} else if l.Profile != "" || l.FacialHair != "" || l.Accessory != "" || (l.Edition != "" && l.Edition != "ada" && l.Edition != "eli") {
		return false
	}
	if (l.Finish != "" || l.Edition != "") && (l.Earrings != "" || l.Hair != "crop" && l.Hair != "curls" ||
		l.Top == "dress" || l.Bottom == "shorts" || l.Shoes == "flats") {
		return false
	}
	name := l.Name
	return (l.Earrings == "" || l.Earrings == "gold") && name != "" && utf8.ValidString(name) && utf8.RuneCountInString(name) <= 42 &&
		strings.TrimSpace(name) == name && !strings.HasPrefix(name, "\uFEFF") && !strings.HasSuffix(name, "\uFEFF") &&
		strings.IndexFunc(name, unicode.IsControl) < 0 &&
		slices.Contains([]string{"bun", "crop", "curls", "bob", "shaved"}, l.Hair) &&
		slices.Contains([]string{"ink", "chestnut", "honey", "silver"}, l.HairColor) &&
		slices.Contains([]string{"round", "almond", "wide"}, l.Eyes) &&
		slices.Contains([]string{"soft", "arched", "straight"}, l.Brows) &&
		slices.Contains([]string{"button", "long", "broad"}, l.Nose) &&
		slices.Contains([]string{"smile", "teeth", "calm"}, l.Mouth) &&
		slices.Contains([]string{"shirt", "hoodie", "dress"}, l.Top) &&
		slices.Contains([]string{"jeans", "slacks", "shorts"}, l.Bottom) &&
		slices.Contains([]string{"trainers", "flats", "boots"}, l.Shoes)
}

func (c Character) valid() bool {
	return c.Look.valid() && c.Look.fits(c.Model) && (c.Model == "maya" || c.Model == "leo") &&
		slices.Contains([]string{"deep", "warm", "light"}, c.Skin) &&
		slices.Contains([]string{"teal", "coral", "gold", "navy"}, c.Outfit)
}

func (list Characters) valid() bool {
	if len(list) > 48 {
		return false
	}
	seen := make(map[string]bool, len(list))
	for _, c := range list {
		if !c.valid() {
			return false
		}
		key := strings.ToLower(c.Look.Name)
		if seen[key] {
			return false
		}
		seen[key] = true
	}
	return true
}

// Go's default JSON decoder accepts case variants and drops unknown keys.
// Require the same complete, exact field names as the portable editor.
func characterFields(data []byte, expected map[string]any) bool {
	var fields map[string]json.RawMessage
	if json.Unmarshal(data, &fields) != nil || len(fields) != len(expected) {
		return false
	}
	for key, dest := range expected {
		if json.Unmarshal(fields[key], dest) != nil {
			return false
		}
	}
	return true
}

func (l *Look) UnmarshalJSON(data []byte) error {
	var next Look
	var raw map[string]json.RawMessage
	if json.Unmarshal(data, &raw) != nil {
		return ErrInvalid
	}
	required := map[string]any{
		"name": &next.Name, "hair": &next.Hair, "hairColor": &next.HairColor,
		"eyes": &next.Eyes, "brows": &next.Brows, "nose": &next.Nose, "mouth": &next.Mouth,
		"top": &next.Top, "bottom": &next.Bottom, "shoes": &next.Shoes,
	}
	if _, ok := raw["earrings"]; ok {
		required["earrings"] = &next.Earrings
		if json.Unmarshal(raw["earrings"], &next.Earrings) != nil || next.Earrings != "gold" {
			return ErrInvalid
		}
	}
	for field, dest := range map[string]*string{"finish": &next.Finish, "accessory": &next.Accessory, "profile": &next.Profile, "facialHair": &next.FacialHair} {
		if value, ok := raw[field]; ok {
			required[field] = dest
			if json.Unmarshal(value, dest) != nil || *dest == "" {
				return ErrInvalid
			}
		}
	}
	if value, ok := raw["edition"]; ok {
		required["edition"] = &next.Edition
		if json.Unmarshal(value, &next.Edition) != nil || next.Edition == "" {
			return ErrInvalid
		}
	}
	if !characterFields(data, required) || !next.valid() {
		return ErrInvalid
	}
	*l = next
	return nil
}

func (c *Character) UnmarshalJSON(data []byte) error {
	var next Character
	if !characterFields(data, map[string]any{
		"look": &next.Look, "skin": &next.Skin, "outfit": &next.Outfit, "model": &next.Model,
	}) || !next.valid() {
		return ErrInvalid
	}
	*c = next
	return nil
}

func (list *Characters) UnmarshalJSON(data []byte) error {
	var next []Character
	if json.Unmarshal(data, &next) != nil || next == nil || !Characters(next).valid() {
		return ErrInvalid
	}
	*list = next
	return nil
}
