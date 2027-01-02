package drive

import (
	"bytes"
	"context"
	"fmt"
	"strings"
	"testing"
)

func bundledDraft(doc []byte, tracks, clips, parts string) []byte {
	return fmt.Appendf(nil, `{"project":%s,"media":{"version":1,"clips":[%s],"tracks":[%s]},"parts":{%s}}`, doc, clips, tracks, parts)
}

func trackRow(slot, sum string, size int) string {
	return fmt.Sprintf(`{"slot":"%s","digest":"%s","type":"audio/wav","size":%d,"name":"Voice.wav","mix":{"approved":true,"gain":0.25,"muted":true,"start":1,"trimStart":0.2,"trimEnd":0.4,"fadeIn":0.5,"fadeOut":1}}`, slot, sum, size)
}

func TestCompleteDriveRoundTrip(t *testing.T) {
	ctx := context.Background()
	s := newFixture(t)
	source := s.client("sub", "account", "org", "Studio")
	folder, err := source.CreateFolder(ctx, "", "Media")
	check(t, err)
	parts := []string{}
	originals := map[string][]byte{}
	attach := func(data string) string {
		frame := []byte(partHeader + data)
		sum := digest([]byte(data))
		row, err := source.Upload(ctx, folder.ID, digest(frame), partMIME, frame)
		check(t, err)
		if row.Mime != partMIME || row.Digest != digest(frame) {
			t.Fatal("inconsistent part upload")
		}
		originals[row.ID] = frame
		parts = append(parts, fmt.Sprintf(`"%s":["%s"]`, sum, row.Digest))
		return sum
	}
	// Two separate cuts reference one original. All 12 slots have their own
	// controls and the last slot deliberately reuses an existing recording.
	timing := `"timing":{"fps":60,"effect":"Zoom","phase":"In","ease":"Ease in","seconds":1,"scale":110,"brightness":100,"contrast":100,"saturation":100,"speed":1,"start":0,"source":{"asset":"clipA","seconds":8},"keys":[]}`
	page := `{"id":"%s","zoom":100,"size":60,"duration":4,"align":"center","logo":"none","accent":"gold",%s}`
	prefix, _, _ := bytes.Cut(snapshot, []byte(`"pages":[`))
	doc := fmt.Appendf(nil, `%s"pages":[%s,%s]}`, prefix, fmt.Sprintf(page, "cover", timing),
		fmt.Sprintf(page, "second", strings.Replace(timing, `"start":0`, `"start":4`, 1)))
	clip := fmt.Sprintf(`{"asset":"clipA","name":"Video.webm","type":"video/webm","size":5,"digest":"%s"}`, attach("video"))
	var tracks []string
	var sum string
	for i, slot := range []string{"soundtrack", "voice", "effects", "soundtrack-2", "voice-2", "effects-2", "soundtrack-3", "voice-3", "effects-3", "soundtrack-4", "voice-4", "effects-4"} {
		if i < 11 {
			sum = attach(fmt.Sprintf("track%02d", i))
		}
		tracks = append(tracks, trackRow(slot, sum, 7))
	}
	tracks[0] = strings.Replace(tracks[0], `"gain":0.25`, `"gain":0.25,"pan":-0.5,"polarityInverted":true,"eq":[{"hz":160,"db":-9,"q":2},{"hz":1400,"db":5,"q":3},{"hz":6500,"db":-6,"q":2}]`, 1)
	body := bundledDraft(doc, strings.Join(tracks, ","), clip, strings.Join(parts, ","))
	item, err := source.Upload(ctx, "", "Complete.json", projectMIME, body)
	check(t, err)
	receiver := s.client("sub", "account", "org", "Studio")
	for id, payload := range originals {
		v, b, err := receiver.Download(ctx, id)
		check(t, err)
		if v.Mime != partMIME || !bytes.Equal(b, payload) {
			t.Fatal("corrupt chunk")
		}
	}
	v, b, err := receiver.Download(ctx, item.ID)
	check(t, err)
	if v.Mime != projectMIME || !bytes.Equal(b, body) {
		t.Fatal("document changed")
	}
	other := s.client("sub", "account", "other", "Studio")
	_, err = other.List(ctx, "")
	check(t, err)
	for id := range originals {
		_, _, err = other.Download(ctx, id)
		want(t, err, ErrDenied)
		s.blobs[id][len(partHeader)] ^= 1
		_, b, err = receiver.Download(ctx, id)
		want(t, err, ErrConflict)
		if b != nil {
			t.Fatal("damaged chunk returned")
		}
		break
	}
}

func TestIncompleteBundles(t *testing.T) {
	sum := digest([]byte("original"))
	part := digest([]byte("part"))
	row := trackRow("voice", sum, partSize+1)
	parts := fmt.Sprintf(`"%s":["%s","%s"]`, sum, part, part)
	valid := bundledDraft(snapshot, row, "", parts)
	check(t, validate(projectMIME, valid))
	check(t, validate(projectMIME, bundledDraft(snapshot, "", "", "")))
	change := func(from, to string) []byte { return bytes.Replace(valid, []byte(from), []byte(to), 1) }
	check(t, validate(projectMIME, change(`"gain":0.25`, `"gain":0.25,"gainCurve":[{"at":0,"gain":0},{"at":1,"gain":0.8}]`)))
	check(t, validate(projectMIME, change(`"gain":0.25`, `"gain":0.25,"panCurve":[{"at":0,"pan":-1},{"at":1,"pan":1}]`)))
	check(t, validate(projectMIME, change(`{"project":`, `{"previous":"`+sum+`","project":`)))
	want(t, validate(projectMIME, change(`"id":"cover"`, `"id":"cover","edition":"account-brand"`)), ErrDenied)
	for name, b := range map[string][]byte{
		"extra":                change(`{"project":`, `{"extra":true,"project":`),
		"previous":             change(`{"project":`, `{"previous":"bad","project":`),
		"unknown version":      change(`"version":1`, `"version":2`),
		"invalid page":         change(`"zoom":100`, `"zoom":5`),
		"missing chunk":        change(`,"`+part+`"`, ``),
		"bad checksum":         change(part, strings.ToUpper(part)),
		"extra file":           change(row, ""),
		"missing file":         change(parts, ""),
		"duplicate slot":       change(row, row+","+row),
		"unapproved":           change(`"approved":true`, `"approved":false`),
		"missing controls":     change(`,"fadeIn":0.5`, ""),
		"mismatched type":      change(row, row+","+strings.Replace(trackRow("effects", sum, partSize+1), "audio/wav", "audio/aac", 1)),
		"duplicate automation": change(`"gain":0.25`, `"gain":0.25,"gainCurve":[{"at":1,"gain":0},{"at":1,"gain":0.8}]`),
		"bad pan curve":        change(`"gain":0.25`, `"gain":0.25,"panCurve":[{"at":0,"pan":2}]`),
		"null pan curve":       change(`"gain":0.25`, `"gain":0.25,"panCurve":null`),
		"null automation":      change(`"gain":0.25`, `"gain":0.25,"gainCurve":null`),
		"bad gain":             change(`"gain":0.25`, `"gain":2`),
		"null polarity":        change(`"gain":0.25`, `"gain":0.25,"polarityInverted":null`),
		"wrong polarity type":  change(`"gain":0.25`, `"gain":0.25,"polarityInverted":1`),
		"null eq":              change(`"gain":0.25`, `"gain":0.25,"eq":null`),
		"bad eq":               change(`"gain":0.25`, `"gain":0.25,"eq":[{"hz":160,"db":99,"q":2}]`),
		"bad slot":             change(`"slot":"voice"`, `"slot":"voice-5"`),
		"bad mime":             change("audio/wav", "image/svg+xml"),
		"unreferenced clip":    change(`"clips":[]`, `"clips":[{}]`),
		"trailing document":    append(bytes.Clone(valid), `{}`...),
	} {
		t.Run(name, func(t *testing.T) { want(t, validate(projectMIME, b), ErrInvalid) })
	}
	want(t, validate("application/json", valid), ErrInvalid)
	want(t, validate(partMIME, []byte(partHeader)), ErrInvalid)
	want(t, validate(partMIME, []byte("VERSO-MEDIA-0\nx")), ErrInvalid)
	oversize := bytes.Replace(snapshot, []byte(`"id":"draft"`), append(bytes.Repeat([]byte(" "), 16<<20), `"id":"draft"`...), 1)
	want(t, validate(projectMIME, bundledDraft(oversize, "", "", "")), ErrTooLarge)
	frame := make([]byte, (17<<20)+1)
	copy(frame, partHeader)
	check(t, validate(partMIME, frame[:len(partHeader)+partSize]))
	want(t, validate(partMIME, frame[:len(partHeader)+partSize+1]), ErrTooLarge)
	want(t, validate(projectMIME, frame), ErrTooLarge)
}

func TestModelInventory(t *testing.T) {
	id := digest([]byte("model"))
	timing := fmt.Sprintf(`"timing":{"effect":"Zoom","phase":"In","ease":"Ease in","seconds":1,"scale":110,"brightness":100,"contrast":100,"saturation":100,"speed":1,"start":0,"keys":[],"model":{"version":1,"asset":"%s","size":80,"light":1,"clip":-1,"x":50,"y":50,"yaw":0,"pitch":0,"orbit":0,"offset":0}}`, id)
	doc := bytes.Replace(snapshot, []byte(`"id":"cover"`), []byte(`"id":"cover",`+timing), 1)
	if _, err := validateProject(doc); err != nil {
		t.Fatal("document", err)
	}
	v1 := bundledDraft(doc, "", "", "")
	want(t, validate(projectMIME, v1), ErrInvalid)
	row := fmt.Sprintf(`"version":2,"models":[{"asset":"%s","digest":"%s","size":5,"type":"model/gltf-binary","name":"Model.glb"}]`, id, id)
	v2 := bytes.Replace(bundledDraft(doc, "", "", fmt.Sprintf(`"%s":["%s"]`, id, id)), []byte(`"version":1,"clips"`), []byte(row+`,"clips"`), 1)
	check(t, validate(projectMIME, v2))
	want(t, validate(projectMIME, bytes.Replace(v2, []byte("model/gltf-binary"), []byte("image/png"), 1)), ErrInvalid)
}
