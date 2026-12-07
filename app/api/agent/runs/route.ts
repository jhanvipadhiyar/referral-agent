import { getAuthenticatedSupabase } from "@/lib/supabase/server";

const noStoreHeaders = { "Cache-Control": "private, no-store" };

export async function GET() {
  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const { data, error } = await auth.supabase
    .from("agent_executions")
    .select(
      "id,submitted_url,source_platform,status,started_at,completed_at,error_message,agent_jobs(title,company,location,employment_type,experience,description,summary,required_skills),agent_execution_stages!agent_execution_stages_execution_id_user_id_fkey(stage_key,status,started_at,completed_at,error_message)",
    )
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("Could not load agent execution history.", error.message);
    return Response.json(
      { error: "Agent history could not be loaded. Check the Supabase migration and try again." },
      { status: 503, headers: noStoreHeaders },
    );
  }

  const runs = (data ?? []).map((run) => {
    const relatedJob = Array.isArray(run.agent_jobs) ? run.agent_jobs[0] : run.agent_jobs;
    return {
      id: run.id,
      submitted_url: run.submitted_url,
      source_platform: run.source_platform,
      status: run.status,
      started_at: run.started_at,
      completed_at: run.completed_at,
      error_message: run.error_message,
      job: relatedJob
        ? {
            title: relatedJob.title,
            company: relatedJob.company,
            location: relatedJob.location,
            employment_type: relatedJob.employment_type,
            experience: relatedJob.experience,
            description: relatedJob.description,
            summary: relatedJob.summary,
            required_skills: relatedJob.required_skills,
          }
        : null,
      stages: Array.isArray(run.agent_execution_stages) ? run.agent_execution_stages : [],
    };
  });

  return Response.json({ runs }, { headers: noStoreHeaders });
}
