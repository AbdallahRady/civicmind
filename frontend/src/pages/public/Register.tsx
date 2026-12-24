import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useI18n } from '../../lib/i18n'

export default function Register() {
  const { t, lang } = useI18n()
  const { register } = useAuth()
  const navigate = useNavigate()
  const [districts, setDistricts] = useState<{ name: string }[]>([])
  const [form, setForm] = useState({ full_name: '', email: '', password: '', phone: '', district: '', preferred_language: lang })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.districts().then((data: any) => setDistricts(data.items || [])).catch(() => undefined)
  }, [])

  const update = (key: string, value: string) => setForm((prev) => ({ ...prev, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await register({ ...form, preferred_language: lang })
      navigate('/app')
    } catch (err: any) {
      setError(err.message || 'Registration failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <h1 className="text-2xl font-bold text-ink">{t('register_title')}</h1>
      <form onSubmit={submit} className="card p-6 mt-6 space-y-4">
        <label className="block">
          <span className="label">{t('full_name')}</span>
          <input className="input" value={form.full_name} onChange={(e) => update('full_name', e.target.value)} required minLength={2} />
        </label>
        <label className="block">
          <span className="label">{t('email')}</span>
          <input className="input" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} required />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">{t('phone')}</span>
            <input className="input" value={form.phone} onChange={(e) => update('phone', e.target.value)} placeholder="+2010..." />
          </label>
          <label className="block">
            <span className="label">{t('district')}</span>
            <select className="input" value={form.district} onChange={(e) => update('district', e.target.value)}>
              <option value="">—</option>
              {districts.map((district) => (
                <option key={district.name} value={district.name}>{district.name}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="label">{t('password')}</span>
          <input className="input" type="password" value={form.password} onChange={(e) => update('password', e.target.value)} required minLength={8} />
          <span className="text-xs text-muted mt-1 block">8+ characters, letters and numbers</span>
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? t('loading') : t('sign_up')}</button>
        <p className="text-sm text-muted text-center">
          {t('have_account')} <Link className="link" to="/login">{t('sign_in')}</Link>
        </p>
      </form>
    </div>
  )
}
