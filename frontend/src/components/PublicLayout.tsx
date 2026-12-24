import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'

export default function PublicLayout() {
  const { t, lang, setLang } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <header className="border-b border-line bg-white sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-lg bg-primary text-white flex items-center justify-center font-bold">C</span>
            <span>
              <span className="block font-semibold text-ink leading-tight">{t('app_name')}</span>
              <span className="block text-[11px] text-muted">{t('tagline')}</span>
            </span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm">
            <NavLink to="/about" className={({ isActive }) => (isActive ? 'text-primary font-semibold' : 'text-muted hover:text-ink')}>{t('about_title')}</NavLink>
            <NavLink to="/how-it-works" className={({ isActive }) => (isActive ? 'text-primary font-semibold' : 'text-muted hover:text-ink')}>{t('how_title')}</NavLink>
          </nav>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-line overflow-hidden text-xs">
              {(['en', 'ar'] as const).map((code) => (
                <button key={code} onClick={() => setLang(code)}
                  className={`px-2.5 py-1.5 font-semibold ${lang === code ? 'bg-primary text-white' : 'bg-white text-muted hover:bg-surface'}`}>
                  {code === 'ar' ? 'العربية' : 'EN'}
                </button>
              ))}
            </div>
            {user ? (
              <button className="btn-primary" onClick={() => navigate(user.role === 'admin' ? '/admin' : user.role === 'reviewer' ? '/review' : '/app')}>
                {t('nav_overview')}
              </button>
            ) : (
              <>
                <Link to="/login" className="btn-ghost">{t('sign_in')}</Link>
                <Link to="/register" className="btn-primary">{t('sign_up')}</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-line bg-surface">
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted">
          <span>{t('app_name')} · {t('tagline')}</span>
          <span>{t('footer_note')}</span>
        </div>
      </footer>
    </div>
  )
}
