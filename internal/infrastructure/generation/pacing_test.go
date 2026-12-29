package generation

import (
	"bytes"
	"context"
	"encoding/binary"
	"fmt"
	"strings"
	"testing"
)

func sketch(list []passage) string {
	var out []string
	for _, p := range list {
		if p.Text == "" {
			out = append(out, fmt.Sprintf("<%d>", p.Wait.Milliseconds()))
		} else {
			out = append(out, p.Text)
		}
	}
	return strings.Join(out, "|")
}

func TestPauses(t *testing.T) {
	all := pacing{Comma: 300, Sentence: 700, Line: 1200}
	for _, c := range []struct {
		text string
		p    pacing
		want string
	}{
		{"Hello, world. Again.", pacing{}, "Hello, world. Again."},
		{"Hello, world. Again.", all, "Hello,|<300>|world.|<700>|Again."},
		{"One [pause 0.5s] two[pause for 0.5 mins]three", pacing{}, "One|<500>|two|<30000>|three"},
		{"One [PAUSE] two [break 800ms] three [stop: 1,5 secondes] four", pacing{}, "One|<1000>|two|<800>|three|<1500>|four"},
		// A typed pause wins over the automatic one beside it.
		{"Done. [pause 2s] Next.", all, "Done.|<2000>|Next."},
		{"[pause 1s] Start. [pause 3s]", all, "<1000>|Start.|<3000>"},
		{"Pi is 3.14, or 3,14 at 10:30. Dr. Smith met J. Doe, e.g. today.", all, "Pi is 3.14,|<300>|or 3,14 at 10:30.|<700>|Dr. Smith met J. Doe,|<300>|e.g. today."},
		{"Bonjour ! Ça va ? « Oui. » Très bien : merci", all, "Bonjour !|<700>|Ça va ?|<700>|« Oui. »|<700>|Très bien :|<300>|merci"},
		{"Title\n\nBody text.\nEnd", all, "Title|<1200>|Body text.|<1200>|End"},
		{"Meet [Nguyen = win] and Elcomware, not Elcomwares.", pacing{Say: []saying{{"elcomware", "el com wear"}, {"com", "no"}}}, "Meet win and el com wear, not Elcomwares."},
		{"Slow. [speed 80%] Here [speed normal] [pause 1s] back", pacing{}, "Slow.|<350>|Here|<1000>|back"},
		{"Wait... \"Really?!\" Yes", all, "Wait...|<700>|\"Really?!\"|<700>|Yes"},
	} {
		got, err := passages(c.text, c.p)
		if err != nil || sketch(got) != c.want {
			t.Errorf("%q\n got %s\nwant %s %v", c.text, sketch(got), c.want, err)
		}
	}
	for _, text := range []string{"a [pause soon] b", "a [pause 3 minutes] b", "a [pause -1s] b"} {
		if _, err := passages(text, pacing{}); reason(err) != "pause" {
			t.Error("accepted", text)
		}
	}
	if _, err := passages("a [speed 300%] b", pacing{}); reason(err) != "speed" {
		t.Error("accepted an unusable speed")
	}
	if got, _ := passages("a [vitesse 0,8] b [speed normal] c", pacing{Speed: 0.9}); len(got) != 5 || got[0].Speed != 0.9 || got[2].Speed != 0.8 || got[4].Speed != 0.9 {
		t.Error(got)
	}
	for _, p := range []pacing{{Say: []saying{{"a", " "}}}, {Comma: -1}, {Line: 20000}, {Speed: 3}} {
		if p.valid() {
			t.Error("accepted", p)
		}
	}
}

// A tone of 1000 samples, with silence of its own at both ends.
func tone() []byte {
	pcm := make([]byte, 0, 8000)
	pcm = append(pcm, make([]byte, 3000)...)
	for range 1000 {
		pcm = binary.LittleEndian.AppendUint16(pcm, 5000)
	}
	return append(pcm, make([]byte, 3000)...)
}

func TestJoinWithExactWaits(t *testing.T) {
	var lines []line
	say := func(_ context.Context, l line) (result, error) {
		lines = append(lines, l)
		return result{Data: wave(tone(), 10000)}, nil
	}
	got, err := narrate(context.Background(), "One. [pause 2s] Two.", pacing{Speed: 0.9}, say)
	if err != nil || got.Type != "audio/wav" {
		t.Fatal(got.Type, err)
	}
	pcm, rate, ok := samples(got.Data)
	// Two tones, each with 20 ms kept at both ends, and exactly two seconds.
	if want := 2 * (2*(1000+400) + 20000); !ok || rate != 10000 || len(pcm) != want {
		t.Fatal(rate, len(pcm), want)
	}
	if len(lines) != 2 || lines[0].After != "Two." || lines[1].Before != "One." || lines[1].Speed != 0.9 || !lines[1].Joined {
		t.Fatal(lines)
	}
	if _, err = narrate(context.Background(), "One. [pause 2m] a [pause 2m] a [pause 2m] a [pause 2m] a [pause 2m] a [pause 2m] a [pause 2m] a [pause 2m] End",
		pacing{}, say); reason(err) != "long" {
		t.Fatal(err)
	}
	if _, err = narrate(context.Background(), "[pause 2s]", pacing{}, say); err == nil {
		t.Fatal("silence alone is not a recording")
	}
	// An untouched script goes to the voice whole.
	lines = nil
	if got, err = narrate(context.Background(), "One, two. Three.", pacing{}, say); err != nil || len(lines) != 1 || lines[0].Joined || !bytes.Equal(got.Data, wave(tone(), 10000)) {
		t.Fatal(lines, err)
	}
}
