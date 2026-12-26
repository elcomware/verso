import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import { minDimension, maxDimension, validFormat } from '../formats'
import { targetOf, placement, reviewRequired, ruleFor } from '../placement'
export { targetOf } from '../placement'
import { Check, ChevronDown, Globe2, Instagram, Youtube, Music2 } from 'lucide-react'
import { platforms, formats, formatInfo, type Format, type Platform, type Project } from '../model'
import './platformPicker.css'

// These are editing presets, not a list of connected posting accounts.
// All seven sizes remain available when someone needs a different crop.
const preferred: Record<Platform, Format[]> = {
  Instagram: ['portrait', 'square', 'story'],
  Facebook: ['square', 'wide', 'portrait', 'story', 'landscape'],
  LinkedIn: ['portrait', 'wide', 'square', 'landscape', 'cover'],
  TikTok: ['story', 'square', 'landscape'],
  YouTube: ['landscape', 'story', 'square'],
  X: ['landscape', 'square', 'wide', 'portrait'],
  Pinterest: ['pin', 'square', 'story'],
  Threads: ['portrait', 'square', 'story'],
  WhatsApp: ['story', 'square', 'portrait'],
  Bluesky: ['wide', 'square', 'portrait'],
  Mastodon: ['wide', 'square', 'portrait'],
  Snapchat: ['story'],
  Other: Object.keys(formats) as Format[],
}
const badges: Record<Platform, [string, string]> = {
  Instagram: ['#b63376', ''],
  Facebook: ['#1269d8', 'f'],
  LinkedIn: ['#0a66ac', 'in'],
  TikTok: ['#16171a', ''],
  YouTube: ['#c91919', ''],
  X: ['#15171b', 'X'],
  Pinterest: ['#bb1231', 'P'],
  Threads: ['#232326', '@'],
  WhatsApp: ['#168658', 'W'],
  Bluesky: ['#1674da', 'B'],
  Mastodon: ['#554dd3', 'M'],
  Snapchat: ['#695214', 'S'],
  Other: ['#565c62', ''],
}
export function suggestedFormat(name: Platform, current: Format) {
  return current.startsWith('custom-') || preferred[name].includes(current)
    ? current
    : preferred[name][0]
}
export function Badge({ name }: { name: Platform }) {
  const [color, text] = badges[name]
  const Icon =
    name === 'Instagram' ? Instagram : name === 'TikTok' ? Music2 : name === 'YouTube' ? Youtube : Globe2
  return (
    <span className="platform-mark" aria-hidden="true" style={{ background: color }}>
      {text || <Icon />}
    </span>
  )
}
export function FormatPicker({ p, choose }: { p: Project; choose: () => void }) {
  const platform = targetOf(p)
  const [w, h, size] = formatInfo(p.format)
  const name = platform === 'Other' ? size : platform
  const kind = placement(platform, p.format, p.pages.length)
  return (
    <>
      <button
        className="platform-trigger"
        type="button"
        onClick={choose}
        title="Change platform and size"
        aria-haspopup="dialog"
        aria-label={'Change platform and size · ' + name + ' · ' + w + ' × ' + h}
      >
        <Badge name={platform} />
        <span>{name}</span>
        {platform !== 'Other' && <em>{kind}</em>}
        <ChevronDown />
      </button>
      <i className="pe-sep" />
      <small className="platform-size">
        {w} × {h} px
      </small>
    </>
  )
}
export type Target = { platform: Platform; format: Format }
export function PlatformSettings({
  value,
  set,
  apply,
  pages,
  locale,
}: {
  locale: 'en' | 'fr'
  value: Target
  set: (v: Target) => void
  apply: () => void
  pages: number
}) {
  const { platform, format } = value
  const fr = locale === 'fr'
  const [width, height] = formatInfo(format)
  const [draft, setDraft] = useState<[string, string] | null>(
    format.startsWith('custom-') ? [String(width), String(height)] : null,
  )
  function resize(w: string, h: string) {
    setDraft([w, h])
    const id = 'custom-' + w + 'x' + h
    if (validFormat(id)) set({ platform, format: id })
  }
  const invalid = draft && !validFormat('custom-' + draft[0] + 'x' + draft[1])
  const rule = ruleFor(platform, format, pages)
  const { top, right, bottom, left } = rule.safeInsetsPercent
  const common = preferred[platform]
  const sizes = [...common, ...(Object.keys(formats) as Format[]).filter((f) => !common.includes(f))]
  return (
    <div className="platform-settings">
      <label>
        {fr ? 'Plateforme' : 'Platform'}
        <span className="platform-select">
          <Badge name={platform} />
          <select
            aria-label="Design platform"
            value={platform}
            onChange={(e) => {
              const next = e.target.value as Platform
              set({ platform: next, format: draft ? format : suggestedFormat(next, format) })
            }}
          >
            {platforms.map((name) => (
              <option value={name} key={name}>
                {name === 'Other' ? (fr ? 'Autre plateforme' : 'Other platform') : name}
              </option>
            ))}
          </select>
          <ChevronDown />
        </span>
      </label>
      <div className="size-mode" role="group" aria-label={fr ? 'Choix du format' : 'Size options'}>
        <button
          type="button"
          aria-pressed={!draft}
          onClick={() => {
            setDraft(null)
            if (format.startsWith('custom-')) set({ platform, format: common[0] })
          }}
        >
          {fr ? 'Formats' : 'Presets'}
        </button>
        <button
          type="button"
          aria-pressed={!!draft}
          onClick={() => {
            if (!draft) resize(String(width), String(height))
          }}
        >
          {fr ? 'Sur mesure' : 'Custom size'}
        </button>
      </div>
      {draft ? (
        <div className="size-entry">
          <label>
            {fr ? 'Largeur' : 'Width'} (px)
            <input
              type="number"
              inputMode="numeric"
              min={minDimension}
              max={maxDimension}
              value={draft[0]}
              aria-invalid={!!invalid}
              aria-describedby="dimension-hint"
              onChange={(e) => resize(e.target.value, draft[1])}
            />
          </label>
          <button
            type="button"
            aria-label={fr ? 'Permuter les dimensions' : 'Swap dimensions'}
            onClick={() => resize(draft[1], draft[0])}
          >
            <ArrowLeftRight />
          </button>
          <label>
            {fr ? 'Hauteur' : 'Height'} (px)
            <input
              type="number"
              inputMode="numeric"
              min={minDimension}
              max={maxDimension}
              value={draft[1]}
              aria-invalid={!!invalid}
              aria-describedby="dimension-hint"
              onChange={(e) => resize(draft[0], e.target.value)}
            />
          </label>
          <p id="dimension-hint" role={invalid ? 'alert' : undefined}>
            {fr
              ? 'Entrez de 128 à 4 096 pixels entiers par côté. Rapport maximal de 4 pour 1.'
              : 'Use whole pixels from 128 to 4,096 per side. The longer side can be up to four times the shorter side.'}
          </p>
        </div>
      ) : (
        <div className="platform-dimensions" role="group" aria-label="Canvas sizes">
          <strong>
            {platform === 'Other'
              ? fr
                ? 'Tous les formats'
                : 'All sizes'
              : (fr ? 'Pour ' : 'For ') + platform}
          </strong>
          {sizes.map((size, idx) => {
            const [w, h] = formatInfo(size)
            return (
              <div key={size}>
                {idx === common.length && <strong>{fr ? 'Autres formats' : 'Other sizes'}</strong>}
                <button
                  type="button"
                  className="format"
                  data-size={size}
                  aria-pressed={size === format}
                  onClick={() => set({ platform, format: size })}
                >
                  <i>
                    <span
                      style={{ width: (20 * w) / Math.max(w, h), height: (20 * h) / Math.max(w, h) }}
                    />
                  </i>
                  <b>{placement(platform, size)}</b>
                  <small>
                    {w} × {h}
                  </small>
                  {size === format && <Check />}
                </button>
              </div>
            )
          })}
        </div>
      )}
      {!invalid && (
        <div className="placement-guide">
          {reviewRequired(rule) && (
            <p role="alert">
              {fr
                ? 'Ce guide doit être révisé. Vérifiez le cadrage sur la plateforme.'
                : 'This guide is due for review. Check the crop in the destination app.'}
            </p>
          )}
          <details>
            <summary>
              {fr ? 'Zone de sécurité' : 'Safe area'} · {rule.width} × {rule.height} px
            </summary>
            <p>
              {fr
                ? 'Marges en % (haut, droite, bas, gauche)'
                : 'Margins in % (top, right, bottom, left)'}{' '}
              · {[top, right, bottom, left].join(' / ')}
            </p>
            <p>
              {fr ? 'Guide Studio' : 'Studio guide'} v{rule.version} · {rule.checkedOn} ·{' '}
              {rule.route === 'manual-handoff'
                ? fr
                  ? 'Envoi manuel'
                  : 'Manual handoff'
                : fr
                  ? 'Export de fichier'
                  : 'File export'}
            </p>
          </details>
        </div>
      )}
      <p>
        {fr
          ? 'Seul le visuel change. Choisissez les comptes dans le calendrier.'
          : 'Changes the design only. Choose publishing accounts in Planner.'}
      </p>
      <footer>
        <button className="gold" type="button" disabled={!!invalid} onClick={apply}>
          {fr
            ? pages === 1
              ? 'Appliquer au visuel'
              : 'Appliquer aux ' + pages + ' pages'
            : 'Apply to ' + (pages === 1 ? 'design' : pages + ' pages')}
        </button>
      </footer>
    </div>
  )
}
