import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { categoryName } from '../../lib/format'
import { Card, Field } from '../../components/ui'
import MapView from '../../components/MapView'
import type { Category } from '../../lib/types'

export default function SubmitReport() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const [categories, setCategories] = useState<Category[]>([])
  const [form, setForm] = useState({ title: '', description: '', category_id: '', severity: 3, affected_area_m2: 60 })
  const [picked, setPicked] = useState<[number, number] | null>([28.1006, 30.7531])
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api.categories().then((data: any) => {
      setCategories(data.items || [])
      if (data.items?.length) setForm((prev) => ({ ...prev, category_id: prev.category_id || data.items[0].id }))
    }).catch(() => undefined)
  }, [])

  const update = (key: string, value: any) => setForm((prev) => ({ ...prev, [key]: value }))

  const onFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] || null
    setFile(selected)
    if (preview) URL.revokeObjectURL(preview)
    setPreview(selected ? URL.createObjectURL(selected) : '')
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!picked) return
    setBusy(true)
    setError('')
    setStatus(t('submitting'))
    try {
      const report: any = await api.createReport({ ...form, latitude: picked[0], longitude: picked[1], language: lang })
      if (file) {
        setStatus(t('ai_processing'))
        const upload: any = await api.uploadImage(report.id, file)
        let job = await api.job(upload.ai_job_id)
        for (let i = 0; i < 40 && !['succeeded', 'failed'].includes(job.status); i++) {
          await new Promise((resolve) => setTimeout(resolve, 1000))
          job = await api.job(upload.ai_job_id)
        }
      }
      navigate(`/report/${report.id}`)
    } catch (err: any) {
      setError(err.message || 'Failed to submit report')
    } finally {
      setBusy(false)
      setStatus('')
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-ink">{t('submit_title')}</h1>
        <p className="text-sm text-muted mt-1">{t('submit_sub')}</p>
      </div>

      <form onSubmit={submit} className="grid lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3 p-5 space-y-4">
          <Field label={t('report_title_label')}>
            <input className="input" value={form.title} onChange={(e) => update('title', e.target.value)} required minLength={4} maxLength={180} />
          </Field>
          <Field label={t('report_desc_label')}>
            <textarea className="input min-h-[110px]" value={form.description} onChange={(e) => update('description', e.target.value)} required minLength={10} maxLength={4000} />
          </Field>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label={t('report_category_label')}>
              <select className="input" value={form.category_id} onChange={(e) => update('category_id', e.target.value)} required>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{categoryName(category, lang)}</option>
                ))}
              </select>
            </Field>
            <Field label={t('severity')} hint="1 – 5">
              <input className="input" type="number" min={1} max={5} value={form.severity} onChange={(e) => update('severity', Number(e.target.value))} />
            </Field>
          </div>
          <Field label={t('affected_area')}>
            <input className="input" type="number" min={1} max={20000} value={form.affected_area_m2} onChange={(e) => update('affected_area_m2', Number(e.target.value))} />
          </Field>
          <Field label={t('report_photo_label')} hint="JPEG, PNG or WEBP · max 8 MB">
            <input className="input" type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} />
          </Field>
          {preview && <img src={preview} alt="preview" className="h-40 w-full object-cover rounded-lg border border-line" />}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex items-center gap-3">
            <button className="btn-primary" disabled={busy || !picked}>{busy ? status || t('loading') : t('submit_report')}</button>
            {!picked && <span className="text-xs text-amber-600">{t('pick_location')}</span>}
          </div>
        </Card>

        <Card className="lg:col-span-2 p-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-semibold text-ink text-sm">{t('report_location_label')}</h2>
            <span className="text-[11px] text-muted">{picked ? `${picked[0].toFixed(5)}, ${picked[1].toFixed(5)}` : t('pick_location')}</span>
          </div>
          <MapView center={picked || [28.0997, 30.7525]} zoom={14} height="420px" reports={[]} picked={picked} onPick={(lat, lon) => setPicked([lat, lon])} />
          <p className="text-xs text-muted mt-2">{t('pick_location')}</p>
        </Card>
      </form>
    </div>
  )
}
