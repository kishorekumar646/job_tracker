// Author: Kishore Kumar
import type { FeatureUsage } from '../../types'

export function UsageMeters({ usage, compact = false }: { usage: FeatureUsage[]; compact?: boolean }) {
  return (
    <div className={`grid gap-3 ${compact ? 'grid-cols-2 sm:grid-cols-5' : 'sm:grid-cols-2 lg:grid-cols-5'}`}>
      {usage.map((u) => {
        const pct = u.limit == null ? 0 : Math.min(100, Math.round((100 * u.used) / Math.max(1, u.limit)))
        const left = u.limit == null ? null : Math.max(0, u.limit - u.used)
        return (
          <div key={u.feature} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate text-gray-400">{u.label}</span>
              <span className={`shrink-0 font-medium ${left === 0 ? 'text-rose-400' : 'text-gray-200'}`}>{u.limit == null ? `${u.used} · Unlimited` : `${u.used}/${u.limit}`}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-800">
              <div className={`h-full rounded-full ${u.limit == null ? 'w-full bg-emerald-500/40' : pct >= 100 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-brand-500'}`} style={u.limit == null ? undefined : { width: `${pct}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
