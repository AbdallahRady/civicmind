import React, { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { api } from '../lib/api'

const icons: Record<string, string> = {
  overview: '▦', submit: '＋', reports: '▤', notifications: '◔', settings: '⚙', queue: '☑', map: '◉',
  ai: '✧', patterns: '◈', analytics: '◫', users: '☰', audit: '◷', history: '↺', home: '⌂',
}

function NavItem({ to, label, icon, badge }: { to: string; label: string; icon: string; badge?: number }) {
  return (
    <NavLink
      to={to}
      end={to.split('/').length <= 3}
      className={({ isActive }) =>
        `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
          isActive ? 'bg-white/12 text-white font-semibold' : 'text-white/70 hover:bg-white/8 hover:text-white'
        }`
      }
    >
      <span className="text-base opacity-80">{icons[icon] || '•'}</span>
      <span className="flex-1">{label}</span>
      {badge ? <span className="rounded-full bg-secondary px-1.5 text-[11px] font-bold text-white">{badge}</span> : null}
    </NavLink>
  )
}

export default function Layout() {
  const { user, logout } = useAuth()
  const { t, lang, setLang } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    if (!user) return
    api.notifications(lang).then((data: any) => setUnread(data.unread || 0)).catch(() => undefined)
  }, [user, lang, location.pathname])

  const role = user?.role || 'citizen'

  const sections: { title: string; items: { to: string; label: string; icon: string; badge?: number }[] }[] = []

  if (role === 'citizen') {
    sections.push({
      title: t('section_citizen'),
      items: [
        { to: '/app', label: t('nav_overview'), icon: 'overview' },
        { to: '/app/submit', label: t('nav_submit'), icon: 'submit' },
        { to: '/app/reports', label: t('nav_my_reports'), icon: 'reports' },
        { to: '/app/notifications', label: t('nav_notifications'), icon: 'notifications', badge: unread },
        { to: '/app/settings', label: t('nav_settings'), icon: 'settings' },
      ],
    })
  }
  if (role === 'reviewer' || role === 'admin') {
    sections.push({
      title: t('section_reviewer'),
      items: [
        { to: '/review', label: t('nav_queue'), icon: 'queue' },
        { to: '/review/history', label: t('nav_history'), icon: 'history' },
      ],
    })
  }
  if (role === 'admin') {
    sections.push({
      title: t('section_admin'),
      items: [
        { to: '/admin', label: t('nav_overview'), icon: 'overview' },
        { to: '/admin/map', label: t('nav_city_map'), icon: 'map' },
        { to: '/admin/reports', label: t('nav_reports'), icon: 'reports' },
        { to: '/admin/ai', label: t('nav_ai'), icon: 'ai' },
        { to: '/admin/patterns', label: t('nav_patterns'), icon: 'patterns' },
        { to: '/admin/analytics', label: t('nav_analytics'), icon: 'analytics' },
        { to: '/admin/users', label: t('nav_users'), icon: 'users' },
        { to: '/admin/settings', label: t('nav_settings'), icon: 'settings' },
      ],
    })
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen flex bg-surface">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-navy text-white">
        <div className="px-5 py-5 border-b border-white/10">
          <Link to="/" className="flex items-center gap-2">
            <span className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center font-bold">C</span>
            <span>
              <span className="block font-semibold leading-tight">{t('app_name')}</span>
              <span className="block text-[11px] text-white/60">{t('tagline')}</span>
            </span>
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto scroll-thin px-3 py-4 space-y-5">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-white/40">{section.title}</p>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <NavItem key={item.to} {...item} />
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3 space-y-1">
          <NavItem to="/" label={t('nav_public')} icon="home" />
          <button onClick={handleLogout} className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/70 hover:bg-white/8 hover:text-white">
            <span className="opacity-80">⏻</span> {t('logout')}
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-line flex items-center justify-between px-4 lg:px-6 sticky top-0 z-40">
          <div className="flex items-center gap-3">
            <Link to="/" className="lg:hidden font-semibold text-ink">{t('app_name')}</Link>
            <span className="hidden lg:inline text-sm text-muted">{t('pilot_city')}: <span className="font-medium text-ink">{lang === 'ar' ? 'المنيا' : 'Minya'}</span></span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex rounded-lg border border-line overflow-hidden text-xs">
              {(['en', 'ar'] as const).map((code) => (
                <button
                  key={code}
                  onClick={() => setLang(code)}
                  className={`px-2.5 py-1.5 font-semibold ${lang === code ? 'bg-primary text-white' : 'bg-white text-muted hover:bg-surface'}`}
                >
                  {code === 'ar' ? 'العربية' : 'EN'}
                </button>
              ))}
            </div>
            {user && (
              <div className="flex items-center gap-2">
                <div className="hidden sm:block text-end">
                  <p className="text-sm font-medium text-ink leading-tight">{user.full_name}</p>
                  <p className="text-[11px] text-muted">{t(`role_${user.role}`)}</p>
                </div>
                <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold text-sm">
                  {user.full_name.slice(0, 1)}
                </div>
              </div>
            )}
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-6 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
