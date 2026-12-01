// Author: Kishore Kumar
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { BadgeCheck, Check, Clock, Crown, Download, Gem, Smartphone } from 'lucide-react'
import { billingApi } from '../api'
import { UsageMeters } from '../components/ui/UsageMeters'
import { errorMessage } from '../api/client'
import { Modal, PageHeader, PageLoader, Spinner, timeAgo } from '../components/ui'
import { toast } from '../store/toastStore'
import type { BillingCycle, BillingMe, Checkout, Order, PlanCatalog, PlanOffer } from '../types'
import { useDataRefresh } from '../hooks/useDataRefresh'
import { isMobileDevice } from '../utils/device'
import { notifyDataChanged } from '../utils/dataSync'

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-500/15 text-amber-400',
  PAID: 'bg-emerald-500/15 text-emerald-400',
  EXPIRED: 'bg-gray-500/15 text-gray-400',
  FAILED: 'bg-red-500/15 text-red-400',
}

function Countdown({ expiresAt }: { expiresAt: string }) {
  const [left, setLeft] = useState(() => Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)))
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))), 1000)
    return () => clearInterval(t)
  }, [expiresAt])
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return <span className={`font-mono text-lg font-semibold ${left < 60 ? 'text-red-400' : 'text-white'}`}>{mm}:{ss}</span>
}

function CheckoutPanel({ co, onDone, onExpired, onClose }: { co: Checkout; onDone: (o: Order) => void; onExpired: () => void; onClose: () => void }) {
  const [pollError, setPollError] = useState('')
  const mobile = isMobileDevice()
  const apps = /Android/.test(navigator.userAgent) ? [
    { name: 'Google Pay', href: `${co.upi_uri.replace('upi://', 'intent://')}#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;end` },
    { name: 'PhonePe', href: `${co.upi_uri.replace('upi://', 'intent://')}#Intent;scheme=upi;package=com.phonepe.app;end` },
    { name: 'Paytm', href: `${co.upi_uri.replace('upi://', 'intent://')}#Intent;scheme=upi;package=net.one97.paytm;end` },
  ] : [{ name: 'Google Pay', href: co.upi_uri.replace('upi://', 'gpay://upi/') }]
  const checkExpiry = (e: MouseEvent<HTMLAnchorElement>) => {
    if (new Date(co.order.expires_at).getTime() <= Date.now()) { e.preventDefault(); onExpired() }
  }
  // Poll every 5s: the server flips the order to PAID as soon as the bank credit is detected.
  useEffect(() => {
    let active = true
    let checking = false
    const check = async () => {
      if (checking) return
      checking = true
      try {
        const o = await billingApi.order(co.order.id)
        if (!active) return
        setPollError('')
        if (o.status === 'PAID') onDone(o)
        else if (o.status !== 'PENDING') onExpired()
      } catch (e) {
        if (active) setPollError(errorMessage(e, 'Payment status could not be checked. Reconnect and return here; we will retry automatically.'))
      } finally { checking = false }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void check() }
    const t = setInterval(() => void check(), 5000)
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => { active = false; clearInterval(t); window.removeEventListener('focus', onVisible); document.removeEventListener('visibilitychange', onVisible) }
  }, [co.order.id, onDone, onExpired])

  const qr = <div className="shrink-0 text-center"><img src={co.qr_code} alt="UPI QR code" className="mx-auto h-52 w-52 rounded-lg bg-white p-2" /><p className="mt-2 text-xs text-gray-400">Scan with any UPI app on another device</p></div>

  return (
    <Modal open title={`Pay ₹${co.amount}`} onClose={onClose}>
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold text-white"><Smartphone className="h-4 w-4 text-brand-400" />Pay with UPI</h3>
        <span className="flex items-center gap-2 text-sm text-gray-400"><Clock className="h-4 w-4" />Complete within <Countdown expiresAt={co.order.expires_at} /></span>
      </div>
      <div className="flex flex-col gap-5">
        {mobile ? <div className="space-y-4">
          <p className="text-sm text-gray-400">Pay on this phone without scanning a QR code.</p>
          <a href={co.upi_uri} className="btn-primary w-full" onClick={checkExpiry}>Choose a UPI app</a>
          <div className="grid gap-2 sm:grid-cols-3">{apps.map((app) => <a key={app.name} href={app.href} className="btn-secondary text-center" onClick={checkExpiry}>{app.name}</a>)}</div>
          <p className="text-xs leading-relaxed text-gray-400">Use an installed app, keep the exact amount, then return to JobPilot. App availability and payment support depend on your phone, browser and UPI provider. Opening an app does not confirm payment.</p>
          <details className="rounded-lg border border-gray-800 p-3"><summary className="cursor-pointer text-sm text-brand-300">Use a QR code instead</summary><div className="mt-3">{qr}</div></details>
        </div> : qr}
        <div className="min-w-0 flex-1 space-y-2">
          <p className="flex items-center gap-2 pt-1 text-xs text-amber-400"><Spinner className="h-3 w-3" />Waiting for your payment of <b>₹{co.amount}</b>.</p>
          {pollError && <p role="alert" className="text-xs text-rose-400">{pollError}</p>}
        </div>
      </div>
    </div>
    </Modal>
  )
}

export const CYCLE_TABS: { id: BillingCycle; label: string }[] = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'half_yearly', label: '6 Months' },
  { id: 'yearly', label: 'Yearly' },
]

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`

export function CycleToggle({ value, onChange }: { value: BillingCycle; onChange: (c: BillingCycle) => void }) {
  return (
    <div role="tablist" aria-label="Billing period" className="inline-flex rounded-full border border-gray-800 bg-gray-900/60 p-1">
      {CYCLE_TABS.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`relative rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${value === t.id ? 'bg-brand-500 text-white' : 'text-gray-400 hover:text-gray-200'}`}>
          {t.label}
          {t.id === 'yearly' && <span className="absolute -right-2 -top-3 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-white">BEST VALUE</span>}
        </button>
      ))}
    </div>
  )
}

export function PlanPrice({ plan, cycle, introEligible }: { plan: PlanOffer; cycle: BillingCycle; introEligible: boolean }) {
  if (plan.id === 'free') return <><p className="mt-3 text-3xl font-bold text-white">₹0</p><p className="mt-1 text-xs text-gray-500">Free forever</p></>
  const price = plan.prices.find((p) => p.cycle === cycle)!
  const intro = introEligible && price.intro_price != null
  return (
    <>
      <p className="mt-3 flex items-baseline gap-2 text-3xl font-bold text-white">
        {intro && <span className="text-lg font-medium text-gray-500 line-through">{inr(price.per_day)}</span>}
        {inr(intro ? price.intro_per_day! : price.per_day)}<span className="text-sm font-normal text-gray-400">/day</span>
      </p>
      <p className="mt-1 text-xs text-gray-400">
        {intro
          ? <>{inr(price.intro_price!)} for your first {price.label === 'month' ? 'month' : price.label}, then {inr(price.price)} every {price.label}</>
          : <>Billed {inr(price.price)} every {price.label}</>}
      </p>
      {(intro || price.savings > 0) && <span className="mt-2 inline-block rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-400">Save {inr(intro ? price.price - price.intro_price! : price.savings)}</span>}
    </>
  )
}

export default function Billing() {
  const [me, setMe] = useState<BillingMe | null>(null)
  const [catalog, setCatalog] = useState<PlanCatalog | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [cycle, setCycle] = useState<BillingCycle>('yearly')
  const [checkout, setCheckout] = useState<Checkout | null>(null)
  const [verified, setVerified] = useState<Order | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const revision = useDataRefresh()
  const loadId = useRef(0)

  const load = useCallback(async () => {
    const id = ++loadId.current
    const [m, o, c] = await Promise.all([billingApi.me(), billingApi.orders(), billingApi.plans()])
    if (id !== loadId.current) return
    setMe(m)
    setOrders(o)
    setCatalog(c)
  }, [])
  useEffect(() => {
    load().catch((e) => toast.error(errorMessage(e)))
    return () => { loadId.current++ }
  }, [revision, load])

  const start = async (plan: 'pro' | 'elite') => {
    setBusy(plan)
    try {
      setVerified(null)
      setCheckout(await billingApi.createOrder(plan, cycle))
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const done = useCallback((o: Order) => {
    setCheckout(null)
    setVerified(o)
    notifyDataChanged()
  }, [])

  const expired = useCallback(() => {
    setCheckout(null)
    toast.error('Order expired or closed. Start a new one.')
    load().catch((e) => toast.error(errorMessage(e)))
  }, [load])

  const invoice = (o: Order) => billingApi.downloadInvoice(o).catch((e) => toast.error(errorMessage(e)))

  if (!me || !catalog) return <PageLoader variant="billing" page />
  const current = me.plan
  const planName = (id: string) => catalog.plans.find((p) => p.id === id)?.name ?? id
  const cycleLabel = (c: string) => CYCLE_TABS.find((t) => t.id === c)?.label ?? c
  const action = (id: 'pro' | 'elite') => {
    if (current === id) return `Extend ${planName(id)}`
    if (current === 'elite' && id === 'pro') return 'Included in Elite'
    if (id === 'elite' && me.elite_intro_eligible && catalog.intro_discount_percent) return `Claim ${catalog.intro_discount_percent}% off & get Elite`
    return `Get ${planName(id)}`
  }

  return (
    <>
      <PageHeader
        title="Plans"
        subtitle={current !== 'free' ? `${planName(current)} is active until ${new Date(me.plan_expires_at!).toLocaleDateString()}` : 'Choose the plan that fits your job search. Upgrade anytime.'}
      />

      {verified && (
        <div className="card mb-5 flex flex-wrap items-center justify-between gap-3 border-emerald-500/40 p-5">
          <div className="flex items-center gap-3">
            <BadgeCheck className="h-10 w-10 text-emerald-400" />
            <div>
              <p className="text-lg font-semibold text-white">Payment verified</p>
              <p className="text-sm text-gray-400">{planName(verified.plan_id)} is unlocked. Invoice {verified.invoice_no} was emailed to you.</p>
            </div>
          </div>
          <button onClick={() => invoice(verified)} className="btn-primary flex items-center gap-2"><Download className="h-4 w-4" />Download invoice</button>
        </div>
      )}

      <div className="mb-5 flex flex-col items-center gap-3">
        {me.elite_intro_eligible && catalog.intro_discount_percent > 0 && (
          <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-400">{catalog.intro_discount_percent}% off Elite for your first billing period</span>
        )}
        <CycleToggle value={cycle} onChange={setCycle} />
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-3">
        {catalog.plans.map((p) => (
          <div key={p.id} className={`card flex flex-col p-5 sm:p-7 ${p.id === 'elite' ? 'plan-premium' : ''} ${p.id === 'pro' ? 'ring-1 ring-brand-500/40' : ''}`}>
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-white">
                {p.id === 'pro' && <Crown className="h-4 w-4 text-amber-400" />}
                {p.id === 'elite' && <Gem className="h-4 w-4 text-fuchsia-400" />}
                {p.name}
              </h3>
              {current === p.id && <span className="rounded-full bg-brand-500/15 px-2 py-0.5 text-xs font-medium text-brand-400">Current plan</span>}
            </div>
            <p className="mt-1 text-sm text-gray-400">{p.tagline}</p>
            <PlanPrice plan={p} cycle={cycle} introEligible={p.id === 'elite' && me.elite_intro_eligible} />
            <ul className="mt-4 flex-1 space-y-1.5 text-sm text-gray-300">
              {p.highlights.map((l) => <li key={l} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />{l}</li>)}
            </ul>
            {p.id !== 'free' && !checkout && (
              <button onClick={() => start(p.id as 'pro' | 'elite')} disabled={!!busy || !me.upi_configured || (current === 'elite' && p.id === 'pro')} className="btn-primary mt-5 w-full">
                {busy === p.id ? <Spinner /> : action(p.id as 'pro' | 'elite')}
              </button>
            )}
            {p.id !== 'free' && !me.upi_configured && <p className="mt-2 text-xs text-gray-500">Payments are not set up yet. Please contact the admin.</p>}
          </div>
        ))}
      </div>

      <div className="card mb-5 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">This month&apos;s AI usage</h3>
          {me.usage_resets_at && <span className="text-xs text-gray-500">Resets {new Date(me.usage_resets_at).toLocaleDateString()}</span>}
        </div>
        <UsageMeters usage={me.usage} />
        <p className="mt-4 border-t border-gray-800 pt-3 text-sm text-gray-300">
          {me.lifetime_limit != null
            ? <>Auto-apply: <b className="text-white">{me.lifetime_used}</b> of <b className="text-white">{me.lifetime_limit}</b> free auto-applies used. Paid plans get {me.pro.daily_auto_apply} per day.</>
            : <>Auto-apply today: <b className="text-white">{me.applied_today}</b> of <b className="text-white">{me.daily_limit}</b> used.</>}
        </p>
      </div>

      {checkout && <CheckoutPanel co={checkout} onDone={done} onClose={() => setCheckout(null)} onExpired={expired} />}

      {orders.length > 0 && (
        <div className="card mb-5 overflow-hidden">
          <div className="border-b border-gray-800 px-4 py-3 text-sm font-semibold text-white">Orders</div>
          <ul className="divide-y divide-gray-800">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-mono text-gray-200">{o.order_ref} <span className="font-sans text-xs text-gray-400">· {planName(o.plan_id)} {cycleLabel(o.cycle)}</span></p>
                  <p className="text-xs text-gray-500">₹{(o.unique_amount / 100).toFixed(2)} · {timeAgo(o.created_at)}</p>
                </div>
                <div className="flex items-center gap-3">
                  {o.status === 'PAID' && <button onClick={() => invoice(o)} className="text-xs text-brand-400 hover:underline">Invoice</button>}
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[o.status]}`}>{o.status}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card divide-y divide-gray-800">
        {[
          ['Can I change plans anytime?', 'Yes. Renewing the same plan extends it. Upgrading from Pro to Elite starts Elite right away and adds your remaining Pro time to the end, so no paid time is lost.'],
          ['How do I pay?', 'With any UPI app: scan the QR or open your UPI app on this phone. Your plan activates automatically once the bank credit is verified.'],
          ['Will I be charged automatically?', 'No. Plans do not auto-renew. You pay for each period yourself, so nothing is charged after it ends.'],
          ["What's the difference between Pro and Elite?", 'Pro covers an active search with generous monthly limits. Elite removes the limits on tailoring, resume analysis, cover letters and AI chat.'],
          ['When do usage limits reset?', 'AI usage limits reset on the 1st of every month.'],
        ].map(([q, a]) => (
          <details key={q} className="group px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium text-gray-200">{q}</summary>
            <p className="mt-2 text-sm text-gray-400">{a}</p>
          </details>
        ))}
      </div>
    </>
  )
}
