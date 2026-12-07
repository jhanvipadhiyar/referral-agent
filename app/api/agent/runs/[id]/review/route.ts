import { getAuthenticatedSupabase } from "@/lib/supabase/server";

type ReviewPayload = {
  title: string;
  company: string;
  location: string | null;
  employmentType: string | null;
  experience: string | null;
  description: string;
  summary: string;
  requiredSkills: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseReviewPayload(value: unknown): ReviewPayload | null {
  if (!isRecord(value)) return null;
  const optionalTextFields = ["location", "employmentType", "experience"];
  if (
    typeof value.title !== "string" ||
    !value.title.trim() ||
    value.title.length > 200 ||
    typeof value.company !== "string" ||
    !value.company.trim() ||
    value.company.length > 200 ||
    optionalTextFields.some((field) => value[field] !== null && typeof value[field] !== "string") ||
    optionalTextFields.some((field) => typeof value[field] === "string" && value[field].length > 200) ||
    typeof value.description !== "string" ||
    !value.description.trim() ||
    value.description.length > 12_000 ||
    typeof value.summary !== "string" ||
    value.summary.length > 800 ||
    !Array.isArray(value.requiredSkills) ||
    value.requiredSkills.length > 20 ||
    !value.requiredSkills.every((skill) => typeof skill === "string" && skill.trim().length <= 80)
  ) {
    return null;
  }

  return {
    title: value.title.trim(),
    company: value.company.trim(),
    location: typeof value.location === "string" && value.location.trim() ? value.location.trim() : null,
    employmentType:
      typeof value.employmentType === "string" && value.employmentType.trim()
        ? value.employmentType.trim()
        : null,
    experience: typeof value.experience === "string" && value.experience.trim() ? value.experience.trim() : null,
    description: value.description.trim(),
    summary: value.summary.trim(),
    requiredSkills: value.requiredSkills.map((skill) => skill.trim()).filter(Boolean),
  };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "The agent execution ID is invalid." }, { status: 400 });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 20_000) {
    return Response.json({ error: "The reviewed job details are too large." }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "The review body must be valid JSON." }, { status: 400 });
  }
  const review = parseReviewPayload(payload);
  if (!review) {
    return Response.json({ error: "Complete the required job fields and submit valid job details." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: { "Cache-Control": "no-store" } });
  }

  const { data: execution, error: executionReadError } = await auth.supabase
    .from("agent_executions")
    .select("id,job_id,status")
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (executionReadError) {
    console.error("Could not load agent execution for review.", executionReadError.message);
    return Response.json({ error: "The agent execution could not be loaded." }, { status: 503 });
  }
  if (!execution) return Response.json({ error: "Agent execution was not found." }, { status: 404 });
  if (execution.status !== "awaiting_review" || !execution.job_id) {
    return Response.json({ error: "This execution is not waiting for job review." }, { status: 409 });
  }

  const reviewedAt = new Date().toISOString();
  const { data: updatedJob, error: jobUpdateError } = await auth.supabase
    .from("agent_jobs")
    .update({
      title: review.title,
      company: review.company,
      location: review.location,
      employment_type: review.employmentType,
      experience: review.experience,
      description: review.description,
      summary: review.summary,
      required_skills: review.requiredSkills,
      updated_at: reviewedAt,
    })
    .eq("id", execution.job_id)
    .eq("user_id", auth.user.id)
    .select("id")
    .maybeSingle();

  if (jobUpdateError || !updatedJob) {
    console.error("Could not save reviewed job details.", jobUpdateError?.message ?? "Job record was not found.");
    return Response.json({ error: "Reviewed job details could not be saved." }, { status: 503 });
  }

  const [stageUpdate, executionUpdate] = await Promise.all([
    auth.supabase.from("agent_execution_stages").upsert(
      {
        user_id: auth.user.id,
        execution_id: id,
        stage_key: "job_details_review",
        status: "completed",
        completed_at: reviewedAt,
        error_message: null,
        details: { confirmed_by_user: true },
      },
      { onConflict: "execution_id,stage_key" },
    ),
    auth.supabase
      .from("agent_executions")
      .update({ status: "reviewed", completed_at: reviewedAt, error_message: null })
      .eq("id", id)
      .eq("user_id", auth.user.id),
  ]);

  if (stageUpdate.error || executionUpdate.error) {
    console.error(
      "Could not complete the reviewed agent execution.",
      stageUpdate.error?.message,
      executionUpdate.error?.message,
    );
    return Response.json({ error: "Job details were saved, but execution status could not be updated." }, { status: 503 });
  }

  return Response.json({ ok: true, status: "reviewed" }, { headers: { "Cache-Control": "no-store" } });
}
