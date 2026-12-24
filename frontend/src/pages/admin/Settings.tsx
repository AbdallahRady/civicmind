import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { Card, Field, Spinner } from '../../components/ui'

export default function AdminSettings() {
  const { t, lang } = useI18n()
  const [configs, setConfigs] = useState<any>(null)
  const [categories, setCategories] = useState<any[]>([])
  const [savedKey, setSavedKey] = useState('')

  const load = () => {
    api.settings().then((d: any) => setConfigs(d.items)).catch(() => undefined)
    api.adminCategories().then((d: any) => setCategories(d.items || [])).catch(() => undefined)
  }

  useEffect(load, [])

  if (!configs) return <Spinner />

  const save = async (key: string) => {
    await api.updateSetting(key, configs[key])
    setSavedKey(key)
    setTimeout(() => setSavedKey(''), 2000)
  }

  const setWeight = (section: string, component: string, value: number) => {
    setConfigs({ ...configs, [section]: { ...configs[section], weights: { ...configs[section].weights, [component]: value } } })
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-ink">{t('admin_settings')}</h1>
        <p className="text-sm text-muted mt-1">{t('admin_settings_sub')}</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h2 className="font-semibold text-ink text-sm mb-2">{t('duplicate_candidates')}</h2>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(configs.duplicates.weights).map(([key, value]) => (
              <Field key={key} label={key}>
                <input className="input py-1" type="number" step="0.05" value={value as number} onChange={(e) => setWeight('duplicates', key, Number(e.target.value))} />
              </Field>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <Field label={t('threshold')}>
              <input className="input py-1" type="number" step="0.05" value={configs.duplicates.threshold} onChange={(e) => setConfigs({ ...configs, duplicates: { ...configs.duplicates, threshold: Number(e.target.value) } })} />
            </Field>
            <Field label={t('radius_m')}>
              <input className="input py-1" type="number" value={configs.duplicates.radius_m} onChange={(e) => setConfigs({ ...configs, duplicates: { ...configs.duplicates, radius_m: Number(e.target.value) } })} />
            </Field>
            <Field label={t('time_window')}>
              <input className="input py-1" type="number" value={configs.duplicates.time_window_days} onChange={(e) => setConfigs({ ...configs, duplicates: { ...configs.duplicates, time_window_days: Number(e.target.value) } })} />
            </Field>
            <Field label="max candidates">
              <input className="input py-1" type="number" value={configs.duplicates.max_candidates} onChange={(e) => setConfigs({ ...configs, duplicates: { ...configs.duplicates, max_candidates: Number(e.target.value) } })} />
            </Field>
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => save('duplicates')}>{t('save')}</button>
            {savedKey === 'duplicates' && <span className="text-xs text-primary">{t('saved')}</span>}
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="font-semibold text-ink text-sm mb-2">{t('priority')}</h2>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(configs.priority.weights).map(([key, value]) => (
              <Field key={key} label={key}>
                <input className="input py-1" type="number" step="0.05" value={value as number} onChange={(e) => setWeight('priority', key, Number(e.target.value))} />
              </Field>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 mt-2">
            <Field label="frequency cap">
              <input className="input py-1" type="number" value={configs.priority.frequency_cap} onChange={(e) => setConfigs({ ...configs, priority: { ...configs.priority, frequency_cap: Number(e.target.value) } })} />
            </Field>
            <Field label="area cap (m²)">
              <input className="input py-1" type="number" value={configs.priority.area_cap_m2} onChange={(e) => setConfigs({ ...configs, priority: { ...configs.priority, area_cap_m2: Number(e.target.value) } })} />
            </Field>
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => save('priority')}>{t('save')}</button>
            {savedKey === 'priority' && <span className="text-xs text-primary">{t('saved')}</span>}
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="font-semibold text-ink text-sm mb-2">{t('clustering')}</h2>
          <div className="grid grid-cols-2 gap-2">
            <Field label="eps (m)">
              <input className="input py-1" type="number" value={configs.clustering.eps_m} onChange={(e) => setConfigs({ ...configs, clustering: { ...configs.clustering, eps_m: Number(e.target.value) } })} />
            </Field>
            <Field label="min samples">
              <input className="input py-1" type="number" value={configs.clustering.min_samples} onChange={(e) => setConfigs({ ...configs, clustering: { ...configs.clustering, min_samples: Number(e.target.value) } })} />
            </Field>
          </div>
          <div className="flex items-center gap-2 mt-3">
            <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => save('clustering')}>{t('save')}</button>
            {savedKey === 'clustering' && <span className="text-xs text-primary">{t('saved')}</span>}
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="font-semibold text-ink text-sm mb-2">{t('classification_threshold')}</h2>
          <Field label={t('threshold')}>
            <input className="input py-1" type="number" step="0.05" value={configs.ai.classification_threshold}
              onChange={(e) => setConfigs({ ...configs, ai: { ...configs.ai, classification_threshold: Number(e.target.value) } })} />
          </Field>
          <div className="flex items-center gap-2 mt-3">
            <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => save('ai')}>{t('save')}</button>
            {savedKey === 'ai' && <span className="text-xs text-primary">{t('saved')}</span>}
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 pt-4"><h2 className="font-semibold text-ink text-sm">{t('by_category')} — CLIP</h2></div>
        <div className="overflow-x-auto mt-2">
          <table className="w-full">
            <thead className="bg-surface">
              <tr>
                <th className="th">{t('category')}</th>
                <th className="th">{t('clip_prompt')}</th>
                <th className="th">{t('severity')}</th>
                <th className="th">{t('reports')}</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <tr key={category.id}>
                  <td className="td font-medium text-ink">{lang === 'ar' ? category.name_ar : category.name_en}</td>
                  <td className="td">
                    <input className="input py-1 text-xs" defaultValue={category.clip_prompt}
                      onBlur={async (e) => { await api.updateCategory(category.id, { clip_prompt: e.target.value }) }} />
                  </td>
                  <td className="td">
                    <input className="input py-1 text-xs w-20" type="number" step="0.5" defaultValue={category.base_severity}
                      onBlur={async (e) => { await api.updateCategory(category.id, { base_severity: Number(e.target.value) }) }} />
                  </td>
                  <td className="td text-xs">{category.report_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
