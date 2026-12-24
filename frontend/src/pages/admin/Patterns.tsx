import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatDate } from '../../lib/format'
import { Card, Spinner, StatCard } from '../../components/ui'
import MapView from '../../components/MapView'

export default function Patterns() {
  const { t, lang } = useI18n()
  const [clusters, setClusters] = useState<any>(null)
  const [regions, setRegions] = useState<any[]>([])
  const [reports, setReports] = useState<any[]>([])
  const [filters, setFilters] = useState({ days: 120, eps: 180, minSamples: 3 })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    Promise.all([
      api.clusters({ days: filters.days, eps_m: filters.eps, min_samples: filters.minSamples }),
      api.regionAnalytics({ days: filters.days }),
      api.reports({ page_size: 300, days: filters.days }),
    ])
      .then(([c, r, rep]: any[]) => { setClusters(c); setRegions(r.items || []); setReports(rep.items || []) })
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [filters.days, filters.eps, filters.minSamples])

  if (loading || !clusters) return <Spinner />

  const totalClustered = clusters.clusters.reduce((sum: number, c: any) => sum + c.count, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t('pattern_analysis')}</h1>
          <p className="text-sm text-muted mt-1">{t('patterns_sub')}</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <select className="input py-1.5 w-auto" value={filters.days} onChange={(e) => setFilters({ ...filters, days: Number(e.target.value) })}>
            {[30, 60, 120, 240, 365].map((d) => <option key={d} value={d}>{d} {t('days')}</option>)}
          </select>
          <label className="text-muted">eps (m)</label>
          <input className="input py-1.5 w-20" type="number" value={filters.eps} onChange={(e) => setFilters({ ...filters, eps: Number(e.target.value) })} />
          <label className="text-muted">min</label>
          <input className="input py-1.5 w-16" type="number" value={filters.minSamples} onChange={(e) => setFilters({ ...filters, minSamples: Number(e.target.value) })} />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label={t('active_clusters')} value={clusters.clusters.length} />
        <StatCard label={t('reports')} value={clusters.total_reports} />
        <StatCard label={t('clusters_count')} value={totalClustered} tone="primary" />
        <StatCard label="noise" value={clusters.noise_count} hint={`eps ${clusters.params.eps_m} m · min ${clusters.params.min_samples}`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-2">
          <MapView center={[28.0997, 30.7525]} zoom={12} height="420px" reports={reports} clusters={clusters.clusters} showCircleRadius clusterMarkers={false} />
        </Card>
        <Card className="overflow-hidden">
          <div className="px-4 pt-4"><h2 className="font-semibold text-ink text-sm">{t('active_clusters')}</h2></div>
          <div className="max-h-[420px] overflow-y-auto scroll-thin mt-2">
            <table className="w-full">
              <thead className="bg-surface sticky top-0">
                <tr>
                  <th className="th">#</th>
                  <th className="th">{t('district')}</th>
                  <th className="th">{t('clusters_count')}</th>
                  <th className="th">{t('dominant_category')}</th>
                  <th className="th">{t('radius')}</th>
                  <th className="th">{t('priority')}</th>
                </tr>
              </thead>
              <tbody>
                {clusters.clusters.map((cluster: any) => (
                  <tr key={cluster.cluster_id} className="hover:bg-surface/50">
                    <td className="td text-xs">{cluster.cluster_id}</td>
                    <td className="td text-xs">{cluster.district}</td>
                    <td className="td text-xs font-semibold">{cluster.count}</td>
                    <td className="td text-xs">{cluster.dominant_category}</td>
                    <td className="td text-xs">{Math.round(cluster.radius_m)} m</td>
                    <td className="td text-xs">{(cluster.avg_priority * 100).toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 pt-4"><h2 className="font-semibold text-ink text-sm">{t('by_region')}</h2></div>
        <div className="overflow-x-auto mt-2">
          <table className="w-full">
            <thead className="bg-surface">
              <tr>
                <th className="th">{t('district')}</th>
                <th className="th">{t('reports')}</th>
                <th className="th">{t('resolution_rate')}</th>
                <th className="th">{t('avg_priority')}</th>
                <th className="th">{t('dominant_category')}</th>
              </tr>
            </thead>
            <tbody>
              {regions.map((region) => (
                <tr key={region.district}>
                  <td className="td font-medium text-ink">{region.district}</td>
                  <td className="td">{region.count}</td>
                  <td className="td">{region.resolution_rate}%</td>
                  <td className="td">{(region.avg_priority * 100).toFixed(0)}</td>
                  <td className="td text-xs">{region.top_category?.name_en || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
