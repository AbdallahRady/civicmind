import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { timeAgo } from '../../lib/format'
import { Card, EmptyState, Spinner } from '../../components/ui'
import type { Notification } from '../../lib/types'

export default function CitizenNotifications() {
  const { t, lang } = useI18n()
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)

  const load = () => {
    setLoading(true)
    api.notifications(lang).then((data: any) => setItems(data.items || [])).catch(() => undefined).finally(() => setLoading(false))
  }

  useEffect(load, [lang])

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-ink">{t('notifications_title')}</h1>
        <button className="btn-ghost text-xs" onClick={async () => { await api.readAllNotifications(); load() }}>{t('mark_all_read')}</button>
      </div>
      <Card>
        {loading ? <Spinner /> : items.length === 0 ? <EmptyState title={t('no_notifications')} /> : (
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={item.id} className={`p-4 ${item.is_read ? '' : 'bg-primary/5'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-ink">{item.title}</p>
                    <p className="text-sm text-muted mt-1">{item.body}</p>
                    {item.report_id && <Link to={`/report/${item.report_id}`} className="link text-xs mt-1 inline-block">{t('view')}</Link>}
                  </div>
                  <span className="text-[11px] text-muted shrink-0">{timeAgo(item.created_at, lang)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
