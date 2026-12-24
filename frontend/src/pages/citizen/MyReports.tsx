import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { categoryName, formatDate } from '../../lib/format'
import { Card, EmptyState, Pagination, PriorityBadge, Spinner, StatusBadge, Tabs } from '../../components/ui'
import type { Report } from '../../lib/types'

const tabs = ['all', 'submitted', 'under_review', 'verified', 'in_progress', 'resolved']

export default function MyReports() {
  const { t, lang } = useI18n()
  const [items, setItems] = useState<Report[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [tab, setTab] = useState('all')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api.reports({ mine: true, page, page_size: 12, status: tab === 'all' ? undefined : [tab] })
      .then((data: any) => { setItems(data.items || []); setTotal(data.total || 0) })
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [page, tab])

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">{t('my_reports_title')}</h1>
        <p className="text-sm text-muted mt-1">{t('citizen_overview_sub')}</p>
      </div>
      <Card className="overflow-hidden">
        <div className="px-3 pt-2">
          <Tabs tabs={tabs.map((key) => ({ key, label: key === 'all' ? t('all') : t(`status_${key}`) }))} active={tab} onChange={(key) => { setTab(key); setPage(1) }} />
        </div>
        {loading ? <Spinner /> : items.length === 0 ? (
          <EmptyState title={t('my_reports_empty')} action={<Link to="/app/submit" className="btn-primary">{t('nav_submit')}</Link>} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-surface">
                  <tr>
                    <th className="th">{t('report')}</th>
                    <th className="th">{t('category')}</th>
                    <th className="th">{t('status')}</th>
                    <th className="th">{t('priority')}</th>
                    <th className="th">{t('date')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((report) => (
                    <tr key={report.id} className="hover:bg-surface/50">
                      <td className="td">
                        <Link to={`/report/${report.id}`} className="flex items-center gap-3">
                          {report.image_url && <img src={report.image_url} alt="" className="h-10 w-12 rounded object-cover border border-line" />}
                          <span>
                            <span className="block font-medium text-ink">{report.title}</span>
                            <span className="block text-xs text-muted">{report.reference} · {report.district || '—'}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="td">{categoryName(report.category, lang)}</td>
                      <td className="td"><StatusBadge status={report.status} /></td>
                      <td className="td"><PriorityBadge score={report.priority_score} /></td>
                      <td className="td text-muted">{formatDate(report.created_at, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={Math.ceil(total / 12)} total={total} onChange={setPage} />
          </>
        )}
      </Card>
    </div>
  )
}
