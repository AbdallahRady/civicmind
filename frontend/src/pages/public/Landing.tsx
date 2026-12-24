import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import type { Category, Report } from '../../lib/types'
import MapView from '../../components/MapView'
import { categoryName } from '../../lib/format'

export default function Landing() {
  const { t, lang } = useI18n()
  const [stats, setStats] = useState<any>(null)
  const [reports, setReports] = useState<Report[]>([])
  const [categories, setCategories] = useState<Category[]>([])

  useEffect(() => {
    api.publicStats().then(setStats).catch(() => undefined)
    api.reports({ page_size: 300, sort: 'recent' }).then((data: any) => setReports(data.items || [])).catch(() => undefined)
    api.categories().then((data: any) => setCategories(data.items || [])).catch(() => undefined)
  }, [])

  const steps = [
    { n: '01', title: t('step1_title'), body: t('step1_body') },
    { n: '02', title: t('step2_title'), body: t('step2_body') },
    { n: '03', title: t('step3_title'), body: t('step3_body') },
    { n: '04', title: t('step4_title'), body: t('step4_body') },
  ]

  return (
    <div>
      <section className="bg-navy text-white">
        <div className="max-w-6xl mx-auto px-4 py-16 lg:py-24 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80">
              <span className="h-1.5 w-1.5 rounded-full bg-secondary" /> {lang === 'ar' ? 'المنيا، مصر — مدينة تجريبية' : 'Minya, Egypt — pilot city'}
            </span>
            <h1 className="mt-4 text-3xl lg:text-5xl font-bold leading-tight">{t('hero_title')}</h1>
            <p className="mt-4 text-white/70 leading-relaxed max-w-xl">{t('hero_sub')}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/register" className="btn bg-secondary text-white hover:bg-primary">{t('cta_report')}</Link>
              <Link to="/how-it-works" className="btn bg-white/10 text-white hover:bg-white/20">{t('cta_how')}</Link>
            </div>
            <dl className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: t('stat_reports'), value: stats?.total_reports },
                { label: t('stat_resolved'), value: stats?.resolved_reports },
                { label: t('stat_citizens'), value: stats?.citizens },
                { label: t('stat_districts'), value: stats?.districts_covered },
              ].map((item) => (
                <div key={item.label}>
                  <dd className="text-2xl font-bold text-secondary">{item.value ?? '—'}</dd>
                  <dt className="text-[11px] uppercase tracking-wide text-white/50 mt-0.5">{item.label}</dt>
                </div>
              ))}
            </dl>
          </div>
          <div className="bg-white rounded-2xl p-2 shadow-xl">
            <MapView
              center={[28.0997, 30.7525]}
              zoom={12}
              height="380px"
              reports={reports}
              clusterMarkers
            />
            <div className="flex flex-wrap gap-2 px-2 py-2">
              {categories.map((category) => (
                <span key={category.id} className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />
                  {categoryName(category, lang)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 py-16">
        <h2 className="text-2xl font-bold text-ink">{t('landing_how_title')}</h2>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map((step) => (
            <div key={step.n} className="card p-5">
              <span className="text-xs font-bold text-primary">{step.n}</span>
              <h3 className="mt-2 font-semibold text-ink">{step.title}</h3>
              <p className="mt-1.5 text-sm text-muted leading-relaxed">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-surface border-y border-line">
        <div className="max-w-6xl mx-auto px-4 py-14 grid lg:grid-cols-3 gap-8 items-start">
          <div>
            <h2 className="text-xl font-bold text-ink">{t('landing_map_title')}</h2>
            <p className="mt-2 text-sm text-muted">{t('landing_map_sub')}</p>
            <div className="mt-4 space-y-2">
              {categories.slice(0, 6).map((category) => (
                <div key={category.id} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-ink">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: category.color }} />
                    {categoryName(category, lang)}
                  </span>
                  <span className="text-muted">
                    {reports.filter((r) => r.category?.slug === category.slug).length}
                  </span>
                </div>
              ))}
            </div>
            <Link to="/register" className="btn-primary mt-5">{t('cta_report')}</Link>
          </div>
          <div className="lg:col-span-2">
            <MapView center={[28.0997, 30.7525]} zoom={12} height="420px" reports={reports} clusterMarkers heat={false} />
          </div>
        </div>
      </section>
    </div>
  )
}
