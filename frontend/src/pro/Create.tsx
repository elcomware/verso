import { useState, useEffect } from 'react'
import { Plus, ListOrdered, GalleryHorizontalEnd } from 'lucide-react'
import { blankPage, createProject, type Project } from '../model'
import type { Layer } from '../layers'
import type { Nav } from './types'
import { Dialog } from './UI'
const cats = [
  'Popular',
  'Operations & Process',
  'People & Org',
  'IT & Cloud',
  'Risk & Compliance',
  'Clinical & Care',
  'Strategy & Planning',
  'Projects & Ideation',
]
export const kinds = [
  'Blank',
  'Genogram',
  'Flowchart',
  'Org Chart',
  'Mind Map',
  'Brainstorming',
  'Kanban',
  'Gantt Chart',
  'Monthly Timeline',
  'SWOT Analysis',
  'Infographic',
  'Carousel',
]
const descriptions = [
  'Start from scratch',
  'Family · clinical',
  'Decisions & paths',
  'People & teams',
  'Branching ideas',
  'Idea capture',
  'Boards & swimlanes',
  'Timeline & dependencies',
  'Month-by-month plan',
  'Four-quadrant strategy',
  'Explain a process',
  'One idea per slide',
]
const groups = [
  '1234567',
  '25',
  '1345',
  '1235',
  '367',
  '67',
  '1347',
  '167',
  '167',
  '46',
  '1234567',
  '1234567',
]
const prompts = [
  '',
  'Parent A|Parent B|Child A|Child B|Child C',
  'Request|Approved?|Return for changes|Publish',
  'Director|Operations|Programmes|Finance',
  'Campaign|Audience|Message|Budget|Channels',
  'Interview a customer|Show the process|Explain the benefit|Share an example|Ask a question|Review the results',
  'Research|Draft the post|Proofread|Publish to channels|Prepare the report|Archive',
  'Discovery|Drafting|Review|Publication',
  'Research|Design|Launch|Review',
  'Strong local network|Limited staff time|New partnerships|Seasonal demand',
]
const colours = ['#214842', '#BB462A', '#C58D38', '#536177']
export function diagram(
  mode: number,
  name: string,
  rows: string[],
  month = 0,
  symbols: number[] = [1, 2, 1, 0, 2],
): Project {
  const p = blankPage(),
    layers: Layer[] = []
  const shape = (
    x: number,
    y: number,
    w: number,
    h: number,
    ink: string,
    kind: Layer['kind'] = 'box',
    angle = 0,
  ) =>
    layers.push({
      id: 'shape-' + layers.length,
      kind,
      x,
      y,
      w,
      h,
      ink,
      angle,
      name: kind === 'line' ? 'Connector' : 'Panel',
    })
  const label = (
    s: string,
    x: number,
    y: number,
    w: number,
    size = 31,
    ink = '#1D3334',
    align: Layer['align'] = 'center',
  ) =>
    layers.push({
      id: 'copy-' + layers.length,
      kind: 'text',
      x,
      y,
      w,
      h: 0.08,
      face: 'DM',
      bold: true,
      align,
      size: Math.min(size, Math.max(15, Math.floor((1080 * w) / (0.59 * Math.max(s.length, 1))))),
      ink,
      en: s,
      fr: s,
      name: s.slice(0, 50),
    })
  const card = (v: string, x: number, y: number, w: number, i: number) => {
    shape(x, y, w, 0.105, colours[i % 4])
    label(v, x + 0.01, y + 0.039, w - 0.02, 32, '#FFFFFF')
  }
  const line = (x: number, y: number, w: number, h: number) =>
    shape(x, y, Math.max(w, 0.01), h, '#A8ABA3', 'line')
  if (mode) {
    shape(0.058, 0.065, 0.09, 0.009, '#C94A26')
    label(kinds[mode].toUpperCase(), 0.18, 0.056, 0.75, 24, '#9D3E26', 'left')
    label(name, 0.055, 0.122, 0.89, 67, '#1B3032', 'left')
    if (mode === 1) {
      const member = (x: number, y: number, i: number) => {
        const type = symbols[i] ?? 0
        const size = type === 0 ? 0.087 : 0.115
        shape(
          x - size / 2,
          y - size * 0.4,
          size,
          size * 0.8,
          i < 2 ? colours[0] : colours[1],
          type === 2 ? 'ellipse' : 'box',
          type === 0 ? 45 : 0,
        )
        label(rows[i], x - 0.145, y + 0.077, 0.29, 27)
      }
      line(0.29, 0.345, 0.42, 0.004)
      line(0.495, 0.346, 0.01, 0.234)
      line(0.2, 0.58, 0.6, 0.004)
      member(0.29, 0.345, 0)
      member(0.71, 0.345, 1)
      for (let i = 0; i < 3; i++) {
        const x = 0.2 + 0.3 * i
        line(x - 0.005, 0.58, 0.01, 0.131)
        member(x, 0.711, i + 2)
      }
    } else if (mode === 3 || mode === 2) {
      card(rows[0], 0.31, 0.295, 0.38, 0)
      line(0.495, 0.4, 0.01, 0.181)
      const start = mode === 2 ? 2 : 1,
        n = rows.length - start
      if (mode === 2) {
        shape(0.438, 0.44, 0.124, 0.099, '#E9D9B7', 'box', 45)
        label(rows[1], 0.42, 0.479, 0.16, 25)
      }
      line(0.5 - (0.45 * (n - 1)) / n, 0.58, (0.9 * (n - 1)) / n, 0.004)
      rows.slice(start).forEach((v, i) => {
        const x = 0.05 + (0.9 * (i + 0.5)) / n
        line(x - 0.005, 0.58, 0.01, 0.12)
        card(v, x - 0.41 / n, 0.7, 0.82 / n, i + 1)
        if (mode === 2) label(i ? 'YES' : 'NO', x + 0.01, 0.628, 0.12, 20)
      })
    } else if (mode === 4) {
      ;[
        [0.5, 0.3],
        [0.5, 0.8],
        [0.2, 0.55],
        [0.8, 0.55],
      ].forEach(([x, y], i) => {
        line(
          Math.min(x, 0.5),
          Math.min(y, 0.55),
          Math.max(0.01, Math.abs(x - 0.5)),
          Math.max(0.004, Math.abs(y - 0.55)),
        )
        card(rows[i + 1], x - 0.133, y - 0.052, 0.266, i)
      })
      card(rows[0], 0.37, 0.5, 0.26, 0)
    } else if (mode === 5 || mode === 9) {
      rows.forEach((v, i) => {
        const x = 0.055 + (i % 2) * 0.455,
          y = 0.26 + Math.floor(i / 2) * (mode === 5 ? 0.202 : 0.292)
        shape(
          x,
          y,
          0.428,
          mode === 5 ? 0.172 : 0.267,
          ['#E7EEE7', '#F5E6DA', '#F4ECCE', '#E4EAF0'][i % 4],
        )
        label(
          mode === 9 ? ['Strengths', 'Weaknesses', 'Opportunities', 'Threats'][i] : '0' + (i + 1),
          x + 0.03,
          y + 0.033,
          0.36,
          32,
          colours[i % 4],
          'left',
        )
        label(v, x + 0.03, y + 0.1, 0.36, 28, '#1F3233', 'left')
      })
    } else if (mode === 6) {
      ;['To do', 'In progress', 'Done'].forEach((v, i) => {
        const x = 0.055 + i * 0.301
        shape(x, 0.26, 0.285, 0.56, '#EAEDE9')
        card(v, x, 0.26, 0.285, i)
        for (let j = 0; j < 2; j++) {
          shape(x + 0.014, 0.39 + j * 0.2, 0.257, 0.17, '#FFFFFF')
          label(rows[i * 2 + j], x + 0.026, 0.45 + j * 0.2, 0.23, 26)
        }
      })
    } else if (mode === 7) {
      for (let i = 0; i < 4; i++) {
        label('Week ' + (i + 1), 0.35 + i * 0.15, 0.273, 0.14, 22)
        line(0.35 + i * 0.15, 0.32, 0.002, 0.53)
      }
      rows.forEach((v, i) => {
        label(v, 0.055, 0.375 + i * 0.126, 0.28, 29, '#1F3233', 'left')
        shape(0.361 + i * 0.15, 0.362 + i * 0.126, i < 3 ? 0.21 : 0.129, 0.053, colours[i])
        if (i < 3) line(0.515 + i * 0.15, 0.415 + i * 0.126, 0.003, 0.075)
      })
    } else if (mode === 8) {
      line(0.277, 0.328, 0.005, 0.46)
      rows.forEach((v, i) => {
        let y = 0.3 + i * 0.145
        label(
          new Date(2026, month + i).toLocaleString('en', { month: 'long' }),
          0.041,
          y + 0.029,
          0.204,
          28,
        )
        shape(0.26, y + 0.03, 0.04, 0.032, colours[i], 'ellipse')
        card(v, 0.335, y, 0.58, i)
      })
    }
    p.layers = layers
    p.en.caption = p.fr.caption = [name, ...rows].join('\n')
  }
  return { ...createProject(), name, pages: [p] }
}
// Build previews from the layers the user will edit.
const examples = prompts.map((prompt, i) =>
  i ? diagram(i, kinds[i], prompt.split('|')).pages[0].layers : [],
)
function Preview({ index }: { index: number }) {
  if (!index || index >= 10) {
    const Icon = index === 10 ? ListOrdered : index === 11 ? GalleryHorizontalEnd : Plus
    return (
      <Icon aria-hidden style={{ width: 46, height: 46, strokeWidth: 1.3, color: colours[index % 4] }} />
    )
  }
  return (
    <svg aria-hidden viewBox="0 0 1000 695" style={{ height: 114, width: '95%' }}>
      {examples[index]?.slice(3).map((l) => {
        const x = (l.x ?? 0) * 1000,
          y = ((l.y ?? 0) - 0.21) * 1000,
          w = (l.w ?? 0) * 1000,
          h = (l.h ?? 0) * 1000
        if (l.kind === 'ellipse')
          return <ellipse key={l.id} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill={l.ink} />
        if (l.kind === 'text') {
          const length = Math.min(w * 0.82, Math.max(42, (l.en?.length ?? 0) * 15))
          return (
            <rect
              key={l.id}
              x={l.align === 'left' ? x : x + (w - length) / 2}
              y={y + 4}
              width={length}
              height={14}
              rx={7}
              fill={l.ink}
              opacity={0.7}
            />
          )
        }
        return (
          <rect
            key={l.id}
            x={x}
            y={y}
            width={w}
            height={Math.max(7, h)}
            rx={l.kind === 'line' ? 0 : 9}
            transform={'rotate(' + (l.angle || 0) + ' ' + (x + w / 2) + ' ' + (y + h / 2) + ')'}
            fill={l.ink}
          />
        )
      })}
    </svg>
  )
}
export function Create({
  newBlank,
  go,
  open,
  starter,
}: {
  newBlank: () => void
  starter?: { id: number } | null
  go: Nav
  open: (p: Project) => void
}) {
  const [symbols, setSymbols] = useState([1, 2, 1, 0, 2])
  const [cat, C] = useState(0),
    [q, Q] = useState(''),
    [mode, M] = useState(0),
    [name, N] = useState(''),
    [rows, R] = useState<string[]>([]),
    [month, monthSet] = useState(new Date().getMonth())
  useEffect(() => {
    if (starter) pick(starter.id)
  }, [starter])
  function pick(i: number) {
    if (i === 0) return newBlank()
    if (i >= 10) return go(i === 10 ? 'info' : 'quick')
    N(kinds[i])
    M(i)
    R(prompts[i].split('|'))
  }
  return (
    <>
      <div className="sx diagram-search">
        <span className="diagram-title">Diagram type</span>
        <div className="spacer" />
        <input value={q} onChange={(e) => Q(e.target.value)} aria-label="Search diagram types" placeholder="Search diagrams" />
      </div>
      <label className="create-category">
        Category
        <select value={cat} onChange={(e) => C(Number(e.target.value))}>
          {cats.map((name, i) => <option value={i} key={name}>{name}</option>)}
        </select>
      </label>
      <div className="s-tabs">
        {cats.map((s, i) => (
          <button className={cat === i ? 'sel' : ''} key={s} onClick={() => C(i)}>
            {s}
          </button>
        ))}
      </div>
      {!kinds.some(
        (s, i) =>
          i > 0 && i < 10 && (!cat || groups[i].includes(String(cat))) &&
          (s + descriptions[i]).toLowerCase().includes(q.toLowerCase()),
      ) && (
        <p>
          No matching designs.{' '}
          <button
            className="sb"
            onClick={() => {
              C(0)
              Q('')
            }}
          >
            Show all
          </button>
        </p>
      )}
      <div className="s-cards">
        {kinds.map((s, i) => {
          return i > 0 && i < 10 && (!cat || groups[i].includes(String(cat))) &&
            (s + descriptions[i]).toLowerCase().includes(q.toLowerCase()) ? (
            <button key={s} onClick={() => pick(i)}>
              <div
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  height: 134,
                  background: ['#f5f5f3', '#fcf6f1', '#f1f5fb', '#f8f6f2', '#f2f6f4'][i % 5],
                }}
              >
                <Preview index={i} />
              </div>
              <b>{s}</b>
              <small>{descriptions[i]}</small>
            </button>
          ) : null
        })}
      </div>
      {mode > 0 && (
        <Dialog title={kinds[mode]} close={() => M(0)}>
          <p>Edit the entries below, then adjust individual objects on the canvas.</p>
          <input
            style={{ width: '100%' }}
            aria-label="Title"
            maxLength={48}
            value={name}
            onChange={(e) => N(e.target.value)}
          />
          {mode === 8 && (
            <select
              aria-label="Starting month"
              value={month}
              onChange={(e) => monthSet(+e.target.value)}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i}>
                  {new Date(2026, i).toLocaleString('en', { month: 'long' })}
                </option>
              ))}
            </select>
          )}
          {rows.map((v, i) => (
            <div className="srow" key={i}>
              {mode === 9
                ? ['Strengths', 'Weaknesses', 'Opportunities', 'Threats'][i]
                : mode === 6
                  ? ['To do', 'In progress', 'Done'][Math.floor(i / 2)]
                  : i + 1}
              <input
                style={{ flex: 1, minWidth: 0 }}
                value={v}
                aria-label={'Entry ' + (i + 1)}
                maxLength={42}
                onChange={(e) => R(rows.map((u, j) => (j === i ? e.target.value : u)))}
              />
              {mode === 1 && (
                <select
                  aria-label={'Symbol ' + (i + 1)}
                  value={symbols[i]}
                  onChange={(e) => setSymbols(symbols.map((n, j) => (j === i ? +e.target.value : n)))}
                >
                  <option value={0}>Diamond</option>
                  <option value={1}>Square</option>
                  <option value={2}>Circle</option>
                </select>
              )}
            </div>
          ))}
          <button
            className="sb dark"
            style={{ marginTop: 16 }}
            disabled={!name.trim() || rows.some((r) => !r.trim())}
            onClick={() => open(diagram(mode, name, rows, month, symbols))}
          >
            Open in editor
          </button>
        </Dialog>
      )}
    </>
  )
}
