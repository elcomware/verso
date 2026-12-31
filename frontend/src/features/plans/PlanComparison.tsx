import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { PlanList } from './PlanList'
import './planComparison.css'

// Choosing a tier only inspects its entitlements. Billing owns verification,
// provider eligibility, preview and purchase controls.
export function PlanComparison({close,manage}:{close:()=>void;manage:()=>void}) {
  const {fr,plan} = usePolicy()
  const t = (en:string, french:string) => fr ? french : en
  const cancel=t('Close','Fermer')
  return <Dialog title={t('Compare plans','Comparer les offres')} width={840} close={close} closeLabel={cancel}>
    <div className="plan-comparison">
      <p>{t(`Your workspace uses ${plan}. Select a plan to review its features without changing your subscription.`,
          `Votre espace utilise ${plan}. Consultez les fonctionnalités des offres sans modifier votre abonnement.`)}</p>
      <PlanList current={plan} compact/>
      <footer>
        <button type="button" className="sb" onClick={manage}>{t('Manage plan','Gérer l’offre')}</button>
        <button type="button" className="sb" onClick={close}>{cancel}</button>
      </footer>
    </div>
  </Dialog>
}
