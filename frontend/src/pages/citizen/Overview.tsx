import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useI18n } from '../../lib/i18n'
import { categoryName, formatDate } from '../../lib/format'
import { Card, EmptyState, PriorityBadge, Spinner, StatCard, StatusBadge } from '../../components/ui'
import MapView from '../../components/MapView'
import type { Report } from '../../lib/types'

export default function CitizenOverview() {
  const { t, lang } = useI18n()
  const { user, refresh } = useAuth()
  const [mine, setMine] = useState<Report[]>([])
  const [city, setCity] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    refresh()
    Promise.all([
      api.reports({ mine: true, page_size: 50 }),
      api.reports({ page_size: 250 }),
    ])
      .then(([mineData, cityData]: any[]) => {
        setMine(mineData.items || [])
        setCity(cityData.items || [])
      })
      .catch(() => undefined)
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (loading) return <Spinner />

  const open = mine.filter((r) => ['submitted', 'under_review', 'verified', 'in_progress'].includes(r.status))
  const resolved = mine.filter((r) => r.status === 'resolved')

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">{t('citizen_welcome')}، {user?.full_name?.split(' ')[0]}</h1>
        <p className="text-sm text-muted mt-1">{t('citizen_overview_sub')}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label={t('my_reports_title')} value={mine.length} />
        <StatCard label={t('open_reports')} value={open.length} tone="warn" />
        <StatCard label={t('resolved_reports')} value={resolved.length} tone="primary" />
        <StatCard label={t('unread')} value={user?.stats?.unread_notifications ?? 0} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-ink">{t('my_reports_title')}</h2>
            <Link to="/app/submit" className="btn-primary px-3 py-1.5 text-xs">{t('nav_submit')}</Link>
          </div>
          {mine.length === 0 ? (
            <EmptyState title={t('my_reports_empty')} action={<Link to="/app/submit" className="btn-primary">{t('nav_submit')}</Link>} />
          ) : (
            <div className="divide-y divide-line">
              {mine.slice(0, 6).map((report) => (
                <Link key={report.id} to={`/report/${report.id}`} className="flex items-center gap-3 py-3 hover:bg-surface/60 px-1 rounded">
                  {report.image_url ? (
                    <img src={report.image_url} alt="" className="h-12 w-14 rounded-lg object-cover border border-line" />
                  ) : (
                    <div className="h-12 w-14 rounded-lg bg-surface border border-line" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink truncate">{report.title}</p>
                    <p className="text-xs text-muted mt-0.5">
                      {report.reference} · {categoryName(report.category, lang)} · {formatDate(report.created_at, lang)}
                    </p>
                  </div>
                  <StatusBadge status={report.status} />
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="font-semibold text-ink mb-2">{t('landing_map_title')}</h2>
          <MapView center={[28.0997, 30.7525]} zoom={12} height="300px" reports={city} clusterMarkers />
          <p className="text-xs text-muted mt-2">{t('footer_note')}</p>
        </Card>
      </div>

      <Card className="p-4">
        <h2 className="font-semibold text-ink mb-3">{lang === 'ar' ? 'آخر البلاغات في المدينة' : 'Latest reports in the city'}</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {city.slice(0, 6).map((report) => (
            <Link key={report.id} to={`/report/${report.id}`} className="border border-line rounded-lg overflow-hidden hover:border-primary">
              {report.image_url && <img src={report.image_url} alt="" className="h-28 w-full object-cover" />}
              <div className="p-3">
                <p className="text-sm font-medium text-ink line-clamp-1">{report.title}</p>
                <div className="flex items-center justify-between mt-2">
                  <StatusBadge status={report.status} />
                  <PriorityBadge score={report.priority_score} />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  )
}
