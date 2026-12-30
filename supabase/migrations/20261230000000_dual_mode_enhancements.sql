-- Dual-mode enhancements: Personal Job Search + Project Sales
-- Extends existing tables while keeping existing rows valid and RLS-enforced.

-- 1. Extend agent_jobs for Project Sales, domain lookup, AI fit scoring, and flexible sources
alter table public.agent_jobs
  drop constraint if exists agent_jobs_source_platform_check;

alter table public.agent_jobs
  add constraint agent_jobs_source_platform_check
  check (source_platform in (
    'LinkedIn',
    'Naukri',
    'Indeed',
    'Upwork',
    'Clutch',
    'RFP',
    'Company Site',
    'Web',
    'Referral',
    'Other'
  ));

alter table public.agent_jobs
  add column if not exists mode text not null default 'job_search'
    check (mode in ('job_search', 'project_sales')),
  add column if not exists company_domain text,
  add column if not exists fit_score integer check (fit_score is null or (fit_score between 0 and 100)),
  add column if not exists fit_notes text,
  add column if not exists project_scope text,
  add column if not exists estimated_budget text,
  add column if not exists deal_value numeric,
  add column if not exists timeline text,
  add column if not exists pain_points jsonb not null default '[]'::jsonb
    check (jsonb_typeof(pain_points) = 'array'),
  add column if not exists buying_signals jsonb not null default '[]'::jsonb
    check (jsonb_typeof(buying_signals) = 'array');

create index if not exists agent_jobs_user_mode_idx
  on public.agent_jobs (user_id, mode, updated_at desc);

-- 2. Extend agent_executions for dual mode and broader platforms
alter table public.agent_executions
  drop constraint if exists agent_executions_source_platform_check;

alter table public.agent_executions
  add constraint agent_executions_source_platform_check
  check (source_platform in (
    'LinkedIn',
    'Naukri',
    'Indeed',
    'Upwork',
    'Clutch',
    'RFP',
    'Company Site',
    'Web',
    'Referral',
    'Other'
  ));

alter table public.agent_executions
  add column if not exists mode text not null default 'job_search'
    check (mode in ('job_search', 'project_sales'));

create index if not exists agent_executions_user_mode_created_idx
  on public.agent_executions (user_id, mode, created_at desc);

-- 3. Extend agent_contacts with persona classification and manual notes
alter table public.agent_contacts
  add column if not exists persona_type text not null default 'other'
    check (persona_type in (
      'recruiter',
      'hiring_manager',
      'team_peer',
      'founder',
      'executive',
      'technical_buyer',
      'marketing_buyer',
      'procurement',
      'other'
    )),
  add column if not exists notes text;

-- 4. Lift follow_up_count cap on agent_outreach to support multi-step sequences (up to 5 follow-ups)
alter table public.agent_outreach
  drop constraint if exists agent_outreach_follow_up_count_check;

alter table public.agent_outreach
  add constraint agent_outreach_follow_up_count_check
  check (follow_up_count between 0 and 5);

alter table public.agent_outreach
  add column if not exists sequence_label text not null default 'Initial Outreach',
  add column if not exists scheduled_for timestamptz;

-- 5. Persist dual-mode user profiles (replaces localStorage)
create table if not exists public.user_profiles (
  user_id uuid not null references auth.users (id) on delete cascade,
  mode text not null check (mode in ('job_search', 'project_sales')),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, mode)
);

-- 6. Persist dual-mode configure settings (replaces localStorage)
create table if not exists public.user_settings (
  user_id uuid not null references auth.users (id) on delete cascade,
  mode text not null check (mode in ('job_search', 'project_sales')),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, mode)
);

-- 7. Persist user-saved / manually added opportunities (replaces in-memory userAddedJobs)
create table if not exists public.user_saved_opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mode text not null default 'job_search' check (mode in ('job_search', 'project_sales')),
  title text not null,
  company text not null,
  company_domain text,
  location text not null default 'Remote',
  experience text not null default 'Not specified',
  employment_type text not null default 'Full-time',
  description text not null default '',
  required_skills jsonb not null default '[]'::jsonb check (jsonb_typeof(required_skills) = 'array'),
  categories jsonb not null default '[]'::jsonb check (jsonb_typeof(categories) = 'array'),
  opportunity_url text not null default '',
  source_url text,
  logo_url text,
  platform text not null default 'Web',
  score integer not null default 0 check (score between 0 and 100),
  status text not null default 'Saved',
  estimated_budget text,
  deal_value numeric,
  timeline text,
  posted_at text not null default 'Today',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_saved_opportunities_user_mode_idx
  on public.user_saved_opportunities (user_id, mode, created_at desc);

-- 8. Persist activity & pipeline tracking (replaces hardcoded initialActivities)
create table if not exists public.user_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mode text not null default 'job_search' check (mode in ('job_search', 'project_sales')),
  execution_id uuid references public.agent_executions (id) on delete set null,
  title text not null,
  company text not null,
  opportunity_url text,
  contact_name text,
  contact_email text,
  run_by text not null default 'Agent' check (run_by in ('Referral', 'Agent', 'Manual')),
  run_type text not null default 'Manual' check (run_type in ('Auto', 'Manual')),
  status text not null default 'Pending' check (status in ('Completed', 'Pending')),
  pipeline_stage text not null default 'saved',
  reached_out boolean not null default false,
  last_activity_date date not null default current_date,
  next_follow_up_date date,
  referral_status text not null default 'Not applicable',
  upcoming_follow_up boolean not null default false,
  has_response boolean not null default false,
  response_sentiment text check (response_sentiment is null or response_sentiment in ('Positive', 'Neutral', 'Other')),
  response_summary text,
  reminder boolean not null default false,
  deal_value numeric,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_activities_user_mode_idx
  on public.user_activities (user_id, mode, last_activity_date desc);

-- Enable RLS and policies for new tables
alter table public.user_profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.user_saved_opportunities enable row level security;
alter table public.user_activities enable row level security;

create policy "Users manage their own profiles"
  on public.user_profiles for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own settings"
  on public.user_settings for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own saved opportunities"
  on public.user_saved_opportunities for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own activities"
  on public.user_activities for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.user_profiles to authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;
grant select, insert, update, delete on public.user_saved_opportunities to authenticated;
grant select, insert, update, delete on public.user_activities to authenticated;
