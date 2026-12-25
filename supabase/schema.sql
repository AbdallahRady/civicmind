-- CivicMind live schema (Supabase / Postgres)
-- Pilot city: Minya, Egypt

create extension if not exists pgcrypto;

create table if not exists public.departments (
  slug        text primary key,
  name_ar     text not null,
  name_en     text not null,
  inbox       text,
  sla_hours   int  not null default 72
);

insert into public.departments (slug, name_ar, name_en, sla_hours) values
  ('roads',    'إدارة الطرق والكباري',            'Roads and Bridges',        48),
  ('water',    'شركة المياه والصرف الصحي',          'Water and Sanitation',     24),
  ('cleaning', 'إدارة النظافة العامة',              'Public Cleaning',          72),
  ('lighting', 'إدارة الإنارة العامة',              'Street Lighting',          72),
  ('parks',    'إدارة الحدائق والتشجير',            'Parks and Greenery',       96),
  ('traffic',  'إدارة المرور',                      'Traffic',                  24),
  ('safety',   'الحماية المدنية',                   'Civil Protection',         12),
  ('service',  'مكتب خدمة المواطن',                 'Citizen Service Office',  120)
on conflict (slug) do nothing;

create table if not exists public.categories (
  slug            text primary key,
  name_ar         text not null,
  name_en         text not null,
  base_severity   numeric not null default 3,
  department_slug text references public.departments(slug),
  icon            text
);

insert into public.categories (slug, name_ar, name_en, base_severity, department_slug, icon) values
  ('pothole',    'حفرة في الطريق',        'Pothole / road damage',   4, 'roads',    'road'),
  ('water',      'تسريب مياه أو صرف',     'Water leak / sewage',     4, 'water',    'water'),
  ('garbage',    'قمامة متراكمة',          'Accumulated garbage',     3, 'cleaning', 'trash'),
  ('lighting',   'إنارة مكسورة',           'Broken street light',     3, 'lighting', 'bulb'),
  ('sidewalk',   'رصيف أو بلاط تالف',      'Damaged sidewalk',        2, 'roads',    'walk'),
  ('tree',       'شجرة أو مساحة خضراء',    'Tree / green space',      2, 'parks',    'tree'),
  ('traffic',    'مشكلة مرورية',           'Traffic / signage',       3, 'traffic',  'sign'),
  ('safety',     'خطر على السلامة',        'Public safety hazard',    5, 'safety',   'alert'),
  ('other',      'بلاغ آخر',               'Other',                   3, 'service',  'dot')
on conflict (slug) do nothing;

create sequence if not exists public.report_ref_seq start 1000;

create table if not exists public.reports (
  id                  uuid primary key default gen_random_uuid(),
  reference           text not null unique
                      default ('MIN-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.report_ref_seq')::text, 5, '0')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  title               text,
  description         text not null,
  category_slug       text references public.categories(slug),
  category_confidence numeric,
  department_slug     text references public.departments(slug),
  severity            int,
  affected_area_m2    numeric,
  lat                 double precision not null,
  lng                 double precision not null,
  address             text,
  photo_path          text,
  citizen_name        text,
  citizen_phone       text,
  status              text not null default 'new'
                      check (status in ('new','assigned','in_progress','resolved','rejected')),
  priority_score      numeric,
  priority_band       text,
  priority_breakdown  jsonb,
  ai                  jsonb,
  duplicate_of        uuid references public.reports(id),
  duplicate_score     numeric,
  routed_at           timestamptz,
  resolved_at         timestamptz,
  constraint reports_lat_range check (lat between 22 and 32),
  constraint reports_lng_range check (lng between 24 and 36)
);

create index if not exists reports_created_idx on public.reports (created_at desc);
create index if not exists reports_geo_idx on public.reports (lat, lng);
create index if not exists reports_status_idx on public.reports (status);

create table if not exists public.ai_predictions (
  id                  bigserial primary key,
  report_id           uuid not null references public.reports(id) on delete cascade,
  created_at          timestamptz not null default now(),
  engine              text not null,
  model_name          text,
  model_version       text,
  predicted_category  text,
  confidence          numeric,
  all_scores          jsonb,
  latency_ms          int,
  requires_review     boolean default false
);

create table if not exists public.report_events (
  id         bigserial primary key,
  report_id  uuid not null references public.reports(id) on delete cascade,
  at         timestamptz not null default now(),
  actor      text not null,
  kind       text not null,
  detail     jsonb
);

create index if not exists report_events_report_idx on public.report_events (report_id, at desc);

-- Row level security: the public can never read the reports table directly.
alter table public.reports        enable row level security;
alter table public.ai_predictions enable row level security;
alter table public.report_events  enable row level security;
alter table public.categories     enable row level security;
alter table public.departments    enable row level security;

drop policy if exists "categories public read" on public.categories;
create policy "categories public read" on public.categories for select to anon, authenticated using (true);

drop policy if exists "departments public read" on public.departments;
create policy "departments public read" on public.departments for select to anon, authenticated using (true);

drop policy if exists "officials read reports" on public.reports;
create policy "officials read reports" on public.reports for select to authenticated using (true);

drop policy if exists "officials update reports" on public.reports;
create policy "officials update reports" on public.reports for update to authenticated using (true) with check (true);

drop policy if exists "officials read predictions" on public.ai_predictions;
create policy "officials read predictions" on public.ai_predictions for select to authenticated using (true);

drop policy if exists "officials read events" on public.report_events;
create policy "officials read events" on public.report_events for select to authenticated using (true);

drop policy if exists "officials write events" on public.report_events;
create policy "officials write events" on public.report_events for insert to authenticated with check (true);

-- Photo bucket: public read (random uuid paths), writes only through the edge function.
insert into storage.buckets (id, name, public)
values ('report-photos', 'report-photos', true)
on conflict (id) do nothing;

create or replace function public.stamp_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists reports_stamp on public.reports;
create trigger reports_stamp before update on public.reports
for each row execute function public.stamp_updated_at();

-- Human-facing reference, e.g. MIN-2026-01042
create or replace function public.next_report_reference() returns text
language sql volatile as $$
  select 'MIN-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.report_ref_seq')::text, 5, '0');
$$;
