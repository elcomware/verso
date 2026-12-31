import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function DeviceRow({ title, note, icon: Icon, children }: {
  title: string; note: string; icon?: LucideIcon; children?: ReactNode
}) {
  return <div className="ds-row">
    {Icon && <i><Icon aria-hidden size={18}/></i>}
    <span><strong>{title}</strong><small>{note}</small></span>
    {children}
  </div>
}
