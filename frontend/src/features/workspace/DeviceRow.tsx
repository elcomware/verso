import { ActionIcon } from '../../ui/ActionIcon'
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function DeviceRow({ title, note, icon: Icon, children, className = '' }: {
  title: string; note: string; icon?: LucideIcon; children?: ReactNode; className?: string
}) {
  return <div className={className?'ds-row '+className:'ds-row'}>
    {Icon && <i><ActionIcon icon={Icon} size={18}/></i>}
    <span><strong>{title}</strong><small>{note}</small></span>
    {children}
  </div>
}
