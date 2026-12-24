import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatDateTime } from '../../lib/format'
import { Card, Pagination, Spinner } from '../../components/ui'

export default function AuditLog() {
  const { t, lang } = useI18n()
  const [items, setItems] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api.audit({ page, page_size: 20 })
      .then((d: any) => { setItems(d.items || []); setTotal(d.total || 0) })
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [page])

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-ink">{t('audit_title')}</h1>
      <Card className="overflow-hidden">
        {loading ? <Spinner /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-surface">
                  <tr>
                    <th className="th">{t('action')}</th>
                    <th className="th">{t('entity')}</th>
                    <th className="th">{t('actor')}</th>
                    <th className="th">IP</th>
                    <th className="th">{t('date')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-surface/50">
                      <td className="td font-medium text-ink text-xs">{item.action}</td>
                      <td className="td text-xs text-muted">{item.entity_type} · {item.entity_id?.slice(0, 8) || '—'}</td>
                      <td className="td text-xs">{item.actor || item.actor_role || '—'}</td>
                      <td className="td text-xs text-muted">{item.ip_address || '—'}</td>
                      <td className="td text-xs text-muted">{formatDateTime(item.created_at, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={Math.ceil(total / 20)} total={total} onChange={setPage} />
          </>
        )}
      </Card>
    </div>
  )
}
