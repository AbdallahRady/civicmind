import { FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { useI18n } from '../../lib/i18n'

const demo = [
  { label: 'Citizen', email: 'citizen@civicmind.gov.eg', password: 'Citizen123!' },
  { label: 'Reviewer', email: 'hazem.elsayed@civicmind.gov.eg', password: 'Reviewer123!' },
  { label: 'Admin', email: 'admin@civicmind.gov.eg', password: 'Admin123!' },
]

export default function Login() {
  const { t } = useI18n()
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const user = await login(email, password)
      navigate(user.role === 'admin' ? '/admin' : user.role === 'reviewer' ? '/review' : '/app')
    } catch (err: any) {
      setError(err.message || 'Login failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <h1 className="text-2xl font-bold text-ink">{t('login_title')}</h1>
      <form onSubmit={submit} className="card p-6 mt-6 space-y-4">
        <label className="block">
          <span className="label">{t('email')}</span>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="block">
          <span className="label">{t('password')}</span>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? t('loading') : t('sign_in')}</button>
        <p className="text-sm text-muted text-center">
          {t('no_account')} <Link className="link" to="/register">{t('sign_up')}</Link>
        </p>
      </form>

      <div className="card p-4 mt-4 bg-surface">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t('demo_accounts')}</p>
        <div className="mt-2 space-y-1.5">
          {demo.map((account) => (
            <button
              key={account.email}
              onClick={() => { setEmail(account.email); setPassword(account.password) }}
              className="w-full flex items-center justify-between text-xs rounded-lg border border-line bg-white px-3 py-2 hover:border-primary"
            >
              <span className="font-semibold text-ink">{account.label}</span>
              <span className="text-muted">{account.email}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
