package generation

import "strconv"

// Only voices whose licence allows commercial work are listed. The Lessac
// voices are left out on purpose: their recordings are licensed for research
// only (https://www.cstr.ed.ac.uk/projects/blizzard/2013/lessac_blizzard2013/license.html).
// Tom (AGPL) is left out as well. Read the model card before adding a voice.
type download struct {
	Name string
	URL  string
	Size int64
	SHA  string
}
type voice struct {
	ID       string `json:"id"`
	Pack     string `json:"pack"`
	Name     string `json:"name"`
	Language string `json:"language"` // en-US, en-GB or fr-FR
	Gender   string `json:"gender"`
	speaker  int
	sample   string
}
type voicePack struct {
	ID         string `json:"id"`
	Family     string `json:"family"`
	Licence    string `json:"licence"`
	LicenceURL string `json:"licenceUrl"`
	Source     string `json:"source"`
	Credit     string `json:"credit"`
	model      string
	files      []download
}

const (
	hub          = "https://huggingface.co/"
	kokoroFiles  = hub + "csukuangfj/kokoro-multi-lang-v1_0/resolve/f7b96bb6bef5c5da4d3aa4f4e0498fbbf62dc78b/"
	coriFiles    = hub + "csukuangfj/vits-piper-en_GB-cori-high/resolve/37f6efb503f5dc22de01bad04c9a118a99111096/"
	siwisFiles   = hub + "csukuangfj/vits-piper-fr_FR-siwis-medium/resolve/6b956227093bc8f9c05e5549508c4a510e97ef26/"
	upmcFiles    = hub + "csukuangfj/vits-piper-fr_FR-upmc-medium/resolve/282bacef30b429ca30676bdd0eec155ea8d1b402/"
	piperSamples = hub + "rhasspy/piper-voices/resolve/main/"
	kokoroSample = "https://k2-fsa.github.io/sherpa/onnx/tts/all/kokoro/v1.0/mp3/"
)

var voicePacks = []voicePack{
	{
		ID: "kokoro", Family: "Kokoro", Licence: "Apache 2.0", LicenceURL: "https://www.apache.org/licenses/LICENSE-2.0",
		Source: hub + "hexgrad/Kokoro-82M", Credit: "Kokoro-82M · hexgrad · Apache 2.0", model: "model.onnx",
		files: []download{
			{"model.onnx", kokoroFiles + "model.onnx", 325560556, "b40f62b166ac8164b0627ef48a0b358eda0985e272fb03ef5252e7206305da11"},
			{"voices.bin", kokoroFiles + "voices.bin", 28200960, "1c5a5b983d3d50d8586d437a51f3faa2da7919ce76a013c081e65671a3447c29"},
			{"lexicon-us-en.txt", kokoroFiles + "lexicon-us-en.txt", 5956885, "7daaab53a181be9885b853a8582bf1838186317e5dadacbcef9c426d6fa0da14"},
			{"lexicon-gb-en.txt", kokoroFiles + "lexicon-gb-en.txt", 6366635, "c4cbb37316f62210dff52718a7afcaae24f50c032cc75ab47ae67b831d1049e7"},
			{"tokens.txt", kokoroFiles + "tokens.txt", 687, ""},
		},
	},
	{
		ID: "siwis", Family: "Piper", Licence: "CC BY 4.0", LicenceURL: "https://creativecommons.org/licenses/by/4.0/",
		Source: hub + "rhasspy/piper-voices/tree/main/fr/fr_FR/siwis/medium", Credit: "SIWIS dataset · University of Edinburgh · CC BY 4.0", model: "fr_FR-siwis-medium.onnx",
		files: []download{
			{"fr_FR-siwis-medium.onnx", siwisFiles + "fr_FR-siwis-medium.onnx", 63201421, "830f55d861ce7c8a442fd5593890ff5ee50c9d5efd4c4f42d24d537fe46d2d52"},
			{"tokens.txt", siwisFiles + "tokens.txt", 921, ""},
		},
	},
	{
		ID: "upmc", Family: "Piper", Licence: "CC BY-SA 4.0", LicenceURL: "https://creativecommons.org/licenses/by-sa/4.0/",
		Source: hub + "rhasspy/piper-voices/tree/main/fr/fr_FR/upmc/medium", Credit: "UPMC Jessica and Pierre voices · CC BY-SA 4.0", model: "fr_FR-upmc-medium.onnx",
		files: []download{
			{"fr_FR-upmc-medium.onnx", upmcFiles + "fr_FR-upmc-medium.onnx", 76733742, "a2c792f2be60d403f5d2e379b97eff26a32299435e75f9d65c8f59421957fff0"},
			{"tokens.txt", upmcFiles + "tokens.txt", 940, ""},
		},
	},
	{
		ID: "cori", Family: "Piper", Licence: "Public domain recordings", LicenceURL: "https://librivox.org/pages/public-domain/",
		Source: hub + "rhasspy/piper-voices/tree/main/en/en_GB/cori/high", Credit: "Cori · LibriVox · trained by Bryce Beattie", model: "en_GB-cori-high.onnx",
		files: []download{
			{"en_GB-cori-high.onnx", coriFiles + "en_GB-cori-high.onnx", 114219480, "006bb4db48e066f7f1be91d218db3b76617a707196271694ca6455d7bbd13842"},
			{"tokens.txt", coriFiles + "tokens.txt", 940, ""},
		},
	},
}

func kokoro(speaker int, key, name, language, gender string) voice {
	return voice{ID: "kokoro_" + key, Pack: "kokoro", Name: name, Language: language, Gender: gender,
		speaker: speaker, sample: kokoroSample + strconv.Itoa(speaker) + "-" + key + ".mp3"}
}

var voiceList = []voice{
	kokoro(3, "af_heart", "Heart", "en-US", "female"),
	kokoro(2, "af_bella", "Bella", "en-US", "female"),
	kokoro(6, "af_nicole", "Nicole", "en-US", "female"),
	kokoro(16, "am_michael", "Michael", "en-US", "male"),
	kokoro(14, "am_fenrir", "Fenrir", "en-US", "male"),
	kokoro(18, "am_puck", "Puck", "en-US", "male"),
	kokoro(21, "bf_emma", "Emma", "en-GB", "female"),
	kokoro(26, "bm_george", "George", "en-GB", "male"),
	kokoro(25, "bm_fable", "Fable", "en-GB", "male"),
	kokoro(30, "ff_siwis", "Siwis", "fr-FR", "female"),
	{ID: "piper_cori", Pack: "cori", Name: "Cori", Language: "en-GB", Gender: "female", sample: piperSamples + "en/en_GB/cori/high/samples/speaker_0.mp3"},
	{ID: "piper_siwis", Pack: "siwis", Name: "Siwis", Language: "fr-FR", Gender: "female", sample: piperSamples + "fr/fr_FR/siwis/medium/samples/speaker_0.mp3"},
	{ID: "piper_jessica", Pack: "upmc", Name: "Jessica", Language: "fr-FR", Gender: "female", sample: piperSamples + "fr/fr_FR/upmc/medium/samples/speaker_0.mp3"},
	{ID: "piper_pierre", Pack: "upmc", Name: "Pierre", Language: "fr-FR", Gender: "male", speaker: 1, sample: piperSamples + "fr/fr_FR/upmc/medium/samples/speaker_1.mp3"},
}
