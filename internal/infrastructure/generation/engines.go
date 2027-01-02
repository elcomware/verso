package generation

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/binary"
	"encoding/json"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// A closed set of native local operators. No custom nodes, network, file
// inputs or templates interpolated into JSON. Substitution is limited to a
// CLIP text input and seed fields in an operator-installed graph.
var allowed = strings.Fields("CheckpointLoaderSimple UNETLoader CLIPLoader DualCLIPLoader TripleCLIPLoader VAELoader LoraLoader CLIPTextEncode ConditioningZeroOut EmptyLatentImage EmptySD3LatentImage KSampler KSamplerAdvanced VAEDecode VAEDecodeTiled SaveImage FluxGuidance ModelSamplingSD3 ModelSamplingFlux EmptyHunyuanLatentVideo CreateVideo SaveVideo EmptyLatentAudio ConditioningStableAudio SaveAudio SaveAudioMP3 SaveAudioOpus")

type node struct {
	Class  string         `json:"class_type"`
	Inputs map[string]any `json:"inputs"`
}

func graph(e engine, prompt string) (map[string]node, error) {
	var nodes map[string]node
	if json.Unmarshal(e.Workflow, &nodes) != nil || len(nodes) > 100 {
		return nil, invalid
	}
	output := nodes[e.Output].Class
	switch e.Kind {
	case "image":
		if output != "SaveImage" {
			return nil, invalid
		}
	case "video":
		if output != "SaveVideo" {
			return nil, invalid
		}
	case "audio":
		if !strings.HasPrefix(output, "SaveAudio") {
			return nil, invalid
		}
	default:
		return nil, invalid
	}
	replaced := false
	for id, n := range nodes {
		ok := false
		for _, known := range allowed {
			if n.Class == known {
				ok = true
				break
			}
		}
		if !ok || !safeName.MatchString(id) || n.Inputs == nil {
			return nil, invalid
		}
		if strings.HasPrefix(n.Class, "Save") {
			if id != e.Output {
				return nil, invalid
			}
			n.Inputs["filename_prefix"] = "studio_" + rand.Text()
		}
		for k, v := range n.Inputs {
			if v == "$prompt" {
				if k != "text" || n.Class != "CLIPTextEncode" {
					return nil, invalid
				}
				n.Inputs[k] = prompt
				replaced = true
			}
			if v == "$seed" {
				if k != "seed" && k != "noise_seed" {
					return nil, invalid
				}
				var buf [4]byte
				_, _ = rand.Read(buf[:])
				n.Inputs[k] = binary.BigEndian.Uint32(buf[:])
			}
		}
	}
	if !replaced {
		return nil, invalid
	}
	return nodes, nil
}

func runEngine(ctx context.Context, e engine, prompt string, pace pacing) (result, error) {
	if e.Kind == "voice" {
		if e.DirectionMode == "qwen" || e.DirectionMode == "gemini" || e.DirectionMode == "fish" {
			prompt = normalizeWaitDirections(prompt)
			if err := validateDirectedScript(prompt, pace, e.DirectionMode); err != nil {
				return result{}, err
			}
		} else {
			prepared, err := prepareExpression(prompt, e.Provider == chatterboxProvider)
			if err != nil {
				return result{}, err
			}
			prompt = prepared
		}
	}
	if e.speak != nil {
		return narrate(ctx, prompt, pace, e.speak)
	}
	if e.Provider == "Piper" {
		return narrate(ctx, prompt, pace, configuredPiper(e))
	}
	if e.Provider == chatterboxProvider {
		return narrate(ctx, prompt, pace, configuredChatterbox(e))
	}
	if e.Provider == qwenProvider {
		return narrate(ctx, prompt, pace, configuredQwen(e))
	}
	return comfy(ctx, e, prompt)
}

func configuredPiper(e engine) sayer {
	return func(ctx context.Context, l line) (result, error) {
		dir, err := os.MkdirTemp("", "studio-voice-*")
		if err != nil {
			return result{}, invalid
		}
		defer os.RemoveAll(dir)
		file := filepath.Join(dir, "voice.wav")
		args := []string{"-m", e.VoiceFile, "-f", file}
		if l.Speed != 1 {
			args = append(args, "--length-scale", lengthScale(l.Speed))
		}
		c := exec.CommandContext(ctx, e.Program, args...)
		c.Stdin = strings.NewReader(l.Text + "\n")
		c.WaitDelay = 2 * time.Second
		if c.Run() != nil {
			return result{}, invalid
		}
		raw, err := readFile(file, maxBytes)
		if err != nil {
			return result{}, invalid
		}
		return validate(e.Kind, raw)
	}
}

// Engines count duration, so a slower voice needs a larger number.
func lengthScale(speed float64) string { return strconv.FormatFloat(1/speed, 'f', 3, 64) }

type outputFile struct{ Filename, Subfolder, Type string }
type record struct {
	Status struct {
		Status string `json:"status_str"`
	}
	Outputs map[string]map[string]json.RawMessage
}

func comfy(ctx context.Context, e engine, text string) (result, error) {
	nodes, err := graph(e, text)
	if err != nil {
		return result{}, invalid
	}
	body, err := json.Marshal(map[string]any{"prompt": nodes})
	if err != nil {
		return result{}, invalid
	}
	// Literal loopback only. In particular, do not inherit the host's proxy.
	transport := &http.Transport{MaxResponseHeaderBytes: 64 << 10}
	defer transport.CloseIdleConnections()
	client := &http.Client{Transport: transport, Timeout: 25 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	call := func(method, path string, data []byte, limit int64) ([]byte, error) {
		req, err := http.NewRequestWithContext(ctx, method, "http://127.0.0.1:"+strconv.Itoa(e.Port)+path, bytes.NewReader(data))
		if err != nil {
			return nil, invalid
		}
		if data != nil {
			req.Header.Set("Content-Type", "application/json")
		}
		res, err := client.Do(req)
		if err != nil {
			return nil, invalid
		}
		defer res.Body.Close()
		if res.StatusCode != 200 {
			return nil, invalid
		}
		return bounded(res.Body, limit)
	}
	data, err := call("POST", "/prompt", body, 1<<20)
	var queued struct {
		ID string `json:"prompt_id"`
	}
	if err != nil || json.Unmarshal(data, &queued) != nil || !safeName.MatchString(queued.ID) {
		return result{}, invalid
	}
	for {
		data, err = call("GET", "/history/"+queued.ID, nil, 2<<20)
		var history map[string]record
		if err != nil || json.Unmarshal(data, &history) != nil {
			return result{}, invalid
		}
		if item, ok := history[queued.ID]; ok {
			if item.Status.Status != "success" {
				return result{}, invalid
			}
			outputs := item.Outputs[e.Output]
			for _, key := range []string{"images", "video", "audio", "gifs"} {
				var files []outputFile
				if json.Unmarshal(outputs[key], &files) != nil || len(files) == 0 {
					continue
				}
				file := files[0]
				if file.Type != "output" || file.Subfolder != "" || !strings.HasPrefix(file.Filename, nodes[e.Output].Inputs["filename_prefix"].(string)) || strings.ContainsAny(file.Filename, "/\\\x00") || strings.Contains(file.Filename, "..") {
					return result{}, invalid
				}
				raw, err := call("GET", "/view?type=output&filename="+url.QueryEscape(file.Filename), nil, maxBytes)
				if err != nil {
					return result{}, invalid
				}
				return validate(e.Kind, raw)
			}
			return result{}, invalid
		}
		select {
		case <-ctx.Done():
			return result{}, ctx.Err()
		case <-time.After(1200 * time.Millisecond):
		}
	}
}

func validate(kind string, data []byte) (result, error) {
	if len(data) == 0 || len(data) > maxBytes {
		return result{}, invalid
	}
	typ := http.DetectContentType(data)
	switch kind {
	case "image":
		cfg, _, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 8192 || cfg.Height > 8192 || cfg.Width*cfg.Height > 16000000 || typ != "image/png" && typ != "image/jpeg" {
			return result{}, invalid
		}
	case "video":
		if typ != "video/mp4" && typ != "video/webm" {
			return result{}, invalid
		}
	case "audio", "voice":
		switch {
		case typ == "audio/wave" || typ == "audio/x-wav":
			typ = "audio/wav"
		case bytes.HasPrefix(data, []byte("fLaC")):
			typ = "audio/flac"
		case typ == "audio/mpeg" || typ == "audio/ogg":
		case len(data) > 2 && data[0] == 0xff && data[1]&0xe6 == 0xe2:
			// An MP3 that starts with a frame, without the ID3 header.
			typ = "audio/mpeg"
		default:
			return result{}, invalid
		}
	default:
		return result{}, invalid
	}
	return result{State: "ready", Type: typ, Data: data}, nil
}
