import { getAuthenticatedSupabase } from "@/lib/supabase/server";
import { isAppMode } from "@/lib/types";

const noStoreHeaders = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const url = new URL(request.url);
  const modeParam = url.searchParams.get("mode");
  const mode = modeParam && isAppMode(modeParam) ? modeParam : null;

  let query = auth.supabase
    .from("agent_executions")
    .select(
      "id,mode,submitted_url,source_platform,status,started_at,completed_at,error_message,agent_jobs(title,company,company_domain,location,employment_type,experience,description,summary,required_skills,fit_score,fit_notes,project_scope,estimated_budget,deal_value,timeline,pain_points,buying_signals),agent_execution_stages!agent_execution_stages_execution_id_user_id_fkey(stage_key,status,started_at,completed_at,error_message),agent_contacts(id),agent_outreach(id)",
    )
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (mode) query = query.eq("mode", mode);

  const { data, error } = await query;

  if (error) {
    console.error("Could not load agent execution history.", error.message);
    return Response.json(
      { error: "Agent history could not be loaded. Run the latest Supabase migration and try again." },
      { status: 503, headers: noStoreHeaders },
    );
  }

  const runs = (data ?? []).map((run) => {
    const relatedJob = Array.isArray(run.agent_jobs) ? run.agent_jobs[0] : run.agent_jobs;
    return {
      id: run.id,
      mode: run.mode ?? "job_search",
      submitted_url: run.submitted_url,
      source_platform: run.source_platform,
      status: run.status,
      started_at: run.started_at,
      completed_at: run.completed_at,
      error_message: run.error_message,
      contacts_count: Array.isArray(run.agent_contacts) ? run.agent_contacts.length : 0,
      outreach_count: Array.isArray(run.agent_outreach) ? run.agent_outreach.length : 0,
      job: relatedJob
        ? {
            title: relatedJob.title,
            company: relatedJob.company,
            company_domain: relatedJob.company_domain,
            location: relatedJob.location,
            employment_type: relatedJob.employment_type,
            experience: relatedJob.experience,
            description: relatedJob.description,
            summary: relatedJob.summary,
            required_skills: Array.isArray(relatedJob.required_skills) ? relatedJob.required_skills : [],
            fit_score: relatedJob.fit_score,
            fit_notes: relatedJob.fit_notes,
            project_scope: relatedJob.project_scope,
            estimated_budget: relatedJob.estimated_budget,
            deal_value: relatedJob.deal_value,
            timeline: relatedJob.timeline,
            pain_points: Array.isArray(relatedJob.pain_points) ? relatedJob.pain_points : [],
            buying_signals: Array.isArray(relatedJob.buying_signals) ? relatedJob.buying_signals : [],
          }
        : null,
      stages: Array.isArray(run.agent_execution_stages) ? run.agent_execution_stages : [],
    };
  });

  return Response.json({ runs }, { headers: noStoreHeaders });
}
