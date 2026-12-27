import { features } from '../release'
import { createPortal } from 'react-dom'
import { useState } from 'react'
import { ArrowUpRight, ShoppingBag } from 'lucide-react'
import { desktop, native, validSandboxCheckout, openCheckout } from '../../platform'
import { usePolicy } from '../../Policy'
import { Dialog } from '../../pro/UI'

export type Annual = {
  release?: { id: string; version: number; revision: string }
  devices?: number
  product: number
  plan: number
  price: number
  currency: string
  annualMinor: number
  url: string
  uses: string
  contents: string
  refund: string
  contentsFr: string
  usesFr: string
  refundFr: string
}

function listed(key: string, o?: Annual): o is Annual {
  if (
    !o ||
    (native && !desktop) ||
    ![o.product, o.plan, o.price, o.annualMinor].every((v) => Number.isSafeInteger(v) && v > 0) ||
    !['USD', 'GBP', 'EUR'].includes(o.currency) ||
    ![o.uses, o.contents, o.refund, o.usesFr, o.contentsFr, o.refundFr].every(
      (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 600,
    )
  )
    return false
  const pack = key.startsWith('pack.')
  if (
    pack
      ? o.devices !== undefined
      : !Number.isSafeInteger(o.devices) || !o.devices || o.devices < 1 || o.devices > 1000
  )
    return false
  return (
    typeof o.url === 'string' &&
    validSandboxCheckout(o.url) &&
    o.url.startsWith(
      'https://checkout.freemius.com/product/' +
        o.product +
        '/plan/' +
        o.plan +
        (pack ? '' : '/licenses/' + o.devices) +
        '/currency/' +
        o.currency.toLowerCase() +
        '/',
    )
  )
}
export function AnnualButton({ offerKey, inspect }: { offerKey: string; inspect?: (name: string) => void }) {
  const { annual, fr } = usePolicy()
  const item = annual?.[offerKey]
  const [selected, select] = useState('')
  const [error, failed] = useState(false)
  if (!features.plans || (!features.packs && offerKey.startsWith('pack.')) || !listed(offerKey, item)) return null
  const pack = offerKey.startsWith('pack.')
  const name = pack ? offerKey.slice(5) : offerKey[0].toUpperCase() + offerKey.slice(1)
  const total = new Intl.NumberFormat(fr ? 'fr-FR' : 'en-US', {
    style: 'currency',
    currency: item.currency,
    currencyDisplay: 'code',
  }).format(item.annualMinor / 100)
  const snapshot = JSON.stringify(item)
  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={name + ' · ' + total + (fr ? ' / an' : ' / year')}
        type="button"
        onClick={() => {
          failed(false)
          select(snapshot)
        }}
      >
        {pack && (
          <>
            <ShoppingBag />
            <strong>{name}</strong>
          </>
        )}
        <span>
          {total} {fr ? '/ an' : '/ year'}
        </span>
        <ArrowUpRight size={15} />
      </button>
      {selected === snapshot &&
        createPortal(
          <Dialog title={name} close={() => select('')} width={500}>
            <div className="pk-terms" lang={fr ? 'fr' : 'en'}>
              <div className="pk-rate">
                <strong>{total}</strong>
                <span>{fr ? '12 mois' : '12 months'}</span>
                <small>{fr ? 'Test sans débit' : 'Sandbox only'}</small>
              </div>
              <div
                className="pk-disclosures"
                tabIndex={0}
                role="region"
                aria-label={fr ? 'Conditions annuelles' : 'Annual terms'}
              >
                <p>
                  {fr
                    ? 'Renouvellement automatique chaque année au même tarif sauf résiliation avant le renouvellement. Vérifiez les taxes et le total sur Freemius.'
                    : 'Renews automatically each year at this price unless cancelled before renewal. Confirm tax and total on Freemius.'}
                </p>
                {!pack && (
                  <p>
                    {fr
                      ? 'Un compte personnel · ' +
                        item.devices +
                        (item.devices === 1 ? ' appareil' : ' appareils')
                      : 'One personal account · ' +
                        item.devices +
                        (item.devices === 1 ? ' device' : ' devices')}
                  </p>
                )}
                {pack && (
                  <p>
                    {fr
                      ? 'Ce pack se renouvelle indépendamment de votre abonnement Studio.'
                      : 'This pack renews separately from your Studio plan.'}
                  </p>
                )}
                <dl>
                  <dt>{fr ? 'Contenu' : 'Included'}</dt>
                  <dd>{fr ? item.contentsFr : item.contents}</dd>
                  <dt>{fr ? 'Droits d’utilisation' : 'Usage rights'}</dt>
                  <dd>{fr ? item.usesFr : item.uses}</dd>
                  <dt>{fr ? 'Remboursements' : 'Refunds'}</dt>
                  <dd>{fr ? item.refundFr : item.refund}</dd>
                </dl>
                <p className="pk-delivery">
                  {fr
                    ? 'Utilisez votre adresse Studio. Saisissez la clé reçue par e-mail dans votre compte. Seule la vérification de la licence active vos droits.'
                    : 'Use your Studio email. Enter the emailed key in your account. Access starts after licence verification.'}
                </p>
              </div>
              {pack && inspect && (
                <button className="sb" type="button" onClick={() => { select(''); inspect(name) }}>
                  {fr ? 'Voir tous les modèles' : 'Preview all designs'}
                </button>
              )}
              {error && (
                <p role="alert">
                  {fr
                    ? 'Ouverture impossible. Réessayez.'
                    : 'Checkout could not open. Please try again.'}
                </p>
              )}
              <button
                type="button"
                className="sb dark"
                onClick={() => {
                  failed(false)
                  void openCheckout(item.url).catch(() => failed(true))
                }}
              >
                {fr ? 'Tester avec Freemius' : 'Test on Freemius'} <ArrowUpRight />
              </button>
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  )
}

export function PackOffers({ inspect }: { inspect?: (name: string) => void }) {
  const { annual, fr } = usePolicy()
  const keys = Object.keys(annual ?? {}).filter((k) => k.startsWith('pack.') && listed(k, annual?.[k]))
  if (!features.plans || !features.packs || !keys.length) return null
  return (
    <section className="pk-offers">
      <details>
        <summary>
          {fr ? 'Packs annuels' : 'Annual packs'} ({keys.length})
        </summary>
        <p>
          {fr ? 'Abonnements indépendants · Test privé' : 'Separate subscriptions · Private sandbox'}
        </p>
        {keys.map((k) => (
          <AnnualButton key={k} offerKey={k} inspect={inspect} />
        ))}
      </details>
    </section>
  )
}
