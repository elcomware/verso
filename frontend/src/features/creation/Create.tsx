import { GalleryBar, GalleryFilter, GalleryReset } from './CreationModes'
import { usePolicy } from '../../app/Policy'
import { useState, useEffect, useMemo } from 'react'
import type { Project } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { fonts } from '../rendering/render'
import { diagram,entries,kinds,frenchKinds,stages,stagesFr,strengths,strengthsFr } from '../catalog/diagrams'
export { diagram,kinds } from '../catalog/diagrams'
import type { Nav } from '../../app/types'
import { Dialog } from '../../ui/UI'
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
const descriptionsFr=['','Famille et liens','Décisions et choix','Équipes et fonctions','Idées reliées','Pistes à explorer',
  'Suivi des tâches','Durée et dépendances','Étapes par mois','Stratégie en quatre axes']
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
  const {fr}=usePolicy()
  const names=fr?frenchKinds:kinds
  const details=fr?descriptionsFr:descriptions
  const lang=fr?'fr':'en'
  const [loaded,ready]=useState(false)
  useEffect(()=>{let live=true;void fonts.then(()=>{if(live)ready(true)});return ()=>{live=false}},[])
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
  const samples=useMemo(()=>Array.from({length:9},(_,n)=>diagram(n+1,names[n+1],entries(n+1,fr),month,undefined,lang).pages[0]),
    [fr,month,loaded])
  const matches=(i:number)=>i>0&&i<10&&(!cat||groups[i].includes(String(cat)))&&
    (names[i]+' '+details[i]).toLowerCase().includes(q.trim().toLowerCase())
  function pick(i: number) {
    if (i === 0) return newBlank()
    if (i >= 10) return go(i === 10 ? 'info' : 'quick')
    N(names[i])
    M(i)
    R(entries(i,fr))
  }
  return (
    <>
      <GalleryBar title={fr?'Modèles de diagrammes':'Diagram templates'}
        search={{label:fr?'Rechercher un diagramme':'Search diagram types',term:q,set:Q}}>
        <GalleryFilter className="create-category" label={fr?'Catégorie':'Category'} value={String(cat)}
          set={v=>C(+v)} options={cats.map((name,i)=>[String(i),fr ?
            ['Toutes les catégories','Opérations et processus','Organisation','Informatique','Risques et conformité','Santé','Stratégie et planification','Projets'][i] :
            i===0?'All categories':name] as const)}/>
      </GalleryBar>
      {!names.some((_,i)=>matches(i)) && <GalleryReset fr={fr} clear={()=>{C(0);Q('')}}/>}
      <div className="s-cards sv-layouts">
        {names.map((s,i)=>matches(i)?<button key={s} onClick={()=>pick(i)}>
          <div><Preview p={samples[i-1]} format="portrait" lang={lang} scale={.38}/></div>
          <strong>{s}</strong>
          <small>{details[i]}</small>
        </button>:null)}
      </div>
      {mode > 0 && (
        <Dialog title={names[mode]} close={() => M(0)}>
          <p>{fr?'Modifiez les éléments ci-dessous, puis ajustez chaque objet sur le canevas.':'Edit the entries below, then adjust individual objects on the canvas.'}</p>
          <input
            style={{ width: '100%' }}
            aria-label={fr?'Titre':'Title'}
            maxLength={48}
            value={name}
            onChange={(e) => N(e.target.value)}
          />
          {mode === 8 && (
            <select
              aria-label={fr?'Premier mois':'Starting month'}
              value={month}
              onChange={(e) => monthSet(+e.target.value)}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i}>
                  {new Date(2026, i).toLocaleString(lang, { month: 'long' })}
                </option>
              ))}
            </select>
          )}
          {rows.map((v, i) => (
            <div className="srow" key={i}>
              {mode === 9
                ? (fr?strengthsFr:strengths)[i]
                : mode === 6
                  ? (fr?stagesFr:stages)[Math.floor(i / 2)]
                  : i + 1}
              <input
                style={{ flex: 1, minWidth: 0 }}
                value={v}
                aria-label={(fr?'Entrée ':'Entry ') + (i + 1)}
                maxLength={42}
                onChange={(e) => R(rows.map((u, j) => (j === i ? e.target.value : u)))}
              />
              {mode === 1 && (
                <select
                  aria-label={(fr?'Symbole ':'Symbol ') + (i + 1)}
                  value={symbols[i]}
                  onChange={(e) => setSymbols(symbols.map((n, j) => (j === i ? +e.target.value : n)))}
                >
                  <option value={0}>{fr?'Losange':'Diamond'}</option>
                  <option value={1}>{fr?'Carré':'Square'}</option>
                  <option value={2}>{fr?'Cercle':'Circle'}</option>
                </select>
              )}
            </div>
          ))}
          <button
            className="sb dark"
            style={{ marginTop: 16 }}
            disabled={!name.trim() || rows.some((r) => !r.trim())}
            onClick={() => open(diagram(mode, name, rows, month, symbols, lang))}
          >
            {fr?'Ouvrir dans l’éditeur':'Open in editor'}
          </button>
        </Dialog>
      )}
    </>
  )
}
