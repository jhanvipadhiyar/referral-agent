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
  const referralRole = /recruit|talent|hiring|people|human resources| hr /.test(` ${position} ${department} `);
  const leadership = /lead|manager|director|head|chief|vp|vice president|senior|staff|principal/.test(`${position} ${seniority}`);

  return Math.min(
    100,
    (roleMatch ? 40 : 0) +
      (referralRole ? 30 : 0) +
      (leadership ? 15 : 0) +
      (text(record.linkedin) ? 10 : 0) +
      (text(record.email) ? 5 : 0),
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
    console.error("Could not load discovered contacts.", error.message);
    return { contacts: null, error: "Existing contact results could not be loaded." };
  }

  return { contacts: data ?? [], error: null };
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
  return Response.json({ contacts: result.contacts }, { headers: { "Cache-Control": "private, no-store" } });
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
    return Response.json({ contacts: existing.contacts, reused: true }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const apiKey = process.env.HUNTER_API_KEY;
  if (!apiKey) {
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
      return Response.json({ error: "Hunter contact discovery timed out. Try again." }, { status: 504 });
    }
    console.error("Could not reach Hunter for contact discovery.", error);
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
    return Response.json({ error: errorMessage }, { status: providerResponse.status === 429 ? 429 : 502 });
  }

  const data = isRecord(providerPayload) && isRecord(providerPayload.data) ? providerPayload.data : null;
  const records = data && Array.isArray(data.emails) ? data.emails.filter(isRecord) : [];
  const contacts = records
    .map(existingContact)
    .filter((contact): contact is ContactRecord => contact !== null)
    .map((contact) => ({
      ...contact,
      user_id: user.id,
      execution_id: id,
      relevance_score: relevanceScore(
        records.find((record) => text(record.value)?.toLowerCase() === contact.email) ?? {},
        job.title ?? "",
        Array.isArray(job.required_skills) ? job.required_skills.filter((skill): skill is string => typeof skill === "string") : [],
      ),
    }))
    .sort((left, right) => right.relevance_score - left.relevance_score)
    .slice(0, 10);

  if (!contacts.length) {
    return Response.json({
      contacts: [],
      message: `Hunter did not find employees with public professional emails for ${job.company}.`,
    });
  }

  const { data: savedContacts, error: saveError } = await supabase
    .from("agent_contacts")
    .insert(contacts)
    .select("id,full_name,email,job_title,department,seniority,linkedin_url,email_status,email_confidence,relevance_score,provider");

  if (saveError || !savedContacts) {
    console.error("Could not save discovered contacts.", saveError?.message);
    return Response.json({ error: "Contacts were found but could not be saved to your account." }, { status: 503 });
  }

  const { error: stageError } = await supabase.from("agent_execution_stages").upsert(
    {
      user_id: user.id,
      execution_id: id,
      stage_key: "contacts_discovered",
      status: "completed",
      completed_at: new Date().toISOString(),
      details: { count: savedContacts.length, provider: "Hunter" },
    },
    { onConflict: "execution_id,stage_key" },
  );
  if (stageError) {
    console.error("Could not record contact discovery stage.", stageError.message);
    return Response.json({ error: "Contacts were saved, but execution progress could not be updated." }, { status: 503 });
  }

  return Response.json(
    { contacts: savedContacts, message: `Found ${savedContacts.length} potential contacts; review them before outreach.` },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
