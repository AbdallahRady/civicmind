export type Role = 'citizen' | 'reviewer' | 'admin'

export interface User {
  id: string
  full_name: string
  email: string
  phone?: string | null
  role: Role
  preferred_language: 'ar' | 'en'
  district?: string | null
  is_active: boolean
  created_at?: string
  last_login_at?: string | null
  stats?: { total: number; open: number; resolved: number; unread_notifications: number }
  report_count?: number
}

export interface Category {
  id: string
  slug: string
  name_ar: string
  name_en: string
  description_ar?: string
  description_en?: string
  color: string
  icon: string
  base_severity: number
  clip_prompt?: string
  is_active: boolean
  report_count?: number
}

export interface AIPrediction {
  id: string
  model_name: string
  model_version: string
  predicted_category: string
  confidence: number
  processing_status: string
  threshold: number
  requires_review: boolean
  latency_ms: number
  created_at: string
  scores?: Record<string, number>
  error_message?: string | null
}

export interface DuplicateCandidate {
  similarity_id: string
  report_id: string
  reference: string
  title: string
  status: string
  district?: string
  latitude: number
  longitude: number
  created_at: string
  similarity_score: number
  review_status: string
  components: Record<string, number>
  distance_m?: number
  time_gap_days?: number
}

export interface Report {
  id: string
  reference: string
  title: string
  description: string
  status: string
  category: Category
  district?: string | null
  address_text?: string | null
  latitude: number
  longitude: number
  location_fuzzed: boolean
  priority_score: number
  severity: number
  affected_area_m2: number
  created_at: string
  updated_at?: string
  resolved_at?: string | null
  image_url?: string | null
  image_count: number
  ai_review_required: boolean
  ai_prediction?: AIPrediction | null
  reporter?: { display_name: string } | null
  is_mine?: boolean
  duplicate_of_id?: string | null
  images?: { id: string; url: string; width: number; height: number; uploaded_at: string }[]
  ai_history?: AIPrediction[]
  priority?: { score: number; components: Record<string, { value: number; weight: number; reason: string; contribution: number }> }
  duplicates?: DuplicateCandidate[]
  review_history?: { id: string; action: string; notes?: string; from_status?: string; to_status?: string; created_at: string; reviewer_name?: string }[]
  timeline?: { at: string; event: string; status?: string; notes?: string; actor?: string }[]
  allowed_transitions?: string[]
  reporter_contact?: { email: string; phone?: string | null }
  ai_job_id?: string
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages?: number
}

export interface Cluster {
  cluster_id: number
  count: number
  centre: { latitude: number; longitude: number }
  radius_m: number
  dominant_category: string
  category_mix: Record<string, number>
  status_mix: Record<string, number>
  avg_priority: number
  max_priority: number
  hotspot_score: number
  district: string
  first_report_at: string
  last_report_at: string
  references: string[]
}

export interface Notification {
  id: string
  type: string
  title: string
  body: string
  is_read: boolean
  report_id?: string | null
  created_at: string
}
