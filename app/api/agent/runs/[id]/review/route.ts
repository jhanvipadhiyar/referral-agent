import { getAuthenticatedSupabase } from "@/lib/supabase/server";
import { isUuid } from "@/lib/types";
import { normalizeDomain } from "@/lib/url-validation";

type ReviewPayload = {
  title: string;
  company: string;
  companyDomain: string | null;
  location: string | null;
  employmentType: string | null;
  experience: string | null;
  description: string;
  summary: string;
  requiredSkills: string[];
  fitScore: number | null;
  fitNotes: string | null;
  projectScope: string | null;
  estimatedBudget: string | null;
  dealValue: number | null;
  timeline: string | null;
  painPoints: string[];
  buyingSignals: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalStr(value: unknown, maxLen = 200): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function parseReviewPayload(value: unknown): ReviewPayload | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.title !== "string" ||
    !value.title.trim() ||
    value.title.length > 200 ||
    typeof value.company !== "string" ||
    !value.company.trim() ||
    value.company.length > 200 ||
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

  const rawFit = value.fitScore === null || value.fitScore === undefined || value.fitScore === "" ? null : Number(value.fitScore);
  const fitScore = rawFit !== null && Number.isFinite(rawFit) ? Math.max(0, Math.min(100, Math.round(rawFit))) : null;

  const rawDeal = value.dealValue === null || value.dealValue === undefined || value.dealValue === "" ? null : Number(value.dealValue);
  const dealValue = rawDeal !== null && Number.isFinite(rawDeal) && rawDeal >= 0 ? Math.round(rawDeal) : null;

  const cleanArray = (arr: unknown, maxItems = 10) =>
    Array.isArray(arr)
      ? arr
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, maxItems)
      : [];

  return {
    title: value.title.trim(),
    company: value.company.trim(),
    companyDomain: normalizeDomain(typeof value.companyDomain === "string" ? value.companyDomain : null),
    location: optionalStr(value.location),
    employmentType: optionalStr(value.employmentType),
    experience: optionalStr(value.experience),
    description: value.description.trim(),
    summary: value.summary.trim(),
    requiredSkills: value.requiredSkills.map((skill) => skill.trim()).filter(Boolean),
    fitScore,
    fitNotes: optionalStr(value.fitNotes, 600),
    projectScope: optionalStr(value.projectScope, 1000),
    estimatedBudget: optionalStr(value.estimatedBudget, 120),
    dealValue,
    timeline: optionalStr(value.timeline, 160),
    painPoints: cleanArray(value.painPoints),
    buyingSignals: cleanArray(value.buyingSignals),
  };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "The agent execution ID is invalid." }, { status: 400 });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 30_000) {
    return Response.json({ error: "The reviewed details are too large." }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "The review body must be valid JSON." }, { status: 400 });
  }
  const review = parseReviewPayload(payload);
  if (!review) {
    return Response.json({ error: "Complete the required title, company, and description fields." }, { status: 400 });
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
  if ((execution.status !== "awaiting_review" && execution.status !== "reviewed") || !execution.job_id) {
    return Response.json({ error: "This execution cannot be reviewed in its current state." }, { status: 409 });
  }

  const reviewedAt = new Date().toISOString();
  const { data: updatedJob, error: jobUpdateError } = await auth.supabase
    .from("agent_jobs")
    .update({
      title: review.title,
      company: review.company,
      company_domain: review.companyDomain,
      location: review.location,
      employment_type: review.employmentType,
      experience: review.experience,
      description: review.description,
      summary: review.summary,
      required_skills: review.requiredSkills,
      fit_score: review.fitScore,
      fit_notes: review.fitNotes,
      project_scope: review.projectScope,
      estimated_budget: review.estimatedBudget,
      deal_value: review.dealValue,
      timeline: review.timeline,
      pain_points: review.painPoints,
      buying_signals: review.buyingSignals,
      updated_at: reviewedAt,
    })
    .eq("id", execution.job_id)
    .eq("user_id", auth.user.id)
    .select("id")
    .maybeSingle();

  if (jobUpdateError || !updatedJob) {
    console.error("Could not save reviewed details.", jobUpdateError?.message ?? "Job record not found.");
    return Response.json({ error: "Reviewed details could not be saved." }, { status: 503 });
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
    console.error("Could not complete reviewed execution.", stageUpdate.error?.message, executionUpdate.error?.message);
    return Response.json({ error: "Details were saved, but execution status could not be updated." }, { status: 503 });
  }

  return Response.json({ ok: true, status: "reviewed" }, { headers: { "Cache-Control": "no-store" } });
}
