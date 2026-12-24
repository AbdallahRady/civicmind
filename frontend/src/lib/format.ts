import type { Category } from './types'

export const statusColors: Record<string, string> = {
  submitted: 'bg-slate-100 text-slate-700',
  under_review: 'bg-amber-100 text-amber-800',
  verified: 'bg-emerald-100 text-emerald-800',
  in_progress: 'bg-sky-100 text-sky-800',
  resolved: 'bg-primary/10 text-primary',
  rejected: 'bg-red-100 text-red-700',
  duplicate: 'bg-violet-100 text-violet-700',
}

export function formatDate(value?: string | null, lang = 'en') {
  if (!value) return '—'
  const date = new Date(value)
  return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    year: 'numeric', month: 'short', day: 'numeric',
  })
}

export function formatDateTime(value?: string | null, lang = 'en') {
  if (!value) return '—'
  const date = new Date(value)
  return date.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export function timeAgo(value?: string | null, lang = 'en') {
  if (!value) return '—'
  const diff = (Date.now() - new Date(value).getTime()) / 1000
  const units: [number, string, string][] = [
    [60, 'second', 'ثانية'], [3600, 'minute', 'دقيقة'], [86400, 'hour', 'ساعة'], [2592000, 'day', 'يوم'], [31536000, 'month', 'شهر'],
  ]
  if (diff < 60) return lang === 'ar' ? 'الآن' : 'just now'
  for (let i = 0; i < units.length; i++) {
    const [limit, en, ar] = units[i]
    if (diff < limit || i === units.length - 1) {
      const divisor = i === 0 ? 1 : units[i - 1][0]
      const value2 = Math.floor(diff / divisor)
      if (lang === 'ar') return `${value2} ${ar}`
      return `${value2} ${en}${value2 > 1 ? 's' : ''} ago`
    }
  }
  return value
}

export function categoryName(category: Category | undefined | null, lang: string) {
  if (!category) return '—'
  return lang === 'ar' ? category.name_ar : category.name_en
}

export function percent(value: number) {
  return `${Math.round(value * 100)}%`
}
