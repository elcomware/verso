package project

import "regexp"

type ImageSource struct {
	Digest      string `json:"digest"`
	Working     string `json:"working"`
	Revision    int    `json:"revision"`
	Size        int    `json:"size"`
	MIME        string `json:"mime"`
	Source      string `json:"source"`
	Author      string `json:"author"`
	License     string `json:"license"`
	Attribution string `json:"attribution"`
	Clearance   string `json:"clearance"`
}

var imageDigest = regexp.MustCompile("^[a-f0-9]{64}$")

func validImages(rows []ImageSource) bool {
	if len(rows) > 128 {
		return false
	}
	for _, r := range rows {
		if !imageDigest.MatchString(r.Digest) || !imageDigest.MatchString(r.Working) || r.Revision < 1 || r.Revision > 2147483647 || r.Size < 1 || r.Size > 20<<20 || r.MIME != "image/jpeg" && r.MIME != "image/png" && r.MIME != "image/webp" || r.Clearance != "confirmed" && r.Clearance != "relink" || len(r.Source) > 2048 || len(r.Author) > 2048 || len(r.License) > 2048 || len(r.Attribution) > 2048 {
			return false
		}
	}
	return true
}
