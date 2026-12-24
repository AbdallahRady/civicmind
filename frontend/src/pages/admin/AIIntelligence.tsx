import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatDateTime } from '../../lib/format'
import { Bar, Card, Spinner, StatCard } from '../../components/ui'

export default function AIIntelligence() {
  const { t, lang } = useI18n()
  const [summary, setSummary] = useState<any>(null)
  const [models, setModels] = useState<any>(null)
  const [threshold, setThreshold] = useState(0.45)
  const [saved, setSaved] = useState(false)

  const load = () => {
    api.aiSummary().then((d: any) => { setSummary(d); setThreshold(d.config?.classification_threshold ?? 0.45) }).catch(() => undefined)
    api.models().then(setModels).catch(() => undefined)
  }

  useEffect(load, [])

  if (!summary) return <Spinner />

  const saveThreshold = async () => {
    await api.updateSetting('ai', { ...(summary.config || {}), classification_threshold: Number(threshold) })
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    load()
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">{t('ai_intelligence')}</h1>
        <p className="text-sm text-muted mt-1">{t('ai_intelligence_sub')}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label={t('predictions')} value={summary.predictions_completed} hint={`${summary.predictions_total} ${t('jobs')}`} />
        <StatCard label={t('avg_confidence')} value={`${(summary.avg_confidence * 100).toFixed(1)}%`} tone="primary" />
        <StatCard label={t('agreement')} value={`${summary.agreement_rate}%`} />
        <StatCard label={t('requires_review')} value={summary.requires_review} tone="warn" />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="p-4">
          <h2 className="font-semibold text-ink text-sm mb-2">{t('model_runtime')}</h2>
          <dl className="text-xs space-y-1.5">
            <div className="flex justify-between gap-2"><dt className="text-muted">{t('model')}</dt><dd className="text-ink font-medium text-end break-all">{summary.runtime.image_model}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">pretrained</dt><dd className="text-ink text-end break-all">{summary.runtime.image_pretrained}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">text</dt><dd className="text-ink text-end break-all">{summary.runtime.text_model}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">device</dt><dd className="text-ink">{summary.runtime.device}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">clip loaded</dt><dd className={summary.runtime.clip_loaded ? 'text-primary' : 'text-amber-600'}>{String(summary.runtime.clip_loaded)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted">text model loaded</dt><dd className={summary.runtime.text_model_loaded ? 'text-primary' : 'text-amber-600'}>{String(summary.runtime.text_model_loaded)}</dd></div>
          </dl>
          <div className="mt-3 pt-3 border-t border-line">
            <label className="text-xs text-muted">{t('classification_threshold')}</label>
            <div className="flex items-center gap-2 mt-1">
              <input className="input py-1" type="number" step="0.05" min="0" max="1" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
              <button className="btn-primary px-3 py-1 text-xs" onClick={saveThreshold}>{t('save')}</button>
            </div>
            {saved && <p className="text-xs text-primary mt-1">{t('saved')}</p>}
          </div>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <h2 className="font-semibold text-ink text-sm mb-2">{t('by_category')} — {t('predictions')}</h2>
          <div className="space-y-2">
            {Object.entries(summary.by_predicted_category || {}).sort((a: any, b: any) => b[1] - a[1]).map(([slug, count]: any) => (
              <div key={slug} className="flex items-center gap-3">
                <span className="w-40 text-xs text-muted truncate">{slug}</span>
                <div className="flex-1"><Bar value={count} max={Math.max(...Object.values(summary.by_predicted_category as any) as number[])} /></div>
                <span className="w-10 text-end text-xs text-ink">{count}</span>
              </div>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-3 mt-4">
            <div className="border border-line rounded-lg p-3">
              <p className="text-xs text-muted">{t('duplicate_suggestions')}</p>
              <p className="text-xl font-bold text-ink">{summary.duplicates_pending}</p>
            </div>
            <div className="border border-line rounded-lg p-3">
              <p className="text-xs text-muted">{t('confirmed_duplicates')}</p>
              <p className="text-xl font-bold text-primary">{summary.duplicates_confirmed}</p>
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 pt-4"><h2 className="font-semibold text-ink text-sm">{t('jobs')}</h2></div>
        <div className="overflow-x-auto mt-2">
          <table className="w-full">
            <thead className="bg-surface">
              <tr>
                <th className="th">ID</th>
                <th className="th">type</th>
                <th className="th">{t('job_status')}</th>
                <th className="th">{t('attempts')}</th>
                <th className="th">{t('duration')}</th>
                <th className="th">{t('date')}</th>
              </tr>
            </thead>
            <tbody>
              {(summary.recent_jobs || []).map((job: any) => (
                <tr key={job.id}>
                  <td className="td font-mono text-xs">{job.id.slice(0, 8)}</td>
                  <td className="td text-xs">{job.type}</td>
                  <td className="td"><span className={`badge ${job.status === 'succeeded' ? 'bg-primary/10 text-primary' : job.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{job.status}</span></td>
                  <td className="td text-xs">{job.attempts}</td>
                  <td className="td text-xs">{job.duration_ms} ms</td>
                  <td className="td text-xs text-muted">{formatDateTime(job.created_at, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
