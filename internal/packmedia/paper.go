package packmedia

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"image"
	"image/color"
	"image/jpeg"
	"slices"
)

// Eight original print compositions. Only the small recipe and a byte index
// are shipped. An installed JPEG can be reproduced locally without a network.
var paperStyles = []struct {
	id, en, fr string
	palette    [5]uint32
}{
	{"horizon", "Ochre horizon", "Horizon ocre", [5]uint32{0xf4dfbf, 0xc55428, 0x193f45, 0xeca64d, 0x822f22}},
	{"arches", "Arcade", "Arcades", [5]uint32{0x142d3b, 0x437076, 0xd7ccb5, 0xc57951, 0x24434c}},
	{"orbital", "Orbital", "Orbites", [5]uint32{0xe9e2cc, 0x18332b, 0x7e9e76, 0xf15332, 0xe1974f}},
	{"steps", "Steps in sunlight", "Escalier au soleil", [5]uint32{0x233442, 0xffca91, 0xd98869, 0x77aeaa, 0x964446}},
	{"dunes", "Indigo dunes", "Dunes indigo", [5]uint32{0xe8e6e6, 0x252949, 0x49508e, 0xda8456, 0x969cc3}},
	{"halo", "Apricot halo", "Halo abricot", [5]uint32{0x76372a, 0xe3a168, 0x441d25, 0xfcd4a4, 0xc26340}},
	{"forms", "Still forms", "Formes immobiles", [5]uint32{0xeddbac, 0x344a5a, 0xa1413a, 0xd78341, 0x68858c}},
	{"tide", "Lagoon", "Lagon", [5]uint32{0x123e3d, 0x387575, 0x84bfb5, 0xf1cd95, 0xe17e57}},
}

func pigment(i, x, y int) int {
	circle := func(u, v, r int) bool { return (x-u)*(x-u)+(y-v)*(y-v) < r*r }
	switch i {
	case 0:
		if y > 1250-x/4 {
			return 2
		}
		if y > 980+x/5 {
			return 4
		}
		if circle(833, 794, 280) {
			return 1
		}
		if y > 910 {
			return 3
		}
	case 1:
		for j := 4; j > 0; j-- {
			r := 620 - j*106
			if x >= 780-r && x < 780+r && (circle(780, 1020, r) || y >= 1020) {
				return j
			}
		}
	case 2:
		if circle(984, 1090, 230) {
			return 3
		}
		if circle(370, 1360, 240) {
			return 4
		}
		if circle(824, 1220, 455) {
			return 1
		}
		if y > 580 && circle(260, 815, 279) {
			return 2
		}
	case 3:
		if y > 1350-x/175*126 {
			return 2
		}
		if y > 1290-x/175*126 {
			return 1
		}
		if circle(330, 790, 140) {
			return 3
		}
	case 4:
		if circle(890, 720, 226) {
			return 3
		}
		if circle(350, 1990, 835) {
			return 1
		}
		if circle(1065, 1820, 878) {
			return 2
		}
		if circle(120, 1460, 617) {
			return 4
		}
	case 5:
		for j := 0; j < 18; j++ {
			if circle(1095, 1310, 167+j*45) {
				if j == 0 {
					return 3
				}
				if j%2 == 0 {
					return 1
				}
				return 4
			}
		}
	case 6:
		if y > 1320 {
			return 1
		}
		if circle(887, 831, 143) {
			return 2
		}
		if x > 560 && x < 1125 && y >= 975 {
			return 4
		}
		if x > 290 && x < 500 && y > 695 {
			return 3
		}
		if x > 71 && x < 290 && y > 995 {
			return 2
		}
	case 7:
		if circle(874, 702, 128) {
			return 3
		}
		if y > 809 {
			s := (x+(y-809)/108*111)%420 - 210
			row := (y - 809) / 108
			if (y-809)%108 > s*s/510 {
				return [5]int{1, 2, 3, 2, 1}[row%5]
			}
		}
	}
	return 0
}

func paperJPEG(i int, preview bool) []byte {
	scale := 1
	if preview {
		scale = 4
	}
	img := image.NewRGBA(image.Rect(0, 0, 1200/scale, 1500/scale))
	var state uint32 = uint32(i + 27)
	for y := range img.Rect.Dy() {
		for x := range img.Rect.Dx() {
			c := paperStyles[i].palette[pigment(i, x*scale, y*scale)]
			state = state*1664525 + 1013904223
			f := int(state>>28) - 8 + (x*scale-y*scale)/200
			channel := func(v uint32) uint8 { return uint8(max(0, min(255, int(v&255)+f))) }
			img.SetRGBA(x, y, color.RGBA{channel(c >> 16), channel(c >> 8), channel(c), 255})
		}
	}
	var b bytes.Buffer
	_ = jpeg.Encode(&b, img, &jpeg.Options{Quality: 89})
	return b.Bytes()
}

//go:embed paper.json
var paperIndex []byte

// Search annotations are separate from the immutable byte index so existing
// installations and resumable downloads keep their original revision.
var paperTags = map[string][]string{
	"horizon": {"sunset", "coucher de soleil", "ochre", "ocre"},
	"arches":  {"arches", "arcades", "architecture"},
	"orbital": {"circles", "cercles", "orbit", "orbite"},
	"steps":   {"stairs", "escalier", "architecture"},
	"dunes":   {"desert", "désert", "indigo"},
	"halo":    {"rings", "anneaux", "apricot", "abricot"},
	"forms":   {"still life", "nature morte"},
	"tide":    {"waves", "vagues", "sea", "mer"},
}

func paperRelease() *release {
	var m manifest
	if json.Unmarshal(paperIndex, &m) != nil {
		panic("invalid paper index")
	}
	m.Category, m.CategoryFr = "Paper textures", "Textures de papier"
	m.Tags = []string{"backgrounds", "fonds", "abstract", "abstrait"}
	for i, a := range m.Items {
		m.Items[i].Category, m.Items[i].CategoryFr = "Geometric art", "Art géométrique"
		m.Items[i].Tags = slices.Clone(paperTags[a.ID])
	}
	if !m.valid() {
		panic("invalid paper index")
	}
	return &release{m, hash(paperIndex), func(a item, preview bool, off, n int64) ([]byte, error) {
		i := slices.IndexFunc(m.Items, func(x item) bool { return x.ID == a.ID })
		if i < 0 {
			return nil, errInvalid
		}
		data := paperJPEG(i, preview)
		if preview {
			return data, nil
		}
		if int64(len(data)) != a.Bytes || off > int64(len(data)) {
			return nil, errInvalid
		}
		return data[off:min(int64(len(data)), off+n)], nil
	}}
}
