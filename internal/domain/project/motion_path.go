package project

import (
	"math"
	"regexp"
	"strconv"
	"strings"
)

// d attributes only, in the same bounded coordinate space as motionPath.ts.
// Do not accept arbitrary SVG, URLs, styles or embedded markup.
var motionNumber = regexp.MustCompile(`^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?`)
var motionArity = map[byte]int{'M': 2, 'L': 2, 'H': 1, 'V': 1, 'C': 6, 'S': 4, 'Q': 4, 'T': 2, 'A': 7, 'Z': 0}

func validMotionPath(path string) bool {
	if len(path) == 0 || len(path) > 8192 {
		return false
	}
	const ws = " \t\n\r"
	path = strings.TrimLeft(path, ws)
	if len(path) == 0 || (path[0] != 'M' && path[0] != 'm') {
		return false
	}
	inside := func(n float64) bool { return n >= 0 && n <= 1000 }
	var x, y, sx, sy float64
	var cmd byte
	for count := 0; len(path) > 0; count++ {
		if count >= 512 {
			return false
		}
		c := path[0]
		fresh := (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
		if fresh {
			cmd = c
			path = path[1:]
		}
		op := cmd
		rel := op >= 'a' && op <= 'z'
		if rel {
			op -= 'a' - 'A'
		}
		n, ok := motionArity[op]
		if !ok {
			return false
		}
		var a [7]float64
		for j := 0; j < n; j++ {
			path = strings.TrimLeft(path, ws)
			if (j > 0 || !fresh) && strings.HasPrefix(path, ",") {
				path = strings.TrimLeft(path[1:], ws)
			}
			if op == 'A' && (j == 3 || j == 4) {
				if len(path) == 0 || (path[0] != '0' && path[0] != '1') {
					return false
				}
				a[j] = float64(path[0] - '0')
				path = path[1:]
			} else {
				token := motionNumber.FindString(path)
				if len(token) == 0 || len(token) > 32 {
					return false
				}
				value, err := strconv.ParseFloat(token, 64)
				if err != nil {
					return false
				}
				a[j] = value
				path = path[len(token):]
			}
		}
		var dx, dy float64
		if rel {
			dx, dy = x, y
		}
		switch op {
		case 'Z':
			x, y, cmd = sx, sy, 0
		case 'H':
			x = a[0] + dx
		case 'V':
			y = a[0] + dy
		default:
			j := 0
			if op == 'A' {
				if !inside(a[0]) || !inside(a[1]) || math.Abs(a[2]) > 360 {
					return false
				}
				j = 5
			}
			for ; j < n; j += 2 {
				x, y = a[j]+dx, a[j+1]+dy
				if !inside(x) || !inside(y) {
					return false
				}
			}
			if op == 'M' {
				sx, sy = x, y
				cmd = 'L'
				if rel {
					cmd = 'l'
				}
			}
		}
		if !inside(x) || !inside(y) {
			return false
		}
		path = strings.TrimLeft(path, ws)
	}
	return true
}
