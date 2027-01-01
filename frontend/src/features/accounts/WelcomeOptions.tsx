import { Check, ChevronDown, CircleHelp, Globe, type LucideIcon } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { useDisplayMode } from '../workspace/DisplayMode'

function Choice<T extends string>({
  title,
  label,
  value,
  options,
  choose,
  icon: Icon,
  separateAutomatic = false,
}: {
  title: string
  label: string
  value: string
  icon: LucideIcon
  separateAutomatic?: boolean
  options: readonly (readonly [T, LucideIcon | null, string])[]
  choose: (value: T) => void
}) {
  const [open, toggle] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const items = () =>
    Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]') ?? [])
  function close() {
    toggle(false)
    trigger.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    const buttons = items()
    ;(buttons.find((b) => b.getAttribute('aria-checked') === 'true') ?? buttons[0])?.focus()
    function dismiss(e: Event) {
      if (!root.current?.contains(e.target as Node)) toggle(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [open])
  return (
    <div
      className="welcome-choice"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault()
          e.stopPropagation()
          close()
          return
        }
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
        e.preventDefault()
        if (!open) {
          toggle(true)
          return
        }
        const buttons = items(),
          at = buttons.indexOf(document.activeElement as HTMLButtonElement)
        buttons[
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? buttons.length - 1
              : (at + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
        ]?.focus()
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={title}
        aria-haspopup="menu"
        ref={trigger}
        onClick={() => toggle(!open)}
      >
        <Icon size={17} />
        {label}
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="welcome-menu" role="menu" aria-label={title}>
          <strong>{title}</strong>
          {options.map(([key, Mark, name]) => (
            <Fragment key={key}>
            {separateAutomatic && key === 'auto' && <div className="welcome-divider" role="separator" />}
            <button
              type="button"
              role="menuitemradio"
              tabIndex={-1}
              aria-checked={key === value}
              onClick={() => {
                choose(key)
                close()
              }}
            >
              {Mark && <Mark size={16} />}
              {name}
              {key === value && <Check size={15} />}
            </button>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  )
}

export function WelcomeOptions({
  fr,
  language,
  change,
  help,
}: {
  fr: boolean
  language: string
  change: (v: string) => void
  help: () => void
}) {
  const mode = useDisplayMode(fr)
  const [, Icon, label] = mode.options.find(([v]) => v === mode.selected)!
  return (
    <>
      <footer className="welcome-options">
        <Choice
          title={fr ? 'Langue' : 'Language'}
          label={fr ? 'Français' : 'English'}
          icon={Globe}
          separateAutomatic
          value={language}
          choose={change}
          options={[
            ['en', null, 'English'],
            ['fr', null, 'Français'],
            ['auto', null, fr ? 'Langue du système' : 'Use system language'],
          ]}
        />
        <Choice
          title={mode.title}
          label={label}
          value={mode.selected}
          icon={Icon}
          choose={mode.choose}
          options={[mode.options[1], mode.options[2], mode.options[0]]}
        />
        <button type="button" onClick={help}>
          <CircleHelp size={17} />
          {fr ? 'Aide' : 'Help'}
        </button>
      </footer>
      {mode.warning && <small role="status">{mode.warning}</small>}
    </>
  )
}
