create extension if not exists pgcrypto;

create table if not exists public.agent_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_platform text not null check (source_platform in ('LinkedIn', 'Naukri', 'Indeed')),
  source_url text not null,
  title text,
  company text,
  location text,
  experience text,
  employment_type text,
  description text not null default '',
  summary text not null default '',
  required_skills jsonb not null default '[]'::jsonb check (jsonb_typeof(required_skills) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, source_url)
);

create table if not exists public.agent_executions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid,
  submitted_url text not null,
  source_platform text not null check (source_platform in ('LinkedIn', 'Naukri', 'Indeed')),
  status text not null check (status in ('processing', 'awaiting_review', 'reviewed', 'failed')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (job_id, user_id) references public.agent_jobs (id, user_id) on delete cascade
);

create table if not exists public.agent_execution_stages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  execution_id uuid not null references public.agent_executions (id) on delete cascade,
  stage_key text not null check (stage_key in ('job_url_submitted', 'job_details_extracted', 'job_details_review')),
  status text not null check (status in ('processing', 'completed', 'failed', 'awaiting_approval')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  error_message text,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  unique (execution_id, stage_key),
  foreign key (execution_id, user_id) references public.agent_executions (id, user_id) on delete cascade
);

create index if not exists agent_executions_user_created_idx
  on public.agent_executions (user_id, created_at desc);
create index if not exists agent_execution_stages_user_execution_idx
  on public.agent_execution_stages (user_id, execution_id);

alter table public.agent_jobs enable row level security;
alter table public.agent_executions enable row level security;
alter table public.agent_execution_stages enable row level security;

create policy "Users manage their own agent jobs"
  on public.agent_jobs for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own agent executions"
  on public.agent_executions for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own execution stages"
  on public.agent_execution_stages for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.agent_jobs to authenticated;
grant select, insert, update, delete on public.agent_executions to authenticated;
grant select, insert, update, delete on public.agent_execution_stages to authenticated;
