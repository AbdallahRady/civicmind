import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { categoryName, formatDate } from '../../lib/format'
import { Card, EmptyState, Pagination, PriorityBadge, Spinner, StatusBadge } from '../../components/ui'
import type { Category, Report } from '../../lib/types'

export default function AdminReports() {
  const { t, lang } = useI18n()
  const [items, setItems] = useState<Report[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [categories, setCategories] = useState<Category[]>([])
  const [filters, setFilters] = useState({ search: '', category: '', status: '', sort: 'recent' })
  const [loading, setLoading] = useState(true)

  useEffect(() => { api.categories().then((d: any) => setCategories(d.items || [])).catch(() => undefined) }, [])

  const load = () => {
    setLoading(true)
    api.adminReports({
      page, page_size: 15, search: filters.search || undefined, category: filters.category || undefined,
      status: filters.status ? [filters.status] : undefined, sort: filters.sort,
    })
      .then((d: any) => { setItems(d.items || []); setTotal(d.total || 0) })
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }

  useEffect(load, [page, filters])

  const changeStatus = async (id: string, status: string) => {
    await api.adminStatus(id, status)
    load()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">{t('reports_management')}</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <input className="input py-1.5 w-48" placeholder={t('search')} value={filters.search} onChange={(e) => { setFilters({ ...filters, search: e.target.value }); setPage(1) }} />
          <select className="input py-1.5 w-auto" value={filters.category} onChange={(e) => { setFilters({ ...filters, category: e.target.value }); setPage(1) }}>
            <option value="">{t('all_categories')}</option>
            {categories.map((category) => <option key={category.id} value={category.slug}>{categoryName(category, lang)}</option>)}
          </select>
          <select className="input py-1.5 w-auto" value={filters.status} onChange={(e) => { setFilters({ ...filters, status: e.target.value }); setPage(1) }}>
            <option value="">{t('all_statuses')}</option>
            {['submitted', 'under_review', 'verified', 'in_progress', 'resolved', 'rejected', 'duplicate'].map((status) => (
              <option key={status} value={status}>{t(`status_${status}`)}</option>
            ))}
          </select>
          <select className="input py-1.5 w-auto" value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
            <option value="recent">{t('newest')}</option>
            <option value="priority">{t('highest_priority')}</option>
            <option value="oldest">{t('oldest')}</option>
          </select>
        </div>
      </div>

      <Card className="overflow-hidden">
        {loading ? <Spinner /> : items.length === 0 ? <EmptyState title={t('no_results')} /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-surface">
                  <tr>
                    <th className="th">{t('report')}</th>
                    <th className="th">{t('category')}</th>
                    <th className="th">{t('district')}</th>
                    <th className="th">{t('status')}</th>
                    <th className="th">{t('priority')}</th>
                    <th className="th">{t('reporter')}</th>
                    <th className="th">{t('date')}</th>
                    <th className="th">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((report) => (
                    <tr key={report.id} className="hover:bg-surface/50">
                      <td className="td">
                        <Link to={`/report/${report.id}`} className="font-medium text-ink hover:text-primary">{report.reference}</Link>
                        <span className="block text-xs text-muted truncate max-w-[240px]">{report.title}</span>
                      </td>
                      <td className="td">{categoryName(report.category, lang)}</td>
                      <td className="td">{report.district || '—'}</td>
                      <td className="td"><StatusBadge status={report.status} /></td>
                      <td className="td"><PriorityBadge score={report.priority_score} /></td>
                      <td className="td text-xs">{report.reporter?.display_name || '—'}</td>
                      <td className="td text-muted text-xs">{formatDate(report.created_at, lang)}</td>
                      <td className="td">
                        <select className="input py-1 text-xs w-auto" value="" onChange={(e) => e.target.value && changeStatus(report.id, e.target.value)}>
                          <option value="">{t('set_status')}</option>
                          {['under_review', 'verified', 'in_progress', 'resolved', 'rejected'].map((status) => (
                            <option key={status} value={status}>{t(`status_${status}`)}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={Math.ceil(total / 15)} total={total} onChange={setPage} />
          </>
        )}
      </Card>
    </div>
  )
}
