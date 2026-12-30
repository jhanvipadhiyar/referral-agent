import { getAuthenticatedSupabase } from "@/lib/supabase/server";
import { isAppMode, isUuid, type AppMode } from "@/lib/types";

const noStoreHeaders = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const url = new URL(request.url);
  const modeParam = url.searchParams.get("mode");
  const mode: AppMode = modeParam && isAppMode(modeParam) ? modeParam : "job_search";

  const [profileRes, settingsRes, opportunitiesRes, activitiesRes] = await Promise.all([
    auth.supabase
      .from("user_profiles")
      .select("data")
      .eq("user_id", auth.user.id)
      .eq("mode", mode)
      .maybeSingle(),
    auth.supabase
      .from("user_settings")
      .select("data")
      .eq("user_id", auth.user.id)
      .eq("mode", mode)
      .maybeSingle(),
    auth.supabase
      .from("user_saved_opportunities")
      .select("*")
      .eq("user_id", auth.user.id)
      .eq("mode", mode)
      .order("created_at", { ascending: false })
      .limit(100),
    auth.supabase
      .from("user_activities")
      .select("*")
      .eq("user_id", auth.user.id)
      .eq("mode", mode)
      .order("last_activity_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const firstError =
    profileRes.error ?? settingsRes.error ?? opportunitiesRes.error ?? activitiesRes.error;
  if (firstError) {
    console.error("Could not load workspace data.", firstError.message);
    return Response.json(
      {
        error: "Workspace tables are not ready yet. Run supabase/migrations/20261230000000_dual_mode_enhancements.sql in Supabase.",
        code: "MIGRATION_REQUIRED",
      },
      { status: 503, headers: noStoreHeaders },
    );
  }

  return Response.json(
    {
      profile: profileRes.data?.data ?? null,
      settings: settingsRes.data?.data ?? null,
      opportunities: opportunitiesRes.data ?? [],
      activities: activitiesRes.data ?? [],
    },
    { headers: noStoreHeaders },
  );
}

export async function PUT(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const resource = body?.resource;
  const mode: AppMode = isAppMode(body?.mode) ? body.mode : "job_search";
  const data = body?.data;

  if ((resource !== "profile" && resource !== "settings") || typeof data !== "object" || data === null || Array.isArray(data)) {
    return Response.json({ error: "Invalid workspace save request." }, { status: 400 });
  }

  const table = resource === "profile" ? "user_profiles" : "user_settings";
  const { error } = await auth.supabase.from(table).upsert(
    {
      user_id: auth.user.id,
      mode,
      data,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,mode" },
  );

  if (error) {
    console.error(`Could not save ${table}.`, error.message);
    return Response.json(
      { error: `Could not save ${resource} to Supabase. Ensure the latest migration is applied.` },
      { status: 503, headers: noStoreHeaders },
    );
  }

  return Response.json({ ok: true }, { headers: noStoreHeaders });
}

export async function POST(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const resource = body?.resource;
  const mode: AppMode = isAppMode(body?.mode) ? body.mode : "job_search";
  const item = body?.item as Record<string, unknown> | undefined;

  if (!item || typeof item !== "object") {
    return Response.json({ error: "Missing item payload." }, { status: 400 });
  }

  if (resource === "opportunity") {
    const title = typeof item.title === "string" ? item.title.trim().slice(0, 200) : "";
    const company = typeof item.company === "string" ? item.company.trim().slice(0, 200) : "";
    if (!title || !company) {
      return Response.json({ error: "Title and company are required." }, { status: 400 });
    }
    const { data, error } = await auth.supabase
      .from("user_saved_opportunities")
      .insert({
        user_id: auth.user.id,
        mode,
        title,
        company,
        company_domain: typeof item.companyDomain === "string" ? item.companyDomain.trim() || null : null,
        location: typeof item.location === "string" && item.location.trim() ? item.location.trim() : "Remote",
        experience: typeof item.experience === "string" && item.experience.trim() ? item.experience.trim() : "Not specified",
        employment_type: typeof item.employmentType === "string" && item.employmentType.trim() ? item.employmentType.trim() : "Full-time",
        description: typeof item.description === "string" ? item.description.slice(0, 6000) : "",
        required_skills: Array.isArray(item.requiredSkills) ? item.requiredSkills.slice(0, 20) : [],
        categories: Array.isArray(item.categories) ? item.categories.slice(0, 10) : [],
        opportunity_url: typeof item.jobUrl === "string" ? item.jobUrl.trim().slice(0, 500) : "",
        source_url: typeof item.sourceUrl === "string" ? item.sourceUrl.trim().slice(0, 500) : null,
        logo_url: typeof item.logoUrl === "string" ? item.logoUrl.trim().slice(0, 500) : null,
        platform: typeof item.platform === "string" ? item.platform.slice(0, 50) : "Web",
        score: typeof item.score === "number" ? Math.max(0, Math.min(100, Math.round(item.score))) : 0,
        status: typeof item.status === "string" ? item.status.slice(0, 40) : "Saved",
        estimated_budget: typeof item.estimatedBudget === "string" ? item.estimatedBudget.trim() || null : null,
        deal_value: typeof item.dealValue === "number" && Number.isFinite(item.dealValue) ? item.dealValue : null,
        timeline: typeof item.timeline === "string" ? item.timeline.trim() || null : null,
        posted_at: typeof item.postedAt === "string" ? item.postedAt.slice(0, 50) : "Today",
      })
      .select("*")
      .single();

    if (error || !data) {
      return Response.json({ error: "Could not save opportunity." }, { status: 503, headers: noStoreHeaders });
    }
    return Response.json({ item: data }, { status: 201, headers: noStoreHeaders });
  }

  if (resource === "activity") {
    const title = typeof item.jobTitle === "string" ? item.jobTitle.trim().slice(0, 200) : "";
    const company = typeof item.company === "string" ? item.company.trim().slice(0, 200) : "";
    if (!title || !company) {
      return Response.json({ error: "Title and company are required." }, { status: 400 });
    }
    const { data, error } = await auth.supabase
      .from("user_activities")
      .insert({
        user_id: auth.user.id,
        mode,
        execution_id: typeof item.executionId === "string" && isUuid(item.executionId) ? item.executionId : null,
        title,
        company,
        opportunity_url: typeof item.opportunityUrl === "string" ? item.opportunityUrl.trim() || null : null,
        contact_name: typeof item.contactName === "string" ? item.contactName.trim() || null : null,
        contact_email: typeof item.contactEmail === "string" ? item.contactEmail.trim() || null : null,
        run_by: item.runBy === "Referral" || item.runBy === "Manual" ? item.runBy : "Agent",
        run_type: item.runType === "Auto" ? "Auto" : "Manual",
        status: item.status === "Completed" ? "Completed" : "Pending",
        pipeline_stage:
          typeof item.pipelineStage === "string" && item.pipelineStage.trim()
            ? item.pipelineStage.trim()
            : mode === "project_sales"
              ? "new_lead"
              : "saved",
        reached_out: Boolean(item.reachedOut),
        last_activity_date:
          typeof item.lastActivityDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.lastActivityDate)
            ? item.lastActivityDate
            : new Date().toISOString().slice(0, 10),
        next_follow_up_date:
          typeof item.nextFollowUpDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.nextFollowUpDate)
            ? item.nextFollowUpDate
            : null,
        referral_status: typeof item.referralStatus === "string" ? item.referralStatus.slice(0, 60) : "Not applicable",
        upcoming_follow_up: Boolean(item.upcomingFollowUp),
        has_response: Boolean(item.hasResponse),
        response_sentiment:
          item.responseSentiment === "Positive" || item.responseSentiment === "Neutral" || item.responseSentiment === "Other"
            ? item.responseSentiment
            : null,
        response_summary: typeof item.responseSummary === "string" ? item.responseSummary.slice(0, 500) : null,
        reminder: Boolean(item.reminder),
        deal_value: typeof item.dealValue === "number" && Number.isFinite(item.dealValue) ? item.dealValue : null,
        notes: typeof item.notes === "string" ? item.notes.slice(0, 1500) : null,
      })
      .select("*")
      .single();

    if (error || !data) {
      console.error("Could not save activity.", error?.message);
      return Response.json({ error: "Could not save activity." }, { status: 503, headers: noStoreHeaders });
    }
    return Response.json({ item: data }, { status: 201, headers: noStoreHeaders });
  }

  return Response.json({ error: "Unsupported resource." }, { status: 400 });
}

export async function PATCH(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const resource = body?.resource;
  const id = typeof body?.id === "string" ? body.id : "";
  const updates = body?.updates as Record<string, unknown> | undefined;

  if (!isUuid(id) || !updates || typeof updates !== "object") {
    return Response.json({ error: "Valid ID and updates are required." }, { status: 400 });
  }

  if (resource === "activity") {
    const dbUpdates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof updates.pipelineStage === "string") dbUpdates.pipeline_stage = updates.pipelineStage.slice(0, 40);
    if (updates.status === "Completed" || updates.status === "Pending") dbUpdates.status = updates.status;
    if (typeof updates.reachedOut === "boolean") dbUpdates.reached_out = updates.reachedOut;
    if (typeof updates.referralStatus === "string") dbUpdates.referral_status = updates.referralStatus.slice(0, 60);
    if (typeof updates.upcomingFollowUp === "boolean") dbUpdates.upcoming_follow_up = updates.upcomingFollowUp;
    if (typeof updates.hasResponse === "boolean") dbUpdates.has_response = updates.hasResponse;
    if (updates.responseSentiment === null || updates.responseSentiment === "Positive" || updates.responseSentiment === "Neutral" || updates.responseSentiment === "Other") {
      dbUpdates.response_sentiment = updates.responseSentiment;
    }
    if (typeof updates.reminder === "boolean") dbUpdates.reminder = updates.reminder;
    if (typeof updates.notes === "string" || updates.notes === null) dbUpdates.notes = updates.notes;
    if (typeof updates.dealValue === "number" || updates.dealValue === null) dbUpdates.deal_value = updates.dealValue;
    if (typeof updates.nextFollowUpDate === "string" || updates.nextFollowUpDate === null) {
      dbUpdates.next_follow_up_date = updates.nextFollowUpDate || null;
    }
    if (typeof updates.lastActivityDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(updates.lastActivityDate)) {
      dbUpdates.last_activity_date = updates.lastActivityDate;
    }

    const { data, error } = await auth.supabase
      .from("user_activities")
      .update(dbUpdates)
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      return Response.json({ error: "Could not update activity." }, { status: error ? 503 : 404, headers: noStoreHeaders });
    }
    return Response.json({ item: data }, { headers: noStoreHeaders });
  }

  return Response.json({ error: "Unsupported resource." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const url = new URL(request.url);
  const resource = url.searchParams.get("resource");
  const id = url.searchParams.get("id") ?? "";

  if (!isUuid(id)) {
    return Response.json({ error: "Invalid ID." }, { status: 400 });
  }

  const table =
    resource === "opportunity"
      ? "user_saved_opportunities"
      : resource === "activity"
        ? "user_activities"
        : null;

  if (!table) {
    return Response.json({ error: "Invalid resource." }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from(table)
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (error) {
    return Response.json({ error: "Could not delete item." }, { status: 503, headers: noStoreHeaders });
  }

  return Response.json({ ok: true }, { headers: noStoreHeaders });
}
