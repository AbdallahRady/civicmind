import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { categoryName, formatDate } from '../../lib/format'
import { Card, PriorityBadge, Spinner, StatCard, StatusBadge } from '../../components/ui'
import { CategoryBar, StatusPie, TrendChart } from '../../components/Charts'
import type { Report } from '../../lib/types'

export default function AdminOverview() {
  const { t, lang } = useI18n()
  const [overview, setOverview] = useState<any>(null)
  const [categories, setCategories] = useState<any[]>([])
  const [trends, setTrends] = useState<any[]>([])
  const [clusters, setClusters] = useState<any[]>([])
  const [reports, setReports] = useState<Report[]>([])

  useEffect(() => {
    api.overview().then(setOverview).catch(() => undefined)
    api.categoryAnalytics().then((d: any) => setCategories(d.items || [])).catch(() => undefined)
    api.trends({ days: 210, granularity: 'month' }).then((d: any) => setTrends(d.series || [])).catch(() => undefined)
    api.clusters({}).then((d: any) => setClusters(d.clusters || [])).catch(() => undefined)
    api.adminReports({ page_size: 6, sort: 'recent' }).then((d: any) => setReports(d.items || [])).catch(() => undefined)
  }, [])

  if (!overview) return <Spinner />

  const statusData = Object.entries(overview.statuses || {}).map(([key, value]) => ({
    name: t(`status_${key}`), value: value as number,
    color: { submitted: '#94A3B8', under_review: '#B7791F', verified: '#20A779', in_progress: '#1D6FB8', resolved: '#087F5B', rejected: '#B91C1C', duplicate: '#7C5CBF' }[key] as string,
  }))

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t('admin_overview')}</h1>
          <p className="text-sm text-muted mt-1">{t('admin_overview_sub')}</p>
        </div>
        <Link to="/admin/analytics" className="btn-ghost text-xs">{t('nav_analytics')}</Link>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label={t('total_reports')} value={overview.total_reports} />
        <StatCard label={t('resolution_rate')} value={`${overview.resolution_rate}%`} tone="primary" hint={`${overview.resolved} ${t('status_resolved')}`} />
        <StatCard label={t('avg_priority')} value={(overview.avg_priority * 100).toFixed(0)} />
        <StatCard label={t('active_clusters')} value={overview.active_clusters} hint={`${overview.clustered_reports} ${t('reports')}`} />
        <StatCard label={t('last_7_days')} value={overview.last_7_days} hint={overview.week_change_pct !== null ? `${overview.week_change_pct > 0 ? '+' : ''}${overview.week_change_pct}%` : undefined} />
        <StatCard label={t('pending_review')} value={overview.pending_review} tone="warn" />
        <StatCard label={t('ai_flagged')} value={overview.ai_review_flagged} tone="warn" />
        <StatCard label={t('avg_resolution')} value={overview.avg_resolution_days ?? '—'} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 p-4">
          <h2 className="font-semibold text-ink">{t('trend')}</h2>
          <p className="text-xs text-muted mb-2">{t('trend_sub')}</p>
          <TrendChart data={trends} lang={lang} />
        </Card>
        <Card className="p-4">
          <h2 className="font-semibold text-ink">{t('by_status')}</h2>
          <StatusPie data={statusData} lang={lang} />
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h2 className="font-semibold text-ink mb-2">{t('by_category')}</h2>
          <CategoryBar data={categories.map((c) => ({ name: categoryName({ ...c, name_ar: c.name_ar, name_en: c.name_en } as any, lang), count: c.count, color: c.color }))} lang={lang} />
        </Card>
        <Card className="p-4">
          <h2 className="font-semibold text-ink mb-2">{t('active_clusters')}</h2>
          <div className="space-y-2">
            {clusters.slice(0, 5).map((cluster) => (
              <div key={cluster.cluster_id} className="flex items-center justify-between border border-line rounded-lg px-3 py-2">
                <div>
                  <p className="text-sm font-medium text-ink">{t('hotspot')} #{cluster.cluster_id} · {cluster.district}</p>
                  <p className="text-xs text-muted">{cluster.count} {t('reports')} · {cluster.dominant_category} · {cluster.radius_m.toFixed(0)} m</p>
                </div>
                <Link to={`/admin/map?cluster=${cluster.cluster_id}`} className="link text-xs">{t('view')}</Link>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 pt-4 flex items-center justify-between">
          <h2 className="font-semibold text-ink">{t('reports')}</h2>
          <Link to="/admin/reports" className="link text-xs">{t('all')}</Link>
        </div>
        <div className="overflow-x-auto mt-2">
          <table className="w-full">
            <thead className="bg-surface">
              <tr>
                <th className="th">{t('report')}</th>
                <th className="th">{t('category')}</th>
                <th className="th">{t('district')}</th>
                <th className="th">{t('status')}</th>
                <th className="th">{t('priority')}</th>
                <th className="th">{t('date')}</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report) => (
                <tr key={report.id} className="hover:bg-surface/50">
                  <td className="td"><Link to={`/report/${report.id}`} className="font-medium text-ink hover:text-primary">{report.reference} — {report.title}</Link></td>
                  <td className="td">{categoryName(report.category, lang)}</td>
                  <td className="td">{report.district || '—'}</td>
                  <td className="td"><StatusBadge status={report.status} /></td>
                  <td className="td"><PriorityBadge score={report.priority_score} /></td>
                  <td className="td text-muted">{formatDate(report.created_at, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
