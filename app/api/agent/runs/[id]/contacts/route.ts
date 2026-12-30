import { getAuthenticatedSupabase } from "@/lib/supabase/server";
import { buildLinkedInPeopleSearchUrl, scoreContactRelevance } from "@/lib/template-and-scoring";
import { isAppMode, isUuid, type AppMode, type PersonaType } from "@/lib/types";
import { isValidLinkedInProfileUrl, normalizeDomain } from "@/lib/url-validation";

type HunterRecord = Record<string, unknown>;

const contactSelect =
  "id,full_name,email,job_title,department,seniority,linkedin_url,email_status,email_confidence,relevance_score,persona_type,notes,provider";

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

async function loadExistingContacts(
  supabase: NonNullable<Awaited<ReturnType<typeof getAuthenticatedSupabase>>["supabase"]>,
  userId: string,
  executionId: string,
) {
  const { data, error } = await supabase
    .from("agent_contacts")
    .select(contactSelect)
    .eq("user_id", userId)
    .eq("execution_id", executionId)
    .order("relevance_score", { ascending: false });

  if (error) {
    console.error("Could not load discovered contacts.", error.message);
    return { contacts: null, error: "Existing contact results could not be loaded." };
  }

  return { contacts: data ?? [], error: null };
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "The agent execution ID is invalid." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) return Response.json({ error: auth.error }, { status: auth.status });

  const [{ data: execution }, result] = await Promise.all([
    auth.supabase
      .from("agent_executions")
      .select("mode,agent_jobs(title,company,company_domain)")
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    loadExistingContacts(auth.supabase, auth.user.id, id),
  ]);

  if (result.error) return Response.json({ error: result.error }, { status: 503 });

  const jobObj = execution
    ? Array.isArray(execution.agent_jobs)
      ? execution.agent_jobs[0]
      : execution.agent_jobs
    : null;
  const mode: AppMode = execution && isAppMode(execution.mode) ? execution.mode : "job_search";
  const linkedinSearchUrl = jobObj?.company
    ? buildLinkedInPeopleSearchUrl(jobObj.company, mode, jobObj.title)
    : null;

  return Response.json(
    { contacts: result.contacts, linkedinSearchUrl },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "The agent execution ID is invalid." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) return Response.json({ error: auth.error }, { status: auth.status });
  const { supabase, user } = auth;

  const url = new URL(request.url);
  const forceRefresh = url.searchParams.get("force") === "true";

  const { data: execution, error: executionError } = await supabase
    .from("agent_executions")
    .select("id,job_id,status,mode")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (executionError) {
    console.error("Could not load execution for contact discovery.", executionError.message);
    return Response.json({ error: "The agent execution could not be loaded." }, { status: 503 });
  }
  if (!execution) return Response.json({ error: "Agent execution was not found." }, { status: 404 });
  if (execution.status !== "reviewed" || !execution.job_id) {
    return Response.json({ error: "Confirm the details before discovering contacts." }, { status: 409 });
  }

  const mode: AppMode = isAppMode(execution.mode) ? execution.mode : "job_search";
  const { data: job, error: jobError } = await supabase
    .from("agent_jobs")
    .select("title,company,company_domain,required_skills")
    .eq("id", execution.job_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (jobError || !job) {
    console.error("Could not load job for contact discovery.", jobError?.message);
    return Response.json({ error: "The confirmed details could not be loaded." }, { status: 503 });
  }

  const linkedinSearchUrl = job.company
    ? buildLinkedInPeopleSearchUrl(job.company, mode, job.title)
    : null;

  const existing = await loadExistingContacts(supabase, user.id, id);
  if (existing.error) return Response.json({ error: existing.error }, { status: 503 });
  if (!forceRefresh && existing.contacts?.length) {
    return Response.json(
      { contacts: existing.contacts, reused: true, linkedinSearchUrl },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const apiKey = process.env.HUNTER_API_KEY;
  if (!apiKey) {
    return Response.json(
      {
        error:
          "HUNTER_API_KEY is not configured. Use the LinkedIn People search link or add contacts manually below.",
        linkedinSearchUrl,
      },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const domain =
    normalizeDomain(body && typeof body.domain === "string" ? body.domain : null) ??
    normalizeDomain(job.company_domain);

  const jobTitles =
    mode === "project_sales"
      ? ["founder", "ceo", "cto", "vp engineering", "vp product", "head of marketing", "head of growth"]
      : [job.title, "recruiter", "talent acquisition", "hiring manager", "team lead"].filter(
          (t): t is string => typeof t === "string" && t.trim().length > 0,
        );

  const params = new URLSearchParams({
    type: "personal",
    limit: "10",
    job_titles: jobTitles.join(","),
  });
  if (domain) {
    params.set("domain", domain);
  } else {
    params.set("company", job.company ?? "");
  }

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
      return Response.json({ error: "Hunter contact discovery timed out. Try again.", linkedinSearchUrl }, { status: 504 });
    }
    return Response.json(
      { error: "Could not reach Hunter. You can add contacts manually or search LinkedIn.", linkedinSearchUrl },
      { status: 502 },
    );
  } finally {
    clearTimeout(timeout);
  }

  const providerPayload: unknown = await providerResponse.json().catch(() => null);
  if (!providerResponse.ok) {
    const providerErrors =
      isRecord(providerPayload) && Array.isArray(providerPayload.errors)
        ? providerPayload.errors.filter(isRecord)
        : [];
    const providerMessage = text(providerErrors[0]?.details);
    const errorMessage =
      providerResponse.status === 429
        ? "Hunter monthly credits or rate limit reached. Add contacts manually or use LinkedIn search."
        : providerResponse.status === 401
          ? "Hunter rejected the API key. Check HUNTER_API_KEY."
          : providerMessage
            ? `Hunter discovery failed: ${providerMessage}`
            : `Hunter discovery failed with HTTP ${providerResponse.status}.`;
    return Response.json(
      { error: errorMessage, linkedinSearchUrl },
      { status: providerResponse.status === 429 ? 429 : 502 },
    );
  }

  const data = isRecord(providerPayload) && isRecord(providerPayload.data) ? providerPayload.data : null;
  const records = data && Array.isArray(data.emails) ? data.emails.filter(isRecord) : [];
  const skills = Array.isArray(job.required_skills)
    ? job.required_skills.filter((s): s is string => typeof s === "string")
    : [];

  const existingEmails = new Set(
    (existing.contacts ?? []).map((c) => c.email?.toLowerCase()).filter(Boolean),
  );

  const contacts = records
    .map((record) => {
      const email = text(record.value)?.toLowerCase();
      const firstName = text(record.first_name);
      const lastName = text(record.last_name);
      const name = text(record.name) ?? [firstName, lastName].filter(Boolean).join(" ");
      if (!email || !name || !email.includes("@") || existingEmails.has(email)) return null;

      const verification = isRecord(record.verification) ? record.verification : {};
      const position = text(record.position);
      const department = text(record.department);
      const seniority = text(record.seniority);
      const linkedinUrl = isValidLinkedInProfileUrl(text(record.linkedin));
      const { score, persona } = scoreContactRelevance(
        mode,
        { position, department, seniority, linkedin: linkedinUrl, email },
        job.title ?? "",
        skills,
      );

      const sources = Array.isArray(record.sources)
        ? record.sources.filter(isRecord).slice(0, 5).map((source) => ({
            domain: text(source.domain),
            uri: text(source.uri),
          }))
        : [];

      return {
        user_id: user.id,
        execution_id: id,
        full_name: name,
        email,
        job_title: position,
        department,
        seniority,
        linkedin_url: linkedinUrl,
        email_status: (text(verification.status) ?? "unknown").toLowerCase(),
        email_confidence: boundedScore(record.confidence),
        relevance_score: score,
        persona_type: persona,
        provider: "Hunter",
        source_data: { sources, lookup: domain ? `domain:${domain}` : `company:${job.company}` },
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.relevance_score - a.relevance_score)
    .slice(0, 10);

  if (!contacts.length) {
    return Response.json({
      contacts: existing.contacts ?? [],
      linkedinSearchUrl,
      message: `No new public emails found via Hunter for ${domain || job.company}. Try adding a company domain or use the LinkedIn search link.`,
    });
  }

  const { data: savedContacts, error: saveError } = await supabase
    .from("agent_contacts")
    .insert(contacts)
    .select(contactSelect);

  if (saveError || !savedContacts) {
    console.error("Could not save discovered contacts.", saveError?.message);
    return Response.json({ error: "Contacts were found but could not be saved." }, { status: 503 });
  }

  const allContacts = [...(existing.contacts ?? []), ...savedContacts].sort(
    (a, b) => b.relevance_score - a.relevance_score,
  );

  await supabase.from("agent_execution_stages").upsert(
    {
      user_id: user.id,
      execution_id: id,
      stage_key: "contacts_discovered",
      status: "completed",
      completed_at: new Date().toISOString(),
      details: { count: allContacts.length, provider: "Hunter", mode, domain: domain ?? null },
    },
    { onConflict: "execution_id,stage_key" },
  );

  return Response.json(
    {
      contacts: allContacts,
      linkedinSearchUrl,
      message: `Found ${savedContacts.length} new ${mode === "project_sales" ? "buyer/decision-maker" : "referral"} contacts${domain ? ` at ${domain}` : ""}.`,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

const allowedPersonas: PersonaType[] = [
  "recruiter",
  "hiring_manager",
  "team_peer",
  "founder",
  "executive",
  "technical_buyer",
  "marketing_buyer",
  "procurement",
  "other",
];

// Add a manual contact to an execution
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "The agent execution ID is invalid." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) return Response.json({ error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const fullName = text(body?.fullName);
  const email = text(body?.email)?.toLowerCase() ?? null;
  const jobTitle = text(body?.jobTitle);
  const linkedinUrl = isValidLinkedInProfileUrl(text(body?.linkedinUrl));
  const notes = text(body?.notes)?.slice(0, 500) ?? null;
  const personaRaw = text(body?.personaType) as PersonaType | null;
  const personaType: PersonaType = personaRaw && allowedPersonas.includes(personaRaw) ? personaRaw : "other";

  if (!fullName) {
    return Response.json({ error: "Contact full name is required." }, { status: 400 });
  }
  if (email && !email.includes("@")) {
    return Response.json({ error: "Enter a valid email address or leave it blank." }, { status: 400 });
  }

  const { data: saved, error } = await auth.supabase
    .from("agent_contacts")
    .insert({
      user_id: auth.user.id,
      execution_id: id,
      full_name: fullName.slice(0, 120),
      email,
      job_title: jobTitle?.slice(0, 120) ?? null,
      linkedin_url: linkedinUrl,
      email_status: email ? "manual" : "unknown",
      email_confidence: email ? 100 : 0,
      relevance_score: 85,
      persona_type: personaType,
      notes,
      provider: "Manual",
      source_data: { manual: true },
    })
    .select(contactSelect)
    .single();

  if (error || !saved) {
    console.error("Could not save manual contact.", error?.message);
    return Response.json(
      { error: error?.code === "23505" ? "A contact with that email already exists on this run." : "Could not add contact." },
      { status: error?.code === "23505" ? 409 : 503 },
    );
  }

  await auth.supabase.from("agent_execution_stages").upsert(
    {
      user_id: auth.user.id,
      execution_id: id,
      stage_key: "contacts_discovered",
      status: "completed",
      completed_at: new Date().toISOString(),
      details: { provider: "Manual" },
    },
    { onConflict: "execution_id,stage_key" },
  );

  return Response.json({ contact: saved }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
