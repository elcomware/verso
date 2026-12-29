import { optionKey } from '../animation/motionAccess'
import { Blend, Focus, ListStart, MoveRight, Pause } from 'lucide-react'
import { isPreset, presets } from '../animation/brandMotion'
import type { Timing } from '../animation/timing'

const icons = [Pause, Blend, ListStart, MoveRight, Focus]
const english = ['Still', 'Fade', 'Line reveal', 'Slide', 'Focus shift']
const french = ['Fixe', 'Fondu', 'Par ligne', 'Glissement', 'Mise au point']
const full = ['None', 'Fade', 'Rise', 'Zoom'] as const
const fullFr = ['Aucun', 'Fondu', 'Montée', 'Zoom']

export function BrandPresets({
  fr,
  title,
  timing,
  change,
}: {
  fr: boolean
  title: boolean
  timing: Timing
  change: (effect: Timing['effect']) => void
}) {
  const active = isPreset(timing.effect)
  return (
    <div className="pm-brand">
      <div role="group" aria-label={fr ? 'Effets du titre' : 'Headline effects'}>
        {presets.map((effect, i) => {
          const Icon = icons[i]
          return (
            <button
              data-access={optionKey('motion.scene',effect)} key={effect}
              type="button"
              aria-pressed={timing.effect === effect}
              disabled={effect !== 'Still' && !title}
              onClick={() => change(effect)}
            >
              <Icon aria-hidden size={17} />
              {(fr ? french : english)[i]}
            </button>
          )
        })}
      </div>
      <small>
        {title
          ? fr
            ? 'Ces effets animent le titre. Le logo et le texte restent fixes.'
            : 'These effects animate the headline. Logo and body stay in place.'
          : fr
            ? 'Ajoutez un titre visible pour animer la scène.'
            : 'Add a visible headline to animate this scene.'}
      </small>
      <label>
        <span>{fr ? 'Image entière' : 'Whole frame'}</span>
        <select
          value={active ? '' : timing.effect}
          onChange={(e) => change(e.target.value as Timing['effect'])}
        >
          <option disabled value="">
            {fr ? 'Désactivé' : 'Off'}
          </option>
          {full.map((name, i) => (
            <option data-access={optionKey('motion.scene',name)} key={name} value={name}>
              {fr ? fullFr[i] : name}
            </option>
          ))}
        </select>
      </label>
      {!active && (timing.keys.length > 0 || ['Rise', 'Zoom'].includes(timing.effect)) && (
        <small>
          {fr
            ? 'Le mouvement de l’image entière déplace aussi le texte et le logo.'
            : 'Whole-frame motion also moves text and logos.'}
        </small>
      )}
      {active && timing.keys.length === 0 && (
        <small>
          {fr
            ? 'Sélectionnez un effet d’image entière pour utiliser les images clés du zoom.'
            : 'Choose a whole-frame effect to use zoom keyframes.'}
        </small>
      )}
      {active && timing.keys.length > 0 && (
        <small>
          {fr
            ? 'Les images clés du zoom sont conservées et suspendues.'
            : 'Zoom keyframes are preserved and paused.'}
        </small>
      )}
    </div>
  )
}
