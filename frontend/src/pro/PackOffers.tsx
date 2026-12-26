import { useEffect, useState } from 'react'
import { ArrowUpRight, ShoppingBag } from 'lucide-react'
import { desktop, native, studioFetch, validCheckout, openCheckout } from '../platform'
import { Dialog } from './UI'

const details = {
  contents: 'Included files',
  uses: 'Allowed uses',
  ownership: 'Ownership and licence',
  delivery: 'Delivery and activation',
  refund: 'Refunds',
} as const
type Offer = Record<keyof typeof details | 'url' | 'name' | 'price' | 'version', string>
function listed(row: unknown): row is Offer {
  if (!row || typeof row !== 'object') return false
  const o = row as Record<string, unknown>
  return (
    ['name', 'price', 'version', ...Object.keys(details)].every(
      (key) => typeof o[key] === 'string' && o[key].trim().length > 0 && o[key].length <= 800,
    ) &&
    typeof o.url === 'string' &&
    validCheckout(o.url)
  )
}

// Separate purchases never use the plan shelf or turn a browser return into an entitlement.
export function PackOffers() {
  const [catalog, list] = useState<Offer[]>([])
  const [item, show] = useState<Offer>()
  const [error, failed] = useState(false)
  useEffect(() => {
    if (native && !desktop) return
    let current = true
    void studioFetch('/api/pack-catalog')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (current && Array.isArray(data)) list(data.filter(listed))
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [])
  if (!catalog.length) return null
  return (
    <section className="pk-offers" aria-label="Separate purchases">
      <details>
        <summary>Individual purchases ({catalog.length})</summary>
        <p>Sold separately from Studio subscriptions. Review the licence before checkout.</p>
        {catalog.map((o) => (
          <button
            key={o.name}
            onClick={() => {
              failed(false)
              show(o)
            }}
          >
            <ShoppingBag />
            <strong>{o.name}</strong>
            <span>{o.price}</span>
            <ArrowUpRight />
          </button>
        ))}
      </details>
      {item && (
        <Dialog title={item.name} close={() => show(undefined)} width={530}>
          <div className="pk-terms">
            <b>{item.price} · One-time purchase</b>
            <p>Version {item.version} · Sold separately</p>
            <dl>
              {Object.entries(details).map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{item[key as keyof typeof details]}</dd>
                </div>
              ))}
            </dl>
            <p>Confirm the final amount on Freemius. Opening checkout does not install a pack.</p>
            {error && <p role="alert">Checkout could not open. Please try again.</p>}
            <button
              className="sb dark"
              onClick={() => {
                failed(false)
                void openCheckout(item.url).catch(() => failed(true))
              }}
            >
              Continue to Freemius <ArrowUpRight />
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
