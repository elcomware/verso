package generation

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Downloadable voices. Every address, size and checksum is fixed in the
// catalogue: the editor can only name a listed voice or pack.
type installing struct {
	Pack   string `json:"pack"`
	Done   int64  `json:"done"`
	Total  int64  `json:"total"`
	State  string `json:"state"` // running, failed, corrupt
	cancel context.CancelFunc
}
type voices struct {
	dir      string
	client   *http.Client
	programs []download
	speech   download
	packs    []voicePack
	list     []voice
	mu       sync.Mutex
	job      *installing
	using    map[string]int
}

var errChecksum = errors.New("download does not match its checksum")

// One set per device, shared by the workspaces this host serves.
var deviceVoices = sync.OnceValue(func() *voices {
	dir := os.Getenv("STUDIO_VOICE_DIR")
	if dir == "" {
		if home, err := os.UserConfigDir(); err == nil {
			dir = filepath.Join(home, "verso", "voices")
		}
	}
	return newVoices(dir)
})

func newVoices(dir string) *voices {
	v := &voices{dir: dir, client: &http.Client{CheckRedirect: safeRedirect}, speech: pronunciation, packs: voicePacks, list: voiceList, using: map[string]int{}}
	if filepath.IsAbs(dir) {
		v.programs = speechPrograms[runtime.GOOS+"/"+runtime.GOARCH]
	}
	return v
}
func safeRedirect(r *http.Request, via []*http.Request) error {
	if len(via) > 5 || r.URL.Scheme != "https" {
		return http.ErrUseLastResponse
	}
	return nil
}

func (v *voices) supported() bool { return len(v.programs) > 0 }
func (v *voices) program() string {
	if runtime.GOOS == "windows" {
		return filepath.Join(v.dir, "engine", "sherpa-onnx-offline-tts.exe")
	}
	return filepath.Join(v.dir, "engine", "bin", "sherpa-onnx-offline-tts")
}
func ready(folder string) bool {
	info, err := os.Stat(filepath.Join(folder, "complete"))
	return err == nil && info.Mode().IsRegular()
}
func (v *voices) installed(pack string) bool {
	return v.supported() && ready(filepath.Join(v.dir, "engine")) && ready(filepath.Join(v.dir, pack))
}
func (v *voices) pack(id string) *voicePack {
	for i := range v.packs {
		if v.packs[i].ID == id {
			return &v.packs[i]
		}
	}
	return nil
}

// What still has to be fetched for a pack, with the engine when it is missing.
func (v *voices) size(p *voicePack) (total int64) {
	for _, f := range p.files {
		total += f.Size
	}
	if !ready(filepath.Join(v.dir, "engine")) {
		total += v.speech.Size
		for _, f := range v.programs {
			total += f.Size
		}
	}
	return
}

func (v *voices) engines() (out []engine) {
	for _, item := range v.list {
		if !v.installed(item.Pack) {
			continue
		}
		p := v.pack(item.Pack)
		out = append(out, engine{
			descriptor: descriptor{ID: item.ID, Kind: "voice", Provider: p.Family, Model: item.Name + " · " + item.Language, Licence: p.Credit, Format: "WAV", Language: item.Language},
			LocalOnly:  true,
			speak: func(ctx context.Context, l line) (result, error) {
				return v.speak(ctx, item, p, l.Text, l.Speed)
			},
		})
	}
	return
}

func (v *voices) speak(ctx context.Context, item voice, p *voicePack, text string, speed float64) (result, error) {
	v.mu.Lock()
	if !v.installed(p.ID) {
		v.mu.Unlock()
		return result{}, invalid
	}
	v.using[p.ID]++
	v.mu.Unlock()
	defer func() {
		v.mu.Lock()
		v.using[p.ID]--
		v.mu.Unlock()
	}()
	dir, err := os.MkdirTemp("", "studio-voice-*")
	if err != nil {
		return result{}, invalid
	}
	defer os.RemoveAll(dir)
	file := filepath.Join(dir, "voice.wav")
	folder := filepath.Join(v.dir, p.ID)
	data := filepath.Join(v.dir, "engine", "espeak-ng-data")
	args := []string{"--num-threads=" + strconv.Itoa(max(1, min(4, runtime.NumCPU()-1))), "--output-filename=" + file, "--sid=" + strconv.Itoa(item.speaker)}
	if p.Family == "Kokoro" {
		args = append(args, "--kokoro-model="+filepath.Join(folder, p.model), "--kokoro-voices="+filepath.Join(folder, "voices.bin"),
			"--kokoro-tokens="+filepath.Join(folder, "tokens.txt"), "--kokoro-data-dir="+data, "--kokoro-length-scale="+lengthScale(speed))
		switch item.Language {
		case "fr-FR":
			args = append(args, "--kokoro-lang=fr")
		case "en-GB":
			args = append(args, "--kokoro-lexicon="+filepath.Join(folder, "lexicon-gb-en.txt"))
		default:
			args = append(args, "--kokoro-lexicon="+filepath.Join(folder, "lexicon-us-en.txt"))
		}
	} else {
		args = append(args, "--vits-model="+filepath.Join(folder, p.model), "--vits-tokens="+filepath.Join(folder, "tokens.txt"), "--vits-data-dir="+data, "--vits-length-scale="+lengthScale(speed))
	}
	// The script follows "--", so a line that starts with a dash is still text.
	c := exec.CommandContext(ctx, v.program(), append(args, "--", strings.Join(strings.Fields(text), " "))...)
	quiet(c)
	c.WaitDelay = 2 * time.Second
	if c.Run() != nil {
		return result{}, invalid
	}
	raw, err := readFile(file, maxBytes)
	if err != nil {
		return result{}, invalid
	}
	return validate("voice", raw)
}

func (v *voices) install(id string) int {
	p := v.pack(id)
	if p == nil {
		return 404
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	if !v.supported() || v.job != nil && v.job.State == "running" {
		return 409
	}
	if v.installed(id) {
		return 204
	}
	ctx, cancel := context.WithTimeout(context.Background(), 6*time.Hour)
	job := &installing{Pack: id, Total: v.size(p), State: "running", cancel: cancel}
	v.job = job
	go func() {
		defer cancel()
		err := v.fetchPack(ctx, p, job)
		v.mu.Lock()
		defer v.mu.Unlock()
		switch {
		case err == nil || errors.Is(ctx.Err(), context.Canceled):
			if v.job == job {
				v.job = nil
			}
		case errors.Is(err, errChecksum):
			job.State = "corrupt"
		default:
			job.State = "failed"
		}
	}()
	return 202
}

func (v *voices) fetchPack(ctx context.Context, p *voicePack, job *installing) error {
	parts := filepath.Join(v.dir, "downloads")
	if err := os.MkdirAll(parts, 0700); err != nil {
		return err
	}
	if !ready(filepath.Join(v.dir, "engine")) {
		if err := v.fetchEngine(ctx, parts, job); err != nil {
			return err
		}
	}
	return v.stage(p.ID, func(folder string) error {
		for _, f := range p.files {
			file, err := v.fetch(ctx, parts, f, job)
			if err != nil {
				return err
			}
			if err = os.Rename(file, filepath.Join(folder, f.Name)); err != nil {
				return err
			}
		}
		return nil
	})
}

// Fill a new folder, then swap it in, so a stopped install is never used.
func (v *voices) stage(name string, fill func(string) error) error {
	folder, err := os.MkdirTemp(v.dir, ".new-*")
	if err != nil {
		return err
	}
	defer os.RemoveAll(folder)
	if err = fill(folder); err != nil {
		return err
	}
	if err = os.WriteFile(filepath.Join(folder, "complete"), []byte("1\n"), 0600); err != nil {
		return err
	}
	target := filepath.Join(v.dir, name)
	if err = os.RemoveAll(target); err != nil {
		return err
	}
	return os.Rename(folder, target)
}

func (v *voices) fetchEngine(ctx context.Context, parts string, job *installing) error {
	return v.stage("engine", func(folder string) error {
		for _, f := range append(append([]download{}, v.programs...), v.speech) {
			file, err := v.fetch(ctx, parts, f, job)
			if err != nil {
				return err
			}
			if err = unpackEngine(file, folder); err != nil {
				return err
			}
			_ = os.Remove(file)
		}
		return nil
	})
}

// Where a package entry belongs. Everything else in the archive is ignored.
func engineEntry(name string) string {
	base := path.Base(name)
	switch {
	case strings.Contains(name, "/espeak-ng-data/"):
		_, rest, _ := strings.Cut(name, "/espeak-ng-data/")
		if strings.HasPrefix(rest, "lang/") || rest == "phontab" || rest == "phondata" || rest == "phonindex" || rest == "intonations" || rest == "en_dict" || rest == "fr_dict" {
			return "espeak-ng-data/" + rest
		}
	case base == "sherpa-onnx-offline-tts":
		return "bin/" + base
	case base == "sherpa-onnx-offline-tts.exe", name == "sherpa_onnx/lib/onnxruntime.dll":
		return base
	case name == "sherpa_onnx/lib/libonnxruntime.so", name == "sherpa_onnx/lib/libonnxruntime.dylib":
		// The program looks for its library in this layout on Linux and macOS.
		return "lib/python3.9/site-packages/" + name
	}
	return ""
}
func unpackEngine(file, folder string) error {
	archive, err := zip.OpenReader(file)
	if err != nil {
		return err
	}
	defer archive.Close()
	for _, item := range archive.File {
		name := engineEntry(item.Name)
		if name == "" || !item.Mode().IsRegular() {
			continue
		}
		if !filepath.IsLocal(filepath.FromSlash(name)) || item.UncompressedSize64 > 64<<20 {
			return errChecksum
		}
		target := filepath.Join(folder, filepath.FromSlash(name))
		if err = os.MkdirAll(filepath.Dir(target), 0700); err != nil {
			return err
		}
		if err = unpackFile(item, target); err != nil {
			return err
		}
	}
	return nil
}
func unpackFile(item *zip.File, target string) error {
	in, err := item.Open()
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(target, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0700)
	if err != nil {
		return err
	}
	_, err = io.Copy(out, io.LimitReader(in, 64<<20))
	return errors.Join(err, out.Close())
}

// Download one file and check it. A stopped download continues where it was.
func (v *voices) fetch(ctx context.Context, parts string, f download, job *installing) (string, error) {
	file := filepath.Join(parts, fmt.Sprintf("%x", sha256.Sum256([]byte(f.URL))))
	out, err := os.OpenFile(file, os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return "", err
	}
	defer out.Close()
	sum := sha256.New()
	have, err := io.Copy(sum, out)
	if err != nil {
		return "", err
	}
	restart := func() error {
		sum.Reset()
		have = 0
		if err := out.Truncate(0); err != nil {
			return err
		}
		_, err := out.Seek(0, io.SeekStart)
		return err
	}
	if have > f.Size {
		if err = restart(); err != nil {
			return "", err
		}
	}
	if have < f.Size {
		req, err := http.NewRequestWithContext(ctx, "GET", f.URL, nil)
		if err != nil {
			return "", err
		}
		if have > 0 {
			req.Header.Set("Range", fmt.Sprintf("bytes=%d-", have))
		}
		res, err := v.client.Do(req)
		if err != nil {
			return "", err
		}
		defer res.Body.Close()
		if res.StatusCode == 200 && have > 0 {
			if err = restart(); err != nil {
				return "", err
			}
		} else if res.StatusCode != 200 && res.StatusCode != 206 {
			return "", invalid
		}
		v.progress(job, have)
		// Give up on a silent connection instead of waiting for hours.
		idle := time.AfterFunc(time.Minute, func() { res.Body.Close() })
		defer idle.Stop()
		buf := make([]byte, 256<<10)
		for {
			n, readErr := res.Body.Read(buf)
			idle.Reset(time.Minute)
			if n > 0 {
				if have += int64(n); have > f.Size {
					break
				}
				sum.Write(buf[:n])
				if _, err = out.Write(buf[:n]); err != nil {
					return "", err
				}
				v.progress(job, int64(n))
			}
			if readErr == io.EOF {
				break
			}
			if readErr != nil {
				return "", readErr
			}
		}
		if have < f.Size {
			return "", io.ErrUnexpectedEOF
		}
	} else {
		v.progress(job, have)
	}
	if have != f.Size || hex.EncodeToString(sum.Sum(nil)) != f.SHA {
		_ = out.Truncate(0)
		return "", errChecksum
	}
	return file, out.Close()
}
func (v *voices) progress(job *installing, n int64) {
	v.mu.Lock()
	job.Done = min(job.Done+n, job.Total)
	v.mu.Unlock()
}

func (v *voices) stop() {
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.job != nil {
		v.job.cancel()
		if v.job.State != "running" {
			v.job = nil
		}
	}
}
func (v *voices) remove(id string) int {
	if v.pack(id) == nil {
		return 404
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.using[id] > 0 || v.job != nil && v.job.State == "running" {
		return 409
	}
	if os.RemoveAll(filepath.Join(v.dir, id)) != nil {
		return 500
	}
	return 204
}

func (v *voices) state() map[string]any {
	type entry struct {
		voicePack
		Bytes     int64 `json:"bytes"`
		Installed bool  `json:"installed"`
	}
	v.mu.Lock()
	defer v.mu.Unlock()
	packs := make([]entry, 0, len(v.packs))
	for i := range v.packs {
		packs = append(packs, entry{v.packs[i], v.size(&v.packs[i]), v.installed(v.packs[i].ID)})
	}
	var job any
	if v.job != nil {
		job = *v.job
	}
	return map[string]any{"supported": v.supported(), "packs": packs, "voices": v.list, "job": job}
}

// Online previews pass through the host, so the editor contacts no outside address.
func fetchSample(ctx context.Context, client *http.Client, address string) (string, []byte, error) {
	u, err := url.Parse(address)
	if err != nil || u.Scheme != "https" {
		return "", nil, invalid
	}
	ctx, cancel := context.WithTimeout(ctx, 40*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, "GET", address, nil)
	if err != nil {
		return "", nil, invalid
	}
	res, err := client.Do(req)
	if err != nil {
		return "", nil, invalid
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return "", nil, invalid
	}
	raw, err := bounded(res.Body, 4<<20)
	if err != nil {
		return "", nil, err
	}
	checked, err := validate("voice", raw)
	return checked.Type, raw, err
}
func sendSample(w http.ResponseWriter, r *http.Request, client *http.Client, address string) {
	typ, raw, err := fetchSample(r.Context(), client, address)
	if err != nil {
		reply(w, 502, nil)
		return
	}
	writeSample(w, typ, raw)
}
func writeSample(w http.ResponseWriter, typ string, raw []byte) {
	w.Header().Set("Content-Type", typ)
	w.Header().Set("Cache-Control", "private, max-age=3600")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_, _ = w.Write(raw)
}

func (v *voices) mount(mux *http.ServeMux) {
	mux.HandleFunc("GET "+prefix+"voices", func(w http.ResponseWriter, r *http.Request) { reply(w, 200, v.state()) })
	mux.HandleFunc("GET "+prefix+"voices/{voice}/sample", func(w http.ResponseWriter, r *http.Request) {
		for _, item := range v.list {
			if item.ID == r.PathValue("voice") {
				raw, err := voiceSamples.ReadFile("samples/" + item.ID + ".mp3")
				if err != nil {
					break
				}
				writeSample(w, "audio/mpeg", raw)
				return
			}
		}
		reply(w, 404, nil)
	})
	mux.HandleFunc("POST "+prefix+"voices/{pack}/install", func(w http.ResponseWriter, r *http.Request) { reply(w, v.install(r.PathValue("pack")), nil) })
	mux.HandleFunc("POST "+prefix+"voices/{pack}/remove", func(w http.ResponseWriter, r *http.Request) { reply(w, v.remove(r.PathValue("pack")), nil) })
	mux.HandleFunc("POST "+prefix+"voices/stop", func(w http.ResponseWriter, r *http.Request) {
		v.stop()
		reply(w, 204, nil)
	})
}
