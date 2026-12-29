import { validMotionPath } from './motionPath.ts'

// Read the small SVG drawing subset as plain text. No imported file is
// attached to a document, assigned to an image or handed to a script parser.
export const strokeFileLimit = 512 * 1024
type Matrix = [number, number, number, number, number, number]
const unit: Matrix = [1,0,0,1,0,0]
const fail = (): never => { throw new Error('Unsupported SVG stroke data') }

function mul([a,b,c,d,e,f]: Matrix, [g,h,i,j,k,l]: Matrix): Matrix {
  return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f]
}
const numeric = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y
function scalar(s: string) {
  if (s.length > 32 || !Number.isFinite(+s) || Math.abs(+s) > 1e9) fail()
  return +s
}
function numbers(s: string) {
  const out: number[] = []
  let i = 0
  while (i < s.length) {
    if (/[\s,]/.test(s[i])) { i++; continue }
    numeric.lastIndex = i
    const hit = numeric.exec(s) ?? fail()
    out.push(scalar(hit[0]))
    i += hit[0].length
  }
  return out
}
function operation(name: string, a: number[]): Matrix {
  const [x,y,z] = a
  if (name === 'matrix' && a.length === 6) return a as Matrix
  if (name === 'translate' && (a.length === 1 || a.length === 2)) return [1,0,0,1,x,y ?? 0]
  if (name === 'scale' && (a.length === 1 || a.length === 2)) return [x,0,0,y ?? x,0,0]
  const angle = x * Math.PI / 180
  if (name === 'rotate' && (a.length === 1 || a.length === 3)) {
    const c = Math.cos(angle), s = Math.sin(angle)
    return [c,s,-s,c,(y??0)*(1-c)+(z??0)*s,(z??0)*(1-c)-(y??0)*s]
  }
  if (name === 'skewX' && a.length === 1) return [1,0,Math.tan(angle),1,0,0]
  if (name === 'skewY' && a.length === 1) return [1,Math.tan(angle),0,1,0,0]
  return fail()
}
function transform(source = '') {
  const read = /[\s,]*([a-zA-Z]+)\s*\(([^()]*)\)\s*/y
  let m = unit
  while (read.lastIndex < source.length) {
    const hit = read.exec(source) ?? fail()
    m = mul(m, operation(hit[1], numbers(hit[2])))
  }
  return m
}
const rounded = (value: number) => Math.round(value * 1000) / 1000

// Transform an arc's two basis vectors and recover its principal axes.
// Reflections invert the direction of travel.
function arc(m: Matrix, [rx,ry,angle,large,sweep]: number[]) {
  if (rx<0 || ry<0) fail()
  const t = angle * Math.PI / 180, c = Math.cos(t), s = Math.sin(t)
  const [a,b,u,v] = mul(m, [c*rx,s*rx,-s*ry,c*ry,0,0])
  const xx = a*a+u*u, yy=b*b+v*v, xy=a*b+u*v
  const det = a*v-b*u, major = Math.sqrt((xx+yy+Math.hypot(xx-yy,2*xy))/2)
  const minor = major ? Math.abs(det)/major : 0
  return [rounded(major),rounded(minor),rounded(Math.atan2(2*xy,xx-yy)*90/Math.PI),large,det<0?1-sweep:sweep]
}

function flatten(d: string, m: Matrix) {
  const arity: Record<string,number> = {M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,A:7,Z:0}
  const point = (x:number,y:number) => [rounded(m[0]*x+m[2]*y+m[4]), rounded(m[1]*x+m[3]*y+m[5])]
  let i = 0, x = 0, y = 0, sx = 0, sy = 0, command = '', draw = false
  const paths: string[] = []
  const skip = () => { while (i<d.length && /\s/.test(d[i])) i++ }
  skip()
  if (!/[mM]/.test(d[i] ?? '')) fail()
  while (i<d.length) {
    if (paths.length>=512) fail()
    const fresh = /[a-zA-Z]/.test(d[i])
    if (fresh) command = d[i++]
    const op = command.toUpperCase(), n = arity[op]
    if (n === undefined) fail()
    const a: number[] = []
    for (let k=0;k<n;k++) {
      skip()
      if ((k || !fresh) && d[i] === ',') { i++; skip() }
      if (op==='A' && (k===3 || k===4)) {
        if (d[i]!=='0' && d[i]!=='1') fail()
        a.push(+d[i++])
      } else {
        numeric.lastIndex = i
        const hit = numeric.exec(d) ?? fail()
        a.push(scalar(hit[0]))
        i += hit[0].length
      }
    }
    const relative = op !== command, ox = relative?x:0, oy = relative?y:0
    if (op==='Z') {
      paths.push('Z')
      x=sx; y=sy; command=''
    } else if (op==='H' || op==='V') {
      if (op==='H') x=a[0]+ox
      else y=a[0]+oy
      paths.push('L'+point(x,y).join(' '))
      draw=true
    } else {
      const values = op==='A'?arc(m,a):[]
      for (let j=op==='A'?5:0;j<n;j+=2) {
        x=a[j]+ox; y=a[j+1]+oy
        values.push(...point(x,y))
      }
      paths.push(op+values.join(' '))
      if (op==='M') { sx=x; sy=y; command=relative?'l':'L' }
      else draw=true
    }
    skip()
  }
  const result = paths.join(' ')
  if (!draw || !validMotionPath(result)) fail()
  return result
}

function viewport(attrs: Record<string,string>): Matrix {
  const range = attrs.viewBox ? numbers(attrs.viewBox) : [0,0,
    scalar((attrs.width??'').replace(/px$/,'')), scalar((attrs.height??'').replace(/px$/,''))]
  const [x,y,w,h] = range
  if (range.length!==4 || !(w>0 && h>0)) fail()
  return [1000/w,0,0,1000/h,-1000*x/w,-1000*y/h]
}

export function importStrokes(file: string): string[] {
  if (!file || file.length>strokeFileLimit) fail()
  const xml = file.trim().replace(/^<\?xml\s+[^<>]*\?>/i,'').trim()
  const tags = /<(\/?)([A-Za-z]+)([^<>]*)>/y
  const read = /\s+([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y
  const stack: {name:string; m:Matrix}[] = []
  const result: string[] = []
  let i = 0, total = 0, started = false
  while (i < xml.length) {
    if (xml.startsWith('<!--',i)) {
      const end=xml.indexOf('-->',i+4)
      if(end<0)fail()
      i=end+3
      while (i<xml.length && /\s/.test(xml[i])) i++
      continue
    }
    tags.lastIndex = i
    const [raw,close,name,tail] = tags.exec(xml) ?? fail()
    const empty = tail.endsWith('/')
    const attrs = (empty ? tail.slice(0,-1) : tail).trimEnd()
    const parent = stack.at(-1)
    if (close) {
      if (!parent || name!==parent.name || attrs.trim() || empty) fail()
      stack.pop()
    } else {
      if (!parent ? name!=='svg' || started : !['svg','g'].includes(parent.name) || !['g','path','title','desc'].includes(name)) fail()
      started=true
      if (stack.length>=32) fail()
      const fields: Record<string,string> = Object.create(null)
      read.lastIndex=0
      while (read.lastIndex<attrs.length) {
        const [,attr,a,b] = read.exec(attrs) ?? fail()
        const value = a??b
        if (attr in fields || /^on|(?:^|:)href$|^src$/i.test(attr) || /url\s*\(|&/i.test(value) ||
          (attr==='style' && /transform|display|visibility/i.test(value))) fail()
        fields[attr]=value
      }
      const m = mul(parent?.m ?? viewport(fields), transform(fields.transform))
      if (name==='path') {
        if (!fields.d || result.length>=256) fail()
        const path = flatten(fields.d,m)
        total+=path.length
        if (total>65536) fail()
        result.push(path)
      }
      if (!empty) stack.push({name,m})
    }
    i+=raw.length
    if (!empty && !close && (name==='title' || name==='desc')) {
      i=xml.indexOf('<',i)
      if(i<0)fail()
    }
    while (i<xml.length && /\s/.test(xml[i])) i++
  }
  if (!result.length || stack.length) fail()
  return result
}
