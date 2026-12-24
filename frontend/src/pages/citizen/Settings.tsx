import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useI18n } from '../../lib/i18n'
import { Card, Field } from '../../components/ui'

export default function CitizenSettings() {
  const { t, lang, setLang } = useI18n()
  const { user, refresh } = useAuth()
  const [form, setForm] = useState({ full_name: '', phone: '', district: '', notifications_email: true, password: '' })
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (user) {
      setForm((prev) => ({
        ...prev,
        full_name: user.full_name,
        phone: user.phone || '',
        district: user.district || '',
        notifications_email: (user as any).notifications_email ?? true,
      }))
    }
  }, [user])

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      const payload: Record<string, any> = {
        full_name: form.full_name, phone: form.phone || null, district: form.district || null,
        notifications_email: form.notifications_email, preferred_language: lang,
      }
      if (form.password) payload.password = form.password
      await api.updateMe(payload)
      await refresh()
      setSaved(true)
      setForm((prev) => ({ ...prev, password: '' }))
      setTimeout(() => setSaved(false), 2500)
    } catch (err: any) {
      setError(err.message || 'Failed to save')
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold text-ink">{t('settings_title')}</h1>
      <Card className="p-5">
        <form onSubmit={save} className="space-y-4">
          <Field label={t('full_name')}>
            <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required />
          </Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label={t('phone')}>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label={t('district')}>
              <input className="input" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} />
            </Field>
          </div>
          <Field label={t('preferred_language')}>
            <select className="input" value={lang} onChange={(e) => setLang(e.target.value as 'ar' | 'en')}>
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={form.notifications_email} onChange={(e) => setForm({ ...form, notifications_email: e.target.checked })} />
            {t('email_notifications')}
          </label>
          <Field label={t('new_password')} hint="8+ characters">
            <input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex items-center gap-3">
            <button className="btn-primary">{t('save')}</button>
            {saved && <span className="text-sm text-primary">{t('account_saved')}</span>}
          </div>
        </form>
      </Card>
      <Card className="p-5 text-sm text-muted">
        <p><span className="font-medium text-ink">{t('email')}:</span> {user?.email}</p>
        <p className="mt-1"><span className="font-medium text-ink">{t('role')}:</span> {t(`role_${user?.role || 'citizen'}`)}</p>
      </Card>
    </div>
  )
}
