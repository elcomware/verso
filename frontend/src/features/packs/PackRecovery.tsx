import { usePolicy } from '../../app/Policy'

const reasons = {
  refund: ['Refund reported', 'Remboursement signalé'],
  expired: ['Annual licence expired', 'Licence annuelle expirée'],
  inactive: ['Annual licence inactive', 'Licence annuelle inactive'],
  retry: ['Verification pending', 'Vérification en attente'],
} as const
export type Issue = keyof typeof reasons

export function PackRecovery({ name }: { name: string }) {
  const { fr, rules, packIssues } = usePolicy()
  const reason = packIssues[name]
  if (!reason || !Object.prototype.hasOwnProperty.call(reasons, reason)) return null
  return (
    <div className="pack-recovery" lang={fr ? 'fr' : 'en'}>
      <strong>
        {name.slice(5)} · {reasons[reason][fr ? 1 : 0]}
      </strong>
      <span>
        {rules?.[name] === 1
          ? fr
            ? 'Votre offre inclut toujours ce pack.'
            : 'Your plan still includes this pack.'
          : fr
            ? 'Vos créations sont conservées. L’accès à ce pack est suspendu pour les nouvelles créations.'
            : 'Your saved projects are safe. Access to this pack is paused for new content.'}
      </span>
    </div>
  )
}
