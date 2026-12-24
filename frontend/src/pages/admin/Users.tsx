import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatDate } from '../../lib/format'
import { Card, Pagination, Spinner } from '../../components/ui'

export default function Users() {
  const { t, lang } = useI18n()
  const [items, setItems] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [loading, setLoading] = useState(true)

  const load = () => {
    setLoading(true)
    api.adminUsers({ page, page_size: 15, search: search || undefined, role: role || undefined })
      .then((d: any) => { setItems(d.items || []); setTotal(d.total || 0) })
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }

  useEffect(load, [page, role, search])

  const update = async (id: string, payload: Record<string, any>) => {
    await api.adminUpdateUser(id, payload)
    load()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">{t('user_management')}</h1>
        <div className="flex gap-2 text-xs">
          <input className="input py-1.5 w-48" placeholder={t('search')} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
          <select className="input py-1.5 w-auto" value={role} onChange={(e) => { setRole(e.target.value); setPage(1) }}>
            <option value="">{t('all')}</option>
            <option value="citizen">{t('role_citizen')}</option>
            <option value="reviewer">{t('role_reviewer')}</option>
            <option value="admin">{t('role_admin')}</option>
          </select>
        </div>
      </div>

      <Card className="overflow-hidden">
        {loading ? <Spinner /> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-surface">
                  <tr>
                    <th className="th">{t('full_name')}</th>
                    <th className="th">{t('email')}</th>
                    <th className="th">{t('district')}</th>
                    <th className="th">{t('role')}</th>
                    <th className="th">{t('report_count')}</th>
                    <th className="th">{t('status')}</th>
                    <th className="th">{t('joined')}</th>
                    <th className="th">{t('actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((user) => (
                    <tr key={user.id} className="hover:bg-surface/50">
                      <td className="td font-medium text-ink">{user.full_name}</td>
                      <td className="td text-xs text-muted">{user.email}</td>
                      <td className="td text-xs">{user.district || '—'}</td>
                      <td className="td">
                        <select className="input py-1 text-xs w-auto" value={user.role} onChange={(e) => update(user.id, { role: e.target.value })}>
                          <option value="citizen">{t('role_citizen')}</option>
                          <option value="reviewer">{t('role_reviewer')}</option>
                          <option value="admin">{t('role_admin')}</option>
                        </select>
                      </td>
                      <td className="td text-xs">{user.report_count ?? 0}</td>
                      <td className="td">
                        <span className={`badge ${user.is_active ? 'bg-primary/10 text-primary' : 'bg-red-100 text-red-700'}`}>
                          {user.is_active ? t('active') : t('inactive')}
                        </span>
                      </td>
                      <td className="td text-xs text-muted">{formatDate(user.created_at, lang)}</td>
                      <td className="td">
                        <button className="btn-ghost px-2 py-1 text-xs" onClick={() => update(user.id, { is_active: !user.is_active })}>
                          {user.is_active ? t('deactivate') : t('activate')}
                        </button>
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
