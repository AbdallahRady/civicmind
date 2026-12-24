const BASE = (import.meta as any).env?.VITE_API_URL || '/api/v1'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function token(): string | null {
  return localStorage.getItem('civicmind_token')
}

export function setToken(value: string | null) {
  if (value) localStorage.setItem('civicmind_token', value)
  else localStorage.removeItem('civicmind_token')
}

async function request<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers as Record<string, string>) }
  const t = token()
  if (t) headers['Authorization'] = `Bearer ${t}`
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${BASE}${path}`, { ...options, headers })
  if (response.status === 204) return undefined as T
  const text = await response.text()
  const data = text ? JSON.parse(text) : null
  if (!response.ok) {
    const detail = data?.detail
    const message = Array.isArray(detail)
      ? detail.map((d: any) => `${d.loc?.join('.')}: ${d.msg}`).join('; ')
      : detail || response.statusText
    if (response.status === 401) setToken(null)
    throw new ApiError(response.status, message)
  }
  return data as T
}

const qs = (params: Record<string, any>) => {
  const search = new URLSearchParams()
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '' || value === false) return
    if (Array.isArray(value)) value.forEach((v) => search.append(key, String(v)))
    else search.append(key, String(value))
  })
  const out = search.toString()
  return out ? `?${out}` : ''
}

export const api = {
  login: (email: string, password: string) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (payload: Record<string, any>) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
  updateMe: (payload: Record<string, any>) =>
    request('/auth/me', { method: 'PATCH', body: JSON.stringify(payload) }),

  categories: () => request('/categories'),
  cities: () => request('/cities'),
  districts: () => request('/districts'),
  publicStats: () => request('/public/stats'),
  config: () => request('/config'),

  reports: (params: Record<string, any> = {}) => request(`/reports${qs(params)}`),
  report: (id: string) => request(`/reports/${id}`),
  createReport: (payload: Record<string, any>) =>
    request('/reports', { method: 'POST', body: JSON.stringify(payload) }),
  updateReport: (id: string, payload: Record<string, any>) =>
    request(`/reports/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteReport: (id: string) => request(`/reports/${id}`, { method: 'DELETE' }),
  uploadImage: (id: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request(`/reports/${id}/images`, { method: 'POST', body: form })
  },
  review: (id: string, payload: Record<string, any>) =>
    request(`/reports/${id}/review`, { method: 'POST', body: JSON.stringify(payload) }),
  similar: (id: string) => request(`/reports/${id}/similar`),

  classify: (reportId: string, force = false) =>
    request('/ai/classify', { method: 'POST', body: JSON.stringify({ report_id: reportId, force }) }),
  similarity: (reportId: string) =>
    request('/ai/similarity', { method: 'POST', body: JSON.stringify({ report_id: reportId }) }),
  job: (id: string) => request(`/ai/jobs/${id}`),
  jobs: (limit = 20) => request(`/ai/jobs?limit=${limit}`),
  retryJob: (id: string) => request(`/ai/jobs/${id}/retry`, { method: 'POST' }),
  models: () => request('/ai/models'),

  overview: (params: Record<string, any> = {}) => request(`/analytics/overview${qs(params)}`),
  categoryAnalytics: (params: Record<string, any> = {}) => request(`/analytics/categories${qs(params)}`),
  regionAnalytics: (params: Record<string, any> = {}) => request(`/analytics/regions${qs(params)}`),
  trends: (params: Record<string, any> = {}) => request(`/analytics/trends${qs(params)}`),
  clusters: (params: Record<string, any> = {}) => request(`/analytics/clusters${qs(params)}`),
  ask: (question: string, language: string) =>
    request('/analytics/ask', { method: 'POST', body: JSON.stringify({ question, language }) }),

  notifications: (lang: string) => request(`/notifications?lang=${lang}`),
  readNotification: (id: string) => request(`/notifications/${id}/read`, { method: 'POST' }),
  readAllNotifications: () => request('/notifications/read-all', { method: 'POST' }),

  adminUsers: (params: Record<string, any> = {}) => request(`/admin/users${qs(params)}`),
  adminUpdateUser: (id: string, payload: Record<string, any>) =>
    request(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminReports: (params: Record<string, any> = {}) => request(`/admin/reports${qs(params)}`),
  adminStatus: (id: string, status: string, notes?: string) =>
    request(`/admin/reports/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, notes }) }),
  adminReview: (id: string, payload: Record<string, any>) =>
    request(`/admin/reports/${id}/review`, { method: 'POST', body: JSON.stringify(payload) }),
  adminHistory: (id: string) => request(`/admin/reports/${id}/history`),
  audit: (params: Record<string, any> = {}) => request(`/admin/audit${qs(params)}`),
  adminReviews: () => request('/admin/reviews'),
  settings: () => request('/admin/settings'),
  updateSetting: (key: string, value: Record<string, any>) =>
    request(`/admin/settings/${key}`, { method: 'PATCH', body: JSON.stringify({ value }) }),
  adminCategories: () => request('/admin/categories'),
  updateCategory: (id: string, payload: Record<string, any>) =>
    request(`/admin/categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  aiSummary: () => request('/admin/ai/summary'),
  adminCities: () => request('/admin/cities'),
  reprocess: (id: string) => request(`/admin/reports/${id}/reprocess`, { method: 'POST' }),
}

export const mediaUrl = (url?: string | null) => url || ''
