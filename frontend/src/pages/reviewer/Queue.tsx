import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { categoryName, timeAgo } from '../../lib/format'
import { Card, EmptyState, Pagination, PriorityBadge, Spinner, StatCard, StatusBadge, Tabs } from '../../components/ui'
import type { Report } from '../../lib/types'

export default function ReviewQueue() {
  const { t, lang } = useI18n()
  const [items, setItems] = useState<Report[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [tab, setTab] = useState('submitted')
  const [onlyAi, setOnlyAi] = useState(false)
  const [loading, setLoading] = useState(true)
  const [counts, setCounts] = useState({ submitted: 0, under_review: 0, ai_flagged: 0 })

  useEffect(() => {
    Promise.all([
      api.adminReports({ status: ['submitted'], page_size: 1 }),
      api.adminReports({ status: ['under_review'], page_size: 1 }),
      api.adminReports({ review_required: true, page_size: 1 }),
    ])
      .then(([s1, s2, s3]: any[]) => setCounts({ submitted: s1.total, under_review: s2.total, ai_flagged: s3.total }))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    setLoading(true)
    api.adminReports({
      page, page_size: 12, sort: 'priority',
      status: tab === 'all' ? ['submitted', 'under_review'] : [tab],
      review_required: onlyAi ? true : undefined,
    })
      .then((data: any) => { setItems(data.items || []); setTotal(data.total || 0) })
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [page, tab, onlyAi])

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">{t('review_queue')}</h1>
        <p className="text-sm text-muted mt-1">{t('review_queue_sub')}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label={t('status_submitted')} value={counts.submitted} />
        <StatCard label={t('status_under_review')} value={counts.under_review} tone="warn" />
        <StatCard label={t('ai_flagged')} value={counts.ai_flagged} tone="warn" />
        <StatCard label={t('total')} value={counts.submitted + counts.under_review} />
      </div>

      <Card className="overflow-hidden">
        <div className="px-3 pt-2 flex flex-wrap items-center justify-between gap-2">
          <Tabs
            tabs={[
              { key: 'submitted', label: t('status_submitted') },
              { key: 'under_review', label: t('status_under_review') },
              { key: 'all', label: t('all') },
            ]}
            active={tab}
            onChange={(key) => { setTab(key); setPage(1) }}
          />
          <label className="flex items-center gap-2 text-xs text-muted pb-2">
            <input type="checkbox" checked={onlyAi} onChange={(e) => setOnlyAi(e.target.checked)} />
            {t('requires_review')}
          </label>
        </div>

        {loading ? <Spinner /> : items.length === 0 ? <EmptyState title={t('no_results')} /> : (
          <>
            <div className="divide-y divide-line">
              {items.map((report) => (
                <Link key={report.id} to={`/report/${report.id}`} className="flex items-start gap-3 p-3 hover:bg-surface/60">
                  {report.image_url && <img src={report.image_url} alt="" className="h-16 w-20 rounded-lg object-cover border border-line shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono text-muted">{report.reference}</span>
                      <StatusBadge status={report.status} />
                      {report.ai_review_required && <span className="badge bg-amber-100 text-amber-800">{t('requires_review')}</span>}
                      {report.duplicates && report.duplicates.length > 0 && (
                        <span className="badge bg-violet-100 text-violet-700">{report.duplicates.length} × {t('duplicate_candidates')}</span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-ink mt-1 truncate">{report.title}</p>
                    <p className="text-xs text-muted mt-0.5">
                      {categoryName(report.category, lang)} · {report.district || '—'} · {timeAgo(report.created_at, lang)}
                      {report.ai_prediction ? ` · AI ${report.ai_prediction.predicted_category} ${(report.ai_prediction.confidence * 100).toFixed(0)}%` : ''}
                    </p>
                  </div>
                  <PriorityBadge score={report.priority_score} />
                </Link>
              ))}
            </div>
            <Pagination page={page} pages={Math.ceil(total / 12)} total={total} onChange={setPage} />
          </>
        )}
      </Card>
    </div>
  )
}
