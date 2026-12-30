import { getAuthenticatedSupabase } from "@/lib/supabase/server";

type HunterRecord = Record<string, unknown>;

type ContactRecord = {
  user_id: string;
  execution_id: string;
  full_name: string;
  email: string;
  job_title: string | null;
  department: string | null;
  seniority: string | null;
  linkedin_url: string | null;
  email_status: string;
  email_confidence: number;
  relevance_score: number;
  provider: "Hunter";
  source_data: Record<string, unknown>;
};

type ProgressStageKey =
  | "employee_identification"
  | "professional_profiles_retrieved"
  | "work_emails_verified"
  | "contacts_ranked"
  | "contacts_discovered"
  | "outreach_prepared"
  | "referral_preparation_completed";

type ProgressStageStatus = "processing" | "completed" | "failed" | "awaiting_approval";

function isRecord(value: unknown): value is HunterRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function boundedScore(value: unknown) {
  const score = typeof value === "number" ? value : Number(value);
  return Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : 0;
}

function relevanceScore(record: HunterRecord, jobTitle: string, requiredSkills: string[]) {
  const position = (text(record.position) ?? "").toLowerCase();
  const department = (text(record.department) ?? "").toLowerCase();
  const seniority = (text(record.seniority) ?? "").toLowerCase();
  const jobTerms = `${jobTitle} ${requiredSkills.join(" ")}`.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 3);
  const roleMatch = jobTerms.some((term) => position.includes(term));
  const skillMatch = requiredSkills.some((skill) => {
    const term = skill.trim().toLowerCase();
    return term.length > 2 && (`${position} ${department}`).includes(term);
  });
  const referralRole = /recruit|talent|hiring|people|human resources|\bhr\b/.test(`${position} ${department}`);
  const leadership = /lead|manager|director|head|chief|vp|vice president|senior|staff|principal/.test(`${position} ${seniority}`);
  const verification = isRecord(record.verification) ? record.verification : {};
  const verified = text(verification.status)?.toLowerCase() === "valid";

  return Math.min(
    100,
    (roleMatch ? 30 : 0) +
      (skillMatch ? 15 : 0) +
      (referralRole ? 25 : 0) +
      (leadership ? 10 : 0) +
      10 +
      (verified ? 10 : 0) +
      (text(record.linkedin) ? 5 : 0) +
      Math.round(boundedScore(record.confidence) / 20),
  );
}

function validLinkedInUrl(value: unknown) {
  const rawUrl = text(value);
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl);
    if (
      url.protocol !== "https:" ||
      (url.hostname !== "linkedin.com" && !url.hostname.endsWith(".linkedin.com")) ||
      !url.pathname.startsWith("/in/")
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function existingContact(record: HunterRecord): ContactRecord | null {
  const email = text(record.value)?.toLowerCase();
  const firstName = text(record.first_name);
  const lastName = text(record.last_name);
  const name = text(record.name) ?? [firstName, lastName].filter(Boolean).join(" ");
  if (!email || !name || !email.includes("@")) return null;

  const verification = isRecord(record.verification) ? record.verification : {};
  const verificationStatus = (text(verification.status) ?? "unknown").toLowerCase();
  const sources = Array.isArray(record.sources)
    ? record.sources.filter(isRecord).slice(0, 5).map((source) => ({
        domain: text(source.domain),
        uri: text(source.uri),
      }))
    : [];
  return {
    user_id: "",
    execution_id: "",
    full_name: name,
    email,
    job_title: text(record.position),
    department: text(record.department),
    seniority: text(record.seniority),
    linkedin_url: validLinkedInUrl(record.linkedin),
    email_status: verificationStatus,
    email_confidence: boundedScore(record.confidence),
    relevance_score: 0,
    provider: "Hunter",
    source_data: { sources },
  };
}

async function loadExistingContacts(supabase: NonNullable<Awaited<ReturnType<typeof getAuthenticatedSupabase>>["supabase"]>, userId: string, executionId: string) {
  const { data, error } = await supabase
    .from("agent_contacts")
    .select("id,full_name,email,job_title,department,seniority,linkedin_url,email_status,email_confidence,relevance_score,provider")
    .eq("user_id", userId)
    .eq("execution_id", executionId)
    .order("relevance_score", { ascending: false });

  if (error) {
    console.error("Could not load discovered contacts.", error.code, error.message);
    if (error.code === "42P01" || error.code === "PGRST205") {
      return {
        contacts: null,
        error: "Supabase contact tables are missing from the schema. Run supabase/migrations/20261207010000_referral_outreach.sql, then retry.",
      };
    }
    if (error.code === "42501") {
      return {
        contacts: null,
        error: "Supabase denied access to contact results. Verify the migration's user-scoped RLS policy and that you are signed in.",
      };
    }
    return {
      contacts: null,
      error: `Existing contact results could not be loaded: ${error.message.slice(0, 250)}`,
    };
  }

  return { contacts: data ?? [], error: null };
}

async function saveProgressStage(
  supabase: NonNullable<Awaited<ReturnType<typeof getAuthenticatedSupabase>>["supabase"]>,
  userId: string,
  executionId: string,
  stageKey: ProgressStageKey,
  status: ProgressStageStatus,
  details: Record<string, unknown> = {},
) {
  const completedAt = status === "completed" || status === "failed" ? new Date().toISOString() : null;
  const { error } = await supabase.from("agent_execution_stages").upsert(
    {
      user_id: userId,
      execution_id: executionId,
      stage_key: stageKey,
      status,
      completed_at: completedAt,
      error_message: status === "failed" && typeof details.error === "string" ? details.error : null,
      details,
    },
    { onConflict: "execution_id,stage_key" },
  );
  if (error) console.error(`Could not save agent progress stage ${stageKey}.`, error.message);
  return !error;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "The agent execution ID is invalid." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) return Response.json({ error: auth.error }, { status: auth.status });
  const result = await loadExistingContacts(auth.supabase, auth.user.id, id);
  if (result.error) return Response.json({ error: result.error }, { status: 503 });
  const { data: stages, error: stagesError } = await auth.supabase
    .from("agent_execution_stages")
    .select("stage_key,status,started_at,completed_at,error_message")
    .eq("user_id", auth.user.id)
    .eq("execution_id", id)
    .order("started_at", { ascending: true });
  if (stagesError) {
    console.error("Could not load agent progress stages.", stagesError.message);
    return Response.json({ error: "Agent progress could not be loaded." }, { status: 503 });
  }
  return Response.json({ contacts: result.contacts, stages: stages ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "The agent execution ID is invalid." }, { status: 400 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "The outreach progress request must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) return Response.json({ error: "Select a contact and outreach step." }, { status: 400 });
  const { contactId, channel, stageKey } = payload;
  if (
    typeof contactId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(contactId) ||
    (channel !== "Gmail" && channel !== "LinkedIn") ||
    (stageKey !== "outreach_prepared" && stageKey !== "referral_preparation_completed")
  ) {
    return Response.json({ error: "The outreach progress request is invalid." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) return Response.json({ error: auth.error }, { status: auth.status });
  const { data: contact, error: contactError } = await auth.supabase
    .from("agent_contacts")
    .select("id")
    .eq("id", contactId)
    .eq("user_id", auth.user.id)
    .eq("execution_id", id)
    .maybeSingle();
  if (contactError) {
    console.error("Could not validate outreach contact progress.", contactError.message);
    return Response.json({ error: "The selected contact could not be validated." }, { status: 503 });
  }
  if (!contact) return Response.json({ error: "The selected contact was not found for this run." }, { status: 404 });

  const saved = await saveProgressStage(
    auth.supabase,
    auth.user.id,
    id,
    stageKey,
    "completed",
    { contact_id: contactId, channel },
  );
  if (!saved) return Response.json({ error: "Outreach progress could not be saved." }, { status: 503 });
  return Response.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "The agent execution ID is invalid." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) return Response.json({ error: auth.error }, { status: auth.status });
  const { supabase, user } = auth;
  const { data: execution, error: executionError } = await supabase
    .from("agent_executions")
    .select("id,job_id,status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (executionError) {
    console.error("Could not load agent execution for contact discovery.", executionError.message);
    return Response.json({ error: "The agent execution could not be loaded." }, { status: 503 });
  }
  if (!execution) return Response.json({ error: "Agent execution was not found." }, { status: 404 });
  if (execution.status !== "reviewed" || !execution.job_id) {
    return Response.json({ error: "Confirm the job details before discovering contacts." }, { status: 409 });
  }

  const existing = await loadExistingContacts(supabase, user.id, id);
  if (existing.error) return Response.json({ error: existing.error }, { status: 503 });
  if (existing.contacts?.length) {
    const savedStages: Array<[ProgressStageKey, Record<string, unknown>]> = [
      ["employee_identification", { result_count: existing.contacts.length, provider: "Hunter" }],
      ["professional_profiles_retrieved", {
        result_count: existing.contacts.length,
        linkedin_profiles: existing.contacts.filter((contact) => contact.linkedin_url).length,
        provider: "Hunter",
      }],
      ["work_emails_verified", {
        result_count: existing.contacts.length,
        verified_count: existing.contacts.filter((contact) => contact.email_status === "valid").length,
        provider: "Hunter",
      }],
      ["contacts_ranked", { candidate_count: existing.contacts.length, selected_count: existing.contacts.length }],
      ["contacts_discovered", { count: existing.contacts.length, provider: "Hunter" }],
    ];
    for (const [stageKey, details] of savedStages) {
      if (!await saveProgressStage(supabase, user.id, id, stageKey, "completed", details)) {
        return Response.json({ error: "Saved contacts were found, but execution progress could not be restored." }, { status: 503 });
      }
    }
    return Response.json({ contacts: existing.contacts, reused: true }, { headers: { "Cache-Control": "private, no-store" } });
  }

  if (!await saveProgressStage(supabase, user.id, id, "employee_identification", "processing", {
    provider: "Hunter",
  })) {
    return Response.json({ error: "The agent could not record contact discovery progress." }, { status: 503 });
  }

  const apiKey = process.env.HUNTER_API_KEY;
  if (!apiKey) {
    await saveProgressStage(supabase, user.id, id, "employee_identification", "failed", {
      error: "Contact discovery is not configured.",
    });
    return Response.json(
      { error: "Contact discovery is not configured. Add HUNTER_API_KEY to .env.local and restart the app." },
      { status: 503 },
    );
  }

  const { data: job, error: jobError } = await supabase
    .from("agent_jobs")
    .select("title,company,required_skills")
    .eq("id", execution.job_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (jobError || !job) {
    console.error("Could not load job for contact discovery.", jobError?.message);
    await saveProgressStage(supabase, user.id, id, "employee_identification", "failed", {
      error: "The confirmed job details could not be loaded.",
    });
    return Response.json({ error: "The confirmed job details could not be loaded." }, { status: 503 });
  }

  const jobTitles = [
    job.title,
    "recruiter",
    "talent acquisition",
    "hiring manager",
    "team lead",
  ].filter((title): title is string => typeof title === "string" && title.trim().length > 0);
  const params = new URLSearchParams({
    company: job.company ?? "",
    type: "personal",
    limit: "10",
    job_titles: jobTitles.join(","),
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let providerResponse: Response;

  try {
    providerResponse = await fetch(`https://api.hunter.io/v2/domain-search?${params}`, {
      headers: { "X-API-KEY": apiKey, Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      await saveProgressStage(supabase, user.id, id, "employee_identification", "failed", {
        error: "Hunter contact discovery timed out.",
      });
      return Response.json({ error: "Hunter contact discovery timed out. Try again." }, { status: 504 });
    }
    console.error("Could not reach Hunter for contact discovery.", error);
    await saveProgressStage(supabase, user.id, id, "employee_identification", "failed", {
      error: "Could not reach the contact discovery provider.",
    });
    return Response.json({ error: "Could not reach the contact discovery provider. Try again later." }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }

  const providerPayload: unknown = await providerResponse.json().catch(() => null);
  if (!providerResponse.ok) {
    const providerErrors = isRecord(providerPayload) && Array.isArray(providerPayload.errors)
      ? providerPayload.errors.filter(isRecord)
      : [];
    const providerMessage = text(providerErrors[0]?.details);
    console.error("Hunter contact discovery failed.", providerResponse.status, providerMessage);
    const errorMessage = providerResponse.status === 429
      ? "Hunter's free monthly credits or request limit have been reached."
      : providerResponse.status === 401
        ? "Hunter rejected the API key. Check HUNTER_API_KEY."
        : providerMessage
          ? `Hunter contact discovery failed: ${providerMessage}`
          : `Hunter contact discovery failed with HTTP ${providerResponse.status}.`;
    await saveProgressStage(supabase, user.id, id, "employee_identification", "failed", { error: errorMessage });
    return Response.json({ error: errorMessage }, { status: providerResponse.status === 429 ? 429 : 502 });
  }

  const data = isRecord(providerPayload) && isRecord(providerPayload.data) ? providerPayload.data : null;
  const records = data && Array.isArray(data.emails) ? data.emails.filter(isRecord) : [];
  if (!await saveProgressStage(supabase, user.id, id, "employee_identification", "completed", {
    result_count: records.length,
    provider: "Hunter",
  })) {
    return Response.json({ error: "Contacts were found, but agent progress could not be saved." }, { status: 503 });
  }
  if (!await saveProgressStage(supabase, user.id, id, "professional_profiles_retrieved", "processing", {
    provider: "Hunter",
  })) {
    return Response.json({ error: "The agent could not record profile retrieval progress." }, { status: 503 });
  }
  const normalizedContacts = records
    .map(existingContact)
    .filter((contact): contact is ContactRecord => contact !== null);
  if (!await saveProgressStage(supabase, user.id, id, "professional_profiles_retrieved", "completed", {
    result_count: normalizedContacts.length,
    linkedin_profiles: normalizedContacts.filter((contact) => contact.linkedin_url).length,
    provider: "Hunter",
  })) {
    return Response.json({ error: "Professional profiles were found, but progress could not be saved." }, { status: 503 });
  }
  if (!await saveProgressStage(supabase, user.id, id, "work_emails_verified", "processing", {
    provider: "Hunter",
  })) {
    return Response.json({ error: "The agent could not record email verification progress." }, { status: 503 });
  }
  if (!await saveProgressStage(supabase, user.id, id, "work_emails_verified", "completed", {
    result_count: normalizedContacts.length,
    verified_count: normalizedContacts.filter((contact) => contact.email_status === "valid").length,
    provider: "Hunter",
  })) {
    return Response.json({ error: "Email verification results were received, but progress could not be saved." }, { status: 503 });
  }
  if (!await saveProgressStage(supabase, user.id, id, "contacts_ranked", "processing")) {
    return Response.json({ error: "The agent could not record contact ranking progress." }, { status: 503 });
  }
  const requiredSkills = Array.isArray(job.required_skills)
    ? job.required_skills.filter((skill): skill is string => typeof skill === "string")
    : [];
  const contacts = normalizedContacts
    .map((contact) => ({
      ...contact,
      user_id: user.id,
      execution_id: id,
      relevance_score: relevanceScore(
        records.find((record) => text(record.value)?.toLowerCase() === contact.email) ?? {},
        job.title ?? "",
        requiredSkills,
      ),
    }))
    .sort((left, right) => right.relevance_score - left.relevance_score)
    .filter((contact) => contact.relevance_score >= 55)
    .slice(0, 10);

  if (!await saveProgressStage(supabase, user.id, id, "contacts_ranked", "completed", {
    candidate_count: normalizedContacts.length,
    selected_count: contacts.length,
  })) {
    return Response.json({ error: "Contacts were ranked, but progress could not be saved." }, { status: 503 });
  }

  if (!contacts.length) {
    if (!await saveProgressStage(supabase, user.id, id, "contacts_discovered", "completed", {
      count: 0,
      provider: "Hunter",
    })) {
      return Response.json({ error: "Contact search completed, but progress could not be saved." }, { status: 503 });
    }
    return Response.json({
      contacts: [],
      message: `Hunter returned ${records.length} result(s), but none met the relevance threshold for this role at ${job.company}.`,
    });
  }

  const { data: savedContacts, error: saveError } = await supabase
    .from("agent_contacts")
    .insert(contacts)
    .select("id,full_name,email,job_title,department,seniority,linkedin_url,email_status,email_confidence,relevance_score,provider");

  if (saveError || !savedContacts) {
    console.error("Could not save discovered contacts.", saveError?.message);
    await saveProgressStage(supabase, user.id, id, "contacts_discovered", "failed", {
      error: "Contacts were found but could not be saved.",
    });
    return Response.json({ error: "Contacts were found but could not be saved to your account." }, { status: 503 });
  }

  if (!await saveProgressStage(supabase, user.id, id, "contacts_discovered", "completed", {
    count: savedContacts.length,
    provider: "Hunter",
  })) {
    return Response.json({ error: "Contacts were saved, but execution progress could not be updated." }, { status: 503 });
  }

  return Response.json(
    { contacts: savedContacts, message: `Found ${savedContacts.length} potential contacts; review them before outreach.` },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
