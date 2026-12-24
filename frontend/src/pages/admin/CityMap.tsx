import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { categoryName } from '../../lib/format'
import { Card, Spinner, StatusBadge } from '../../components/ui'
import MapView from '../../components/MapView'
import type { Category, Report } from '../../lib/types'

export default function CityMap() {
  const { t, lang } = useI18n()
  const [reports, setReports] = useState<Report[]>([])
  const [clusters, setClusters] = useState<any[]>([])
  const [regions, setRegions] = useState<any[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [filters, setFilters] = useState({ category: '', days: 120, status: '', heat: false, clusterMarkers: true })
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Report | null>(null)

  useEffect(() => { api.categories().then((d: any) => setCategories(d.items || [])).catch(() => undefined) }, [])

  useEffect(() => {
    setLoading(true)
    const params: Record<string, any> = { page_size: 300, days: filters.days || undefined, category: filters.category || undefined, status: filters.status ? [filters.status] : undefined }
    Promise.all([
      api.reports(params),
      api.clusters({ days: filters.days || undefined, category: filters.category || undefined, status: filters.status ? [filters.status] : undefined }),
      api.regionAnalytics({ days: filters.days || undefined }),
    ])
      .then(([r, c, g]: any[]) => { setReports(r.items || []); setClusters(c.clusters || []); setRegions(g.items || []) })
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [filters.category, filters.days, filters.status])

  const centre = useMemo<[number, number]>(() => [28.0997, 30.7525], [])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t('city_map_title')}</h1>
          <p className="text-sm text-muted mt-1">{t('city_map_sub')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select className="input py-1.5 w-auto" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
            <option value="">{t('all_categories')}</option>
            {categories.map((category) => <option key={category.id} value={category.slug}>{categoryName(category, lang)}</option>)}
          </select>
          <select className="input py-1.5 w-auto" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">{t('all_statuses')}</option>
            {['submitted', 'under_review', 'verified', 'in_progress', 'resolved', 'rejected'].map((status) => (
              <option key={status} value={status}>{t(`status_${status}`)}</option>
            ))}
          </select>
          <select className="input py-1.5 w-auto" value={filters.days} onChange={(e) => setFilters({ ...filters, days: Number(e.target.value) })}>
            {[30, 90, 120, 240, 365].map((days) => <option key={days} value={days}>{days} {t('days')}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-muted"><input type="checkbox" checked={filters.heat} onChange={(e) => setFilters({ ...filters, heat: e.target.checked })} />{t('heatmap')}</label>
          <label className="flex items-center gap-1.5 text-muted"><input type="checkbox" checked={filters.clusterMarkers} onChange={(e) => setFilters({ ...filters, clusterMarkers: e.target.checked })} />{t('clustering')}</label>
        </div>
      </div>

      <div className="grid lg:grid-cols-4 gap-4">
        <Card className="lg:col-span-3 p-2">
          {loading ? <Spinner /> : (
            <MapView
              center={centre}
              zoom={12}
              height="560px"
              reports={reports}
              clusters={clusters}
              heat={filters.heat}
              clusterMarkers={filters.clusterMarkers}
              showCircleRadius
              onSelect={setSelected}
              selectedId={selected?.id || null}
            />
          )}
          <div className="flex flex-wrap items-center gap-3 px-2 py-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t('map_legend')}</span>
            {categories.map((category) => (
              <span key={category.id} className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />{categoryName(category, lang)}
              </span>
            ))}
            <span className="text-[11px] text-muted">· {reports.length} {t('reports')} · {clusters.length} {t('active_clusters')}</span>
          </div>
        </Card>

        <div className="space-y-3">
          <Card className="p-3">
            <h2 className="text-sm font-semibold text-ink mb-2">{t('area_stats')}</h2>
            <div className="space-y-1.5 max-h-[260px] overflow-y-auto scroll-thin">
              {regions.map((region) => (
                <div key={region.district} className="text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-ink font-medium truncate">{region.district}</span>
                    <span className="text-muted">{region.count}</span>
                  </div>
                  <div className="h-1.5 bg-surface rounded-full mt-0.5">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (region.count / (regions[0]?.count || 1)) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-3">
            <h2 className="text-sm font-semibold text-ink mb-2">{selected ? t('details') : t('select_report')}</h2>
            {selected ? (
              <div className="text-xs space-y-1">
                <Link to={`/report/${selected.id}`} className="font-medium text-primary">{selected.reference}</Link>
                <p className="text-ink font-medium">{selected.title}</p>
                <p className="text-muted">{categoryName(selected.category, lang)} · {selected.district}</p>
                <StatusBadge status={selected.status} />
                {selected.image_url && <img src={selected.image_url} alt="" className="w-full h-24 object-cover rounded mt-1" />}
              </div>
            ) : <p className="text-xs text-muted">{t('select_report')}</p>}
          </Card>

          <Card className="p-3">
            <h2 className="text-sm font-semibold text-ink mb-2">{t('active_clusters')}</h2>
            <div className="space-y-1.5 max-h-[200px] overflow-y-auto scroll-thin">
              {clusters.slice(0, 8).map((cluster) => (
                <div key={cluster.cluster_id} className="text-xs flex items-center justify-between">
                  <span className="text-ink">#{cluster.cluster_id} {cluster.district}</span>
                  <span className="badge bg-primary/10 text-primary">{cluster.count}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
