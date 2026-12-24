import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { Card, Spinner, StatCard, StatusBadge } from '../../components/ui'
import { CategoryBar, RegionBar, StatusPie, TrendChart } from '../../components/Charts'

const examples = ['ex1', 'ex2', 'ex3', 'ex4']

export default function Analytics() {
  const { t, lang } = useI18n()
  const [overview, setOverview] = useState<any>(null)
  const [categories, setCategories] = useState<any[]>([])
  const [regions, setRegions] = useState<any[]>([])
  const [trends, setTrends] = useState<any[]>([])
  const [days, setDays] = useState(210)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<any>(null)
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    api.overview({ days }).then(setOverview).catch(() => undefined)
    api.categoryAnalytics({ days }).then((d: any) => setCategories(d.items || [])).catch(() => undefined)
    api.regionAnalytics({ days }).then((d: any) => setRegions(d.items || [])).catch(() => undefined)
    api.trends({ days, granularity: 'month' }).then((d: any) => setTrends(d.series || [])).catch(() => undefined)
  }, [days])

  const ask = async (text?: string) => {
    const q = (text || question).trim()
    if (!q) return
    setAsking(true)
    setAnswer(null)
    try {
      const result = await api.ask(q, lang)
      setAnswer(result)
      setQuestion(q)
    } catch (err: any) {
      setAnswer({ answer: err.message, facts: {}, grounding: { queries: [] } })
    } finally {
      setAsking(false)
    }
  }

  if (!overview) return <Spinner />

  const statusData = Object.entries(overview.statuses || {}).map(([key, value]) => ({
    name: t(`status_${key}`), value: value as number,
    color: { submitted: '#94A3B8', under_review: '#B7791F', verified: '#20A779', in_progress: '#1D6FB8', resolved: '#087F5B', rejected: '#B91C1C', duplicate: '#7C5CBF' }[key] as string,
  }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t('analytics_title')}</h1>
          <p className="text-sm text-muted mt-1">{t('analytics_sub')}</p>
        </div>
        <select className="input py-1.5 w-auto text-xs" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[30, 90, 210, 365].map((d) => <option key={d} value={d}>{d} {t('days')}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label={t('total_reports')} value={overview.total_reports} />
        <StatCard label={t('resolution_rate')} value={`${overview.resolution_rate}%`} tone="primary" />
        <StatCard label={t('avg_priority')} value={(overview.avg_priority * 100).toFixed(0)} />
        <StatCard label={t('avg_resolution')} value={overview.avg_resolution_days ?? '—'} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 p-4">
          <h2 className="font-semibold text-ink">{t('trend')}</h2>
          <p className="text-xs text-muted mb-2">{t('trend_sub')}</p>
          <TrendChart data={trends} lang={lang} height={280} />
        </Card>
        <Card className="p-4">
          <h2 className="font-semibold text-ink mb-1">{t('by_status')}</h2>
          <StatusPie data={statusData} lang={lang} height={260} />
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h2 className="font-semibold text-ink mb-2">{t('by_category')}</h2>
          <CategoryBar data={categories.map((c) => ({ name: lang === 'ar' ? c.name_ar : c.name_en, count: c.count, color: c.color }))} lang={lang} />
          <div className="mt-2 grid grid-cols-2 gap-1 text-[11px] text-muted">
            {categories.slice(0, 6).map((c) => (
              <span key={c.slug}>{lang === 'ar' ? c.name_ar : c.name_en}: {c.count} · {c.resolution_rate}%</span>
            ))}
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="font-semibold text-ink mb-2">{t('by_region')}</h2>
          <RegionBar data={regions.slice(0, 8).map((r) => ({ name: r.district, count: r.count }))} lang={lang} />
        </Card>
      </div>

      <Card className="p-4">
        <h2 className="font-semibold text-ink">{t('ask_analyst')}</h2>
        <p className="text-xs text-muted mt-0.5">
          {lang === 'ar'
            ? 'كل رقم في الإجابة مأخوذ من استعلام SQL على قاعدة البيانات، ويظهر الاستعلام المستخدم أدناه.'
            : 'Every number in the answer comes from a SQL query on the live database, and the query used is shown below.'}
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          <input
            className="input flex-1 min-w-[240px]"
            placeholder={t('ask_placeholder')}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') ask() }}
          />
          <button className="btn-primary" onClick={() => ask()} disabled={asking}>{asking ? t('loading') : t('ask')}</button>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          <span className="text-[11px] text-muted">{t('ask_examples')}:</span>
          {examples.map((key) => (
            <button key={key} className="badge bg-surface border border-line text-muted hover:border-primary" onClick={() => ask(t(key))}>
              {t(key)}
            </button>
          ))}
        </div>

        {answer && (
          <div className="mt-4 border border-line rounded-lg p-4 bg-surface/60">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs uppercase tracking-wide text-muted">{t('answer')} · intent: {answer.intent}</p>
              <span className="badge bg-white border border-line text-muted">{answer.used_llm ? t('llm_used') : t('no_llm')}</span>
            </div>
            <p className="text-sm text-ink mt-2 leading-relaxed">{answer.answer}</p>
            {answer.grounding?.queries?.length > 0 && (
              <details className="mt-3">
                <summary className="text-xs text-primary cursor-pointer">{t('grounded_in')} — {t('sql_queries')} ({answer.grounding.queries.length})</summary>
                <pre className="text-[10px] bg-navy text-white/90 rounded-lg p-3 mt-2 overflow-x-auto whitespace-pre-wrap">{answer.grounding.queries.join('\n\n')}</pre>
              </details>
            )}
            {answer.facts && (
              <details className="mt-2">
                <summary className="text-xs text-primary cursor-pointer">{t('facts')}</summary>
                <pre className="text-[10px] bg-white border border-line rounded-lg p-3 mt-2 overflow-x-auto max-h-60 whitespace-pre-wrap">{JSON.stringify(answer.facts, null, 2)}</pre>
              </details>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}
