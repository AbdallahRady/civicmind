import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useI18n } from '../../lib/i18n'
import { categoryName, formatDateTime, timeAgo } from '../../lib/format'
import { Bar, Card, ErrorState, Field, Modal, PriorityBadge, Spinner, StatusBadge } from '../../components/ui'
import MapView from '../../components/MapView'
import type { Report } from '../../lib/types'

export default function ReportDetailPage() {
  const { id } = useParams()
  const { t, lang } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notes, setNotes] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [categories, setCategories] = useState<any[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const isStaff = user?.role === 'reviewer' || user?.role === 'admin'

  const load = () => {
    if (!id) return
    setLoading(true)
    api.report(id)
      .then((data: any) => { setReport(data); setCategoryId(data.category?.id || '') })
      .catch((err: any) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(load, [id])
  useEffect(() => { if (isStaff) api.categories().then((d: any) => setCategories(d.items || [])).catch(() => undefined) }, [isStaff])

  const decide = async (action: string, extra: Record<string, any> = {}) => {
    if (!report) return
    setBusy(true)
    setMessage('')
    try {
      await api.adminReview(report.id, { action, notes: notes || undefined, ...extra })
      setMessage(t('decision_done'))
      setNotes('')
      load()
    } catch (err: any) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  const changeStatus = async (status: string) => {
    if (!report) return
    setBusy(true)
    try {
      await api.adminStatus(report.id, status, notes || undefined)
      setMessage(t('decision_done'))
      load()
    } catch (err: any) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Spinner />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!report) return null

  const prediction = report.ai_prediction
  const scores = prediction?.scores || {}
  const maxScore = Math.max(...Object.values(scores), 0.0001)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <button onClick={() => navigate(-1)} className="hover:text-ink">← {t('back')}</button>
            <span>·</span>
            <span>{report.reference}</span>
          </div>
          <h1 className="text-2xl font-bold text-ink mt-1">{report.title}</h1>
          <p className="text-sm text-muted mt-1">
            {categoryName(report.category, lang)} · {report.district || '—'} · {formatDateTime(report.created_at, lang)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={report.status} />
          <PriorityBadge score={report.priority_score} />
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <Card className="overflow-hidden">
            {report.images && report.images.length > 0 ? (
              <img src={report.images[0].url} alt={report.title} className="w-full max-h-[380px] object-cover" />
            ) : (
              <div className="h-48 bg-surface flex items-center justify-center text-sm text-muted">{t('no_photo')}</div>
            )}
            <div className="p-4">
              <p className="text-sm text-ink leading-relaxed whitespace-pre-line">{report.description}</p>
              <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
                <span>{t('severity')}: <strong className="text-ink">{report.severity}/5</strong></span>
                <span>{t('affected_area')}: <strong className="text-ink">{Math.round(report.affected_area_m2)}</strong></span>
                <span>{t('reporter')}: <strong className="text-ink">{report.reporter?.display_name || (report.is_mine ? user?.full_name : '—')}</strong></span>
                <span>{report.location_fuzzed ? t('location_hidden') : t('exact_location')}</span>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-ink">{t('ai_prediction')}</h2>
              {prediction && (
                <span className={`badge ${prediction.requires_review ? 'bg-amber-100 text-amber-800' : 'bg-primary/10 text-primary'}`}>
                  {prediction.requires_review ? t('requires_review') : `${t('confidence')} ${(prediction.confidence * 100).toFixed(1)}%`}
                </span>
              )}
            </div>
            {!prediction ? (
              <p className="text-sm text-muted">{t('ai_processing')}</p>
            ) : (
              <div className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted">{t('category')}</p>
                    <p className="text-sm font-semibold text-ink mt-0.5">{prediction.predicted_category}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted">{t('confidence')}</p>
                    <p className="text-sm font-semibold text-ink mt-0.5">{(prediction.confidence * 100).toFixed(1)}%</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wide text-muted">{t('threshold')}</p>
                    <p className="text-sm font-semibold text-ink mt-0.5">{(prediction.threshold * 100).toFixed(0)}%</p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {Object.entries(scores).sort((a, b) => b[1] - a[1]).map(([slug, value]) => (
                    <div key={slug} className="flex items-center gap-3">
                      <span className="w-40 text-xs text-muted truncate">{slug}</span>
                      <div className="flex-1"><Bar value={value} max={maxScore} color={slug === prediction.predicted_category ? '#087F5B' : '#9DB4AC'} /></div>
                      <span className="w-12 text-end text-xs text-ink">{(value * 100).toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-muted">
                  {t('model')}: {prediction.model_name} · {prediction.model_version} · {prediction.latency_ms} ms · {prediction.processing_status}
                </p>
                {isStaff && (
                  <button className="btn-ghost text-xs" disabled={busy} onClick={async () => { await api.classify(report.id, true); setTimeout(load, 3500) }}>
                    {t('reprocess_ai')}
                  </button>
                )}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold text-ink mb-3">{t('duplicate_candidates')}</h2>
            {(!report.duplicates || report.duplicates.length === 0) ? (
              <p className="text-sm text-muted">{t('no_duplicates')}</p>
            ) : (
              <div className="space-y-3">
                {report.duplicates.map((candidate) => (
                  <div key={candidate.similarity_id} className="border border-line rounded-lg p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link to={`/report/${candidate.report_id}`} className="text-sm font-medium text-ink hover:text-primary">
                          {candidate.reference} — {candidate.title}
                        </Link>
                        <p className="text-xs text-muted mt-0.5">
                          {candidate.district || '—'} · {candidate.distance_m ? `${Math.round(candidate.distance_m)} m` : '—'} ·{' '}
                          {candidate.time_gap_days !== undefined ? `${candidate.time_gap_days.toFixed(1)} d` : '—'} · <StatusBadge status={candidate.status} />
                        </p>
                      </div>
                      <div className="text-end shrink-0">
                        <p className="text-lg font-bold text-primary">{(candidate.similarity_score * 100).toFixed(0)}%</p>
                        <p className="text-[11px] text-muted">{t('similarity')}</p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {Object.entries(candidate.components || {}).map(([key, value]) => (
                        <span key={key} className="badge bg-surface text-muted border border-line">
                          {key} {(Number(value) * 100).toFixed(0)}
                        </span>
                      ))}
                      {candidate.review_status !== 'pending' && (
                        <span className="badge bg-violet-100 text-violet-700">{candidate.review_status}</span>
                      )}
                    </div>
                    {isStaff && candidate.review_status === 'pending' && (
                      <div className="mt-2 flex gap-2">
                        <button className="btn-primary px-3 py-1 text-xs" disabled={busy}
                          onClick={() => decide('confirm_duplicate', { duplicate_of_report_id: candidate.report_id, similarity_id: candidate.similarity_id })}>
                          {t('confirm_duplicate')}
                        </button>
                        <button className="btn-ghost px-3 py-1 text-xs" disabled={busy}
                          onClick={() => decide('reject_duplicate', { similarity_id: candidate.similarity_id })}>
                          {t('reject_duplicate')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h2 className="font-semibold text-ink mb-3">{t('timeline')}</h2>
            <ol className="relative border-s border-line ms-2 space-y-4">
              {(report.timeline || []).map((event, index) => (
                <li key={index} className="ms-4">
                  <span className="absolute -start-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                  <p className="text-sm font-medium text-ink">{event.event} {event.status ? `→ ${event.status}` : ''}</p>
                  <p className="text-xs text-muted">{formatDateTime(event.at, lang)}{event.actor ? ` · ${event.actor}` : ''}</p>
                  {event.notes && <p className="text-xs text-muted mt-0.5">{event.notes}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-3">
            <h2 className="font-semibold text-ink text-sm mb-2">{t('report_location_label')}</h2>
            <MapView center={[report.latitude, report.longitude]} zoom={15} height="220px" reports={[report]} picked={[report.latitude, report.longitude]} />
            <p className="text-[11px] text-muted mt-2">{report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}</p>
          </Card>

          {report.priority && (
            <Card className="p-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-semibold text-ink text-sm">{t('priority_breakdown')}</h2>
                <span className="text-sm font-bold text-primary">{(report.priority.score * 100).toFixed(0)}</span>
              </div>
              <div className="space-y-2">
                {Object.entries(report.priority.components).map(([key, component]) => (
                  <div key={key}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-ink font-medium">{key}</span>
                      <span className="text-muted">{component.value.toFixed(2)} × {component.weight} = {component.contribution.toFixed(3)}</span>
                    </div>
                    <Bar value={component.contribution} max={0.4} />
                    <p className="text-[11px] text-muted mt-0.5">{component.reason}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {isStaff && (
            <Card className="p-4 space-y-3">
              <h2 className="font-semibold text-ink text-sm">{t('submit_decision')}</h2>
              <Field label={t('reviewer_note')}>
                <textarea className="input min-h-[70px]" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary px-3 py-1.5 text-xs" disabled={busy} onClick={() => decide('verify')}>{t('verify')}</button>
                <button className="btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={() => decide('reject')}>{t('reject')}</button>
                <button className="btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={() => decide('request_info')}>{t('request_info')}</button>
              </div>
              <Field label={t('adjust_category')}>
                <div className="flex gap-2">
                  <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{categoryName(category, lang)}</option>
                    ))}
                  </select>
                  <button className="btn-ghost px-3 text-xs shrink-0" disabled={busy || !categoryId}
                    onClick={() => decide('adjust_category', { category_id: categoryId })}>{t('save')}</button>
                </div>
              </Field>
              <Field label={t('set_status')}>
                <select className="input" value="" onChange={(e) => e.target.value && changeStatus(e.target.value)}>
                  <option value="">—</option>
                  {(report.allowed_transitions || []).filter((s) => s !== 'cancelled_by_citizen').map((status) => (
                    <option key={status} value={status}>{t(`status_${status}`)}</option>
                  ))}
                </select>
              </Field>
              {message && <p className="text-xs text-primary">{message}</p>}
            </Card>
          )}

          <Card className="p-4">
            <h2 className="font-semibold text-ink text-sm mb-2">{t('review_history')}</h2>
            {(report.review_history || []).length === 0 ? (
              <p className="text-xs text-muted">{t('no_results')}</p>
            ) : (
              <ul className="space-y-2">
                {report.review_history!.map((action) => (
                  <li key={action.id} className="text-xs">
                    <p className="font-medium text-ink">{action.action} {action.to_status ? `→ ${action.to_status}` : ''}</p>
                    <p className="text-muted">{action.reviewer_name || '—'} · {timeAgo(action.created_at, lang)}</p>
                    {action.notes && <p className="text-muted mt-0.5">{action.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
