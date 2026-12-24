import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatDateTime } from '../../lib/format'
import { Card, EmptyState, Spinner } from '../../components/ui'

export default function ReviewHistory() {
  const { t, lang } = useI18n()
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.adminReviews()
      .then((data: any) => setItems(data.items || []))
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-ink">{t('review_history_title')}</h1>
      <Card className="overflow-hidden">
        {loading ? <Spinner /> : items.length === 0 ? <EmptyState title={t('no_results')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-surface">
                <tr>
                  <th className="th">{t('action')}</th>
                  <th className="th">{t('report')}</th>
                  <th className="th">{t('status')}</th>
                  <th className="th">{t('actor')}</th>
                  <th className="th">{t('details')}</th>
                  <th className="th">{t('date')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-surface/50">
                    <td className="td font-medium text-ink text-xs">{item.action}</td>
                    <td className="td text-xs">
                      <Link className="link" to={`/report/${item.report_id}`}>{item.report_reference}</Link>
                      <span className="block text-muted truncate max-w-[220px]">{item.report_title}</span>
                    </td>
                    <td className="td text-xs text-muted">{item.from_status || '—'} → {item.to_status || '—'}</td>
                    <td className="td text-xs">{item.reviewer || '—'}</td>
                    <td className="td text-xs text-muted max-w-[240px] truncate">{item.notes || '—'}</td>
                    <td className="td text-xs text-muted">{formatDateTime(item.created_at, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
