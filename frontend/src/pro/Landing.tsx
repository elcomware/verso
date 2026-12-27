import { features } from '../features/release'
import { PlanList } from '../features/plans/PlanList'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  CircleCheck,
  CirclePlay,
  Copy,
  Globe,
  Menu,
  Monitor,
  MousePointer2,
  Play,
  Smartphone,
  AlignLeft,
  Pause,
} from 'lucide-react'
import { Dialog, Mark, Network } from './UI'
import { Art, stock, gallery } from './Art'
import type { Nav, View } from './types'
import './landing.css'
const studioTour = [
  [
    'coast',
    'Choose a starting point',
    'Open a finished design or paste an outline into Quick create. Your headings become editable pages.',
  ],
  [
    'casa',
    'Change the look',
    'Choose a brand kit or keep the colours and type in the template. Your own photographs stay on this device.',
  ],
  [
    'detail',
    'Edit the words',
    'Double-click any title to change the text. Select a word to style it. Move the whole layer with the handles.',
  ],
  [
    'film',
    'Switch to motion',
    'Set the length of each scene, review the sequence and check the safe area before exporting.',
  ],
  [
    'offer',
    'Review every page',
    'Check page order and captions. You can save an editable copy as well as the images.',
  ],
  [
    'final',
    'Plan the release',
    'Choose a destination and time. Use a reminder, or review and confirm an automatic post for a connected channel.',
  ],
].filter(([id]) => (features.video || id !== 'film') && (features.planner || id !== 'final'))
function Tour({ close }: { close: () => void }) {
  const [tick, set] = useState(0),
    [playing, play] = useState(true)
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => set((s) => Math.min(92, s + 1)), 1000)
    return () => clearInterval(timer)
  }, [playing])
  const [id, title, desc] = studioTour[Math.min(studioTour.length - 1, Math.floor(tick * studioTour.length / 92))]
  return (
    <Dialog title="Studio tour" close={close}>
      <div style={{ maxHeight: '44vh', height: 365, aspectRatio: '4/5', margin: 'auto' }}>
        <Art id={id} />
      </div>
      <h3 style={{ marginTop: 18 }}>{title}</h3>
      <p>{desc}</p>
      <div className="sx">
        <button
          className="iconbtn"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => {
            if (tick === 92) {
              set(0)
              play(true)
            } else play(!playing)
          }}
        >
          {playing && tick < 92 ? <Pause /> : <Play />}
        </button>
        <input
          style={{ flex: 1 }}
          type="range"
          aria-label="Tour time"
          min="0"
          max="92"
          value={tick}
          onChange={(e) => set(+e.target.value)}
        />
        <small>
          {Math.floor(tick / 60)}:{String(tick % 60).padStart(2, '0')} / 1:32
        </small>
      </div>
    </Dialog>
  )
}
const links: Record<string, [string, View][]> = {
  Product: [
    ['Quick create', 'quick'],
    ['Design studio', 'home'],
    ['Infographics', 'info'],
    ['Brand kits', 'brand'],
    ['Planner', 'planner'],
  ],
  Resources: [
    ['Industry packs', 'packs'],
    ['Image library', 'media'],
    ['Shortcuts & help', 'help'],
  ],
}
export function Landing({
  go,
  start,
  account,
  windows,
}: {
  go: Nav
  start: (id: string) => void
  account: () => void
  windows?: React.ReactNode
}) {
  const [menu, drop] = useState(''),
    [tour, watch] = useState(false),
    [mobile, toggle] = useState(false),
    [about, show] = useState('')
  const nav = ['Product', 'Templates', 'Brand kits', ...(features.plans ? ['Pricing'] : []), 'Resources']
  return (
    <div
      className="ss launch"
      onClick={() => drop('')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          drop('')
          toggle(false)
        }
      }}
    >
      {windows && <div className="launch-native">{windows}</div>}
      <div className="launch-top">
        <div className="launch-bound">
          <div className="launch-head">
            <Mark size={37} />
            <section className={mobile ? 'expanded' : ''}>
              {nav.map((n) => (
                <div key={n} style={{ position: 'relative' }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      if (links[n]) drop(menu === n ? '' : n)
                      else if (n === 'Templates') go('templates')
                      else if(n==='Brand kits')go('brand')
                      else show(n)
                    }}
                    aria-expanded={links[n] ? menu === n : undefined}
                  >
                    {n}
                    {links[n] && <ChevronDown size={14} />}
                  </button>
                  {menu === n && (
                    <div className="smenu">
                      {links[n].filter(([, v]) => (features.planner || v !== 'planner') && (features.packs || v !== 'packs')).map(([label, v]) => (
                        <button key={v} onClick={() => go(v)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </section>
            <div className="sx">
              {features.teams && <button onClick={account}>
                <b>Sign in</b>
              </button>}
              <button onClick={() => go('home')} className="sb dark">
                {features.plans ? 'Start free' : 'Open Studio'} <ArrowUpRight size={17} />
              </button>
              <button className="landing-menu" aria-label="Menu" onClick={() => toggle(!mobile)}>
                <Menu />
              </button>
            </div>
          </div>
          <div className="launch-hero">
            <div className="launch-copy">
              <div className="slabel">Social media design studio</div>
              <h1>
                One campaign.<i>Every format.</i>
              </h1>
              <p>
                Create posts{features.video ? ', carousels and videos' : ' and carousels'} in one workspace.
                <br />
                Keep every version on brand, from the first draft
                <br className="linebreak" /> to the {features.planner ? 'scheduled post' : 'final design'}.
              </p>
              <div className="sx">
                <button className="sb red big" onClick={() => go('home')}>
                  Start designing <ArrowUpRight size={17} />
                </button>
                <button onClick={() => watch(true)} className="tour">
                  <CirclePlay size={22} /> Watch the tour <small>1:32</small>
                </button>
              </div>
              <div className="launch-os">
                <Monitor size={16} /> Desktop <span>·</span>
                <Globe size={16} /> Web <span>·</span>
                <Smartphone size={16} /> Mobile
              </div>
            </div>
            <div className="launch-scene" aria-label="Coastal Forms design preview">
              <div className="rear">
                <img src={stock.veil} alt="" />
                <span>
                  <Play size={15} fill="white" /> 0:15
                </span>
              </div>
              <div className="front">
                <Art id="coast">
                  <div className="text-select">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <span key={i} />
                    ))}
                  </div>
                </Art>
                <div className="context-sample">
                  Cormorant <ChevronDown size={14} />
                  <span />B <i>I</i> <u>U</u>
                  <span />
                  <AlignLeft size={16} />
                  <em />
                </div>
                <div className="cursor">
                  <MousePointer2 fill="#235fda" stroke="white" size={23} />
                  <b>Ama</b>
                </div>
              </div>
              <div className="frontside">
                <Art id="casa">
                  <Copy size={13} style={{ position: 'absolute', right: 10, top: 12 }} />
                </Art>
              </div>
              {features.planner && <div className="scheduled">
                <CircleCheck color="#19845c" size={16} /> Scheduled <span />
                <Network id="instagram" size={19} />
                <Network id="facebook" size={19} />
                <Network id="linkedin" size={19} />
              </div>}
            </div>
          </div>
        </div>
      </div>
      <div className="launch-bound launch-made">
        <div className="sx">
          <h2>Made in Social Studio</h2>
          <span className="spacer" />
          <button onClick={() => go('templates')}>
            Browse templates <ArrowRight size={15} />
          </button>
        </div>
        <div className="launch-samples">
          {['jazz', 'forma', 'field', 'bloom', 'running', 'neroli', 'brick'].filter((id) => features.video || id !== 'running').map((id) => (
            <button
              key={id}
              aria-label={'Edit ' + gallery.find((x) => x[0] === id)?.[1]}
              onClick={() => start(id)}
            >
              <Art id={id} />
            </button>
          ))}
        </div>
      </div>
      {tour && <Tour close={() => watch(false)} />}
      {about && (
        <Dialog title={about} close={() => show('')}>
          {features.plans && about === 'Pricing' ? (
            <>
              <p>Start with Free and keep your projects when you change plans.</p>
              <PlanList compact />
              {features.teams && <button className="sb dark" onClick={account}>
                View account and access
              </button>}
            </>
          ) : (
            <>
              <p>
                Set up a reusable identity for each client. Brand colours, type and logos travel with
                editable projects so collaborators can open a copy on another device.
              </p>
              <button className="sb dark" onClick={() => go('brand')}>
                Explore brand kits <ArrowRight size={16} />
              </button>
            </>
          )}
        </Dialog>
      )}
    </div>
  )
}
