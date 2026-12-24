import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import PublicLayout from './components/PublicLayout'
import { useAuth } from './lib/auth'
import { useI18n } from './lib/i18n'
import Landing from './pages/public/Landing'
import About from './pages/public/About'
import HowItWorks from './pages/public/HowItWorks'
import Login from './pages/public/Login'
import Register from './pages/public/Register'
import CitizenOverview from './pages/citizen/Overview'
import SubmitReport from './pages/citizen/Submit'
import MyReports from './pages/citizen/MyReports'
import CitizenNotifications from './pages/citizen/Notifications'
import CitizenSettings from './pages/citizen/Settings'
import ReportDetailPage from './pages/citizen/ReportDetail'
import ReviewQueue from './pages/reviewer/Queue'
import ReviewHistory from './pages/reviewer/History'
import AdminOverview from './pages/admin/Overview'
import CityMap from './pages/admin/CityMap'
import AdminReports from './pages/admin/Reports'
import AIIntelligence from './pages/admin/AIIntelligence'
import Patterns from './pages/admin/Patterns'
import Analytics from './pages/admin/Analytics'
import Users from './pages/admin/Users'
import AdminSettings from './pages/admin/Settings'
import AuditLog from './pages/admin/Audit'

function Protected({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  const { t } = useI18n()
  if (loading) return <div className="p-10 text-sm text-muted">{t('loading')}</div>
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="card p-6 max-w-lg mx-auto mt-10">
        <p className="font-semibold text-ink">{t('access_denied')}</p>
        <p className="text-sm text-muted mt-1">{t(`role_${user.role}`)} · {user.email}</p>
      </div>
    )
  }
  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/about" element={<About />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>

      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/app" element={<CitizenOverview />} />
        <Route path="/app/submit" element={<SubmitReport />} />
        <Route path="/app/reports" element={<MyReports />} />
        <Route path="/app/notifications" element={<CitizenNotifications />} />
        <Route path="/app/settings" element={<CitizenSettings />} />
        <Route path="/report/:id" element={<ReportDetailPage />} />

        <Route path="/review" element={<Protected roles={['reviewer', 'admin']}><ReviewQueue /></Protected>} />
        <Route path="/review/history" element={<Protected roles={['reviewer', 'admin']}><ReviewHistory /></Protected>} />

        <Route path="/admin" element={<Protected roles={['admin']}><AdminOverview /></Protected>} />
        <Route path="/admin/map" element={<Protected roles={['admin']}><CityMap /></Protected>} />
        <Route path="/admin/reports" element={<Protected roles={['admin']}><AdminReports /></Protected>} />
        <Route path="/admin/ai" element={<Protected roles={['admin']}><AIIntelligence /></Protected>} />
        <Route path="/admin/patterns" element={<Protected roles={['admin']}><Patterns /></Protected>} />
        <Route path="/admin/analytics" element={<Protected roles={['admin']}><Analytics /></Protected>} />
        <Route path="/admin/users" element={<Protected roles={['admin']}><Users /></Protected>} />
        <Route path="/admin/settings" element={<Protected roles={['admin']}><AdminSettings /></Protected>} />
        <Route path="/admin/audit" element={<Protected roles={['admin']}><AuditLog /></Protected>} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
