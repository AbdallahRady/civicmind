import React from 'react'
import { useI18n } from '../lib/i18n'
import { statusColors } from '../lib/format'

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>
}

export function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-4">
      <div>
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {subtitle && <p className="text-sm text-muted mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function StatCard({ label, value, hint, tone = 'default', icon }: {
  label: string; value: React.ReactNode; hint?: string; tone?: 'default' | 'primary' | 'warn'; icon?: React.ReactNode
}) {
  const tones = {
    default: 'text-ink',
    primary: 'text-primary',
    warn: 'text-amber-600',
  }
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
        {icon && <span className="text-muted">{icon}</span>}
      </div>
      <p className={`mt-2 text-2xl font-bold ${tones[tone]}`}>{value}</p>
      {hint && <p className="text-xs text-muted mt-1">{hint}</p>}
    </div>
  )
}

export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n()
  const key = `status_${status}`
  const label = t(key) === key ? status : t(key)
  return <span className={`badge ${statusColors[status] || 'bg-slate-100 text-slate-700'}`}>{label}</span>
}

export function PriorityBadge({ score }: { score: number }) {
  const pct = Math.round((score || 0) * 100)
  const tone = pct >= 65 ? 'bg-red-50 text-red-700 border-red-200'
    : pct >= 45 ? 'bg-amber-50 text-amber-700 border-amber-200'
      : 'bg-slate-50 text-slate-600 border-slate-200'
  return <span className={`badge border ${tone}`}>{pct}</span>
}

export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-3 text-sm text-muted py-8 justify-center">
      <span className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      {label || t('loading')}
    </div>
  )
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="text-center py-12 px-4">
      <div className="mx-auto h-10 w-10 rounded-full bg-surface border border-line flex items-center justify-center text-muted">—</div>
      <p className="mt-3 font-medium text-ink">{title}</p>
      {body && <p className="text-sm text-muted mt-1">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n()
  return (
    <div className="card p-6 border-red-200 bg-red-50">
      <p className="font-medium text-red-800">{t('error')}</p>
      <p className="text-sm text-red-700 mt-1">{message}</p>
      {onRetry && <button className="btn-ghost mt-3" onClick={onRetry}>{t('retry')}</button>}
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted mt-1 block">{hint}</span>}
    </label>
  )
}

export function Pagination({ page, pages, total, onChange }: { page: number; pages: number; total: number; onChange: (p: number) => void }) {
  const { t } = useI18n()
  if (pages <= 1) return <div className="text-xs text-muted px-4 py-3">{t('total')}: {total}</div>
  return (
    <div className="flex items-center justify-between px-4 py-3 text-sm">
      <span className="text-muted">{t('total')}: {total}</span>
      <div className="flex items-center gap-2">
        <button className="btn-ghost px-3 py-1.5" disabled={page <= 1} onClick={() => onChange(page - 1)}>{t('previous')}</button>
        <span className="text-muted">{t('page')} {page} {t('of')} {pages}</span>
        <button className="btn-ghost px-3 py-1.5" disabled={page >= pages} onClick={() => onChange(page + 1)}>{t('next')}</button>
      </div>
    </div>
  )
}

export function Bar({ value, max, color = '#087F5B' }: { value: number; max: number; color?: string }) {
  const width = max > 0 ? Math.max(2, (value / max) * 100) : 0
  return (
    <div className="h-2 w-full rounded-full bg-surface overflow-hidden">
      <div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: color }} />
    </div>
  )
}

export function Tabs({ tabs, active, onChange }: { tabs: { key: string; label: string; count?: number }[]; active: string; onChange: (k: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1 border-b border-line">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          onClick={() => onChange(tab.key)}
          className={`px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            active === tab.key ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          {tab.label}
          {tab.count !== undefined && <span className="ms-1.5 text-xs text-muted">({tab.count})</span>}
        </button>
      ))}
    </div>
  )
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-navy/40 p-4" onClick={onClose}>
      <div className="card w-full max-w-lg p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-ink">{title}</h3>
          <button className="text-muted hover:text-ink" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}
