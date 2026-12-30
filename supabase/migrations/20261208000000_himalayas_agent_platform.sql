alter table public.agent_jobs
  drop constraint if exists agent_jobs_source_platform_check;

alter table public.agent_jobs
  add constraint agent_jobs_source_platform_check
  check (source_platform in ('LinkedIn', 'Naukri', 'Indeed', 'Himalayas'));

alter table public.agent_executions
  drop constraint if exists agent_executions_source_platform_check;

alter table public.agent_executions
  add constraint agent_executions_source_platform_check
  check (source_platform in ('LinkedIn', 'Naukri', 'Indeed', 'Himalayas'));

alter table public.agent_execution_stages
  drop constraint if exists agent_execution_stages_stage_key_check;

alter table public.agent_execution_stages
  add constraint agent_execution_stages_stage_key_check
  check (stage_key in (
    'job_url_submitted',
    'job_details_extracted',
    'job_details_review',
    'employee_identification',
    'professional_profiles_retrieved',
    'work_emails_verified',
    'contacts_ranked',
    'contacts_discovered',
    'outreach_prepared',
    'referral_preparation_completed',
    'outreach_approval',
    'email_outreach',
    'linkedin_outreach'
  ));
