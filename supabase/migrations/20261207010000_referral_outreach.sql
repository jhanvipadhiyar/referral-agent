alter table public.agent_execution_stages
  drop constraint if exists agent_execution_stages_stage_key_check;

alter table public.agent_execution_stages
  add constraint agent_execution_stages_stage_key_check
  check (stage_key in (
    'job_url_submitted',
    'job_details_extracted',
    'job_details_review',
    'contacts_discovered',
    'outreach_approval',
    'email_outreach',
    'linkedin_outreach'
  ));

create table if not exists public.agent_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  execution_id uuid not null,
  full_name text not null,
  email text,
  job_title text,
  department text,
  seniority text,
  linkedin_url text,
  email_status text not null default 'unknown',
  email_confidence integer not null default 0 check (email_confidence between 0 and 100),
  relevance_score integer not null default 0 check (relevance_score between 0 and 100),
  provider text not null default 'Hunter',
  source_data jsonb not null default '{}'::jsonb check (jsonb_typeof(source_data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (execution_id, user_id)
    references public.agent_executions (id, user_id) on delete cascade
);

create unique index if not exists agent_contacts_execution_email_unique
  on public.agent_contacts (execution_id, lower(email))
  where email is not null;

create index if not exists agent_contacts_user_execution_idx
  on public.agent_contacts (user_id, execution_id, relevance_score desc);

create table if not exists public.agent_outreach (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  execution_id uuid not null,
  contact_id uuid not null,
  channel text not null check (channel in ('email', 'linkedin')),
  status text not null check (status in (
    'draft',
    'approved',
    'sent',
    'failed',
    'prepared',
    'user_marked_sent',
    'replied'
  )),
  subject text,
  body text not null,
  provider_message_id text,
  error_message text,
  follow_up_count integer not null default 0 check (follow_up_count between 0 and 1),
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contact_id, channel, follow_up_count),
  foreign key (execution_id, user_id)
    references public.agent_executions (id, user_id) on delete cascade,
  foreign key (contact_id, user_id)
    references public.agent_contacts (id, user_id) on delete cascade
);

create index if not exists agent_outreach_user_execution_idx
  on public.agent_outreach (user_id, execution_id, channel, status);

create table if not exists public.agent_integrations (
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('gmail')),
  account_email text not null,
  refresh_token_ciphertext text not null,
  refresh_token_iv text not null,
  refresh_token_tag text not null,
  token_key_version integer not null default 1,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.agent_contacts enable row level security;
alter table public.agent_outreach enable row level security;
alter table public.agent_integrations enable row level security;

create policy "Users manage their own agent contacts"
  on public.agent_contacts for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own agent outreach"
  on public.agent_outreach for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own agent integrations"
  on public.agent_integrations for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.agent_contacts to authenticated;
grant select, insert, update, delete on public.agent_outreach to authenticated;
grant select, insert, update, delete on public.agent_integrations to authenticated;
