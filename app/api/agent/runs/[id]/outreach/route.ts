import { getAuthenticatedSupabase } from "@/lib/supabase/server";
import { isUuid, type OutreachChannel, type OutreachStatus } from "@/lib/types";

const noStoreHeaders = { "Cache-Control": "private, no-store" };
const validChannels: OutreachChannel[] = ["email", "linkedin"];
const validStatuses: OutreachStatus[] = [
  "draft",
  "approved",
  "sent",
  "failed",
  "prepared",
  "user_marked_sent",
  "replied",
];

const outreachSelect =
  "id,execution_id,contact_id,channel,status,subject,body,follow_up_count,sequence_label,scheduled_for,approved_at,sent_at,created_at,updated_at";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "Invalid execution ID." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const { data, error } = await auth.supabase
    .from("agent_outreach")
    .select(outreachSelect)
    .eq("user_id", auth.user.id)
    .eq("execution_id", id)
    .order("follow_up_count", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Could not load outreach records.", error.message);
    return Response.json(
      { error: "Outreach drafts could not be loaded. Run the latest Supabase migration." },
      { status: 503, headers: noStoreHeaders },
    );
  }

  return Response.json({ outreach: data ?? [] }, { headers: noStoreHeaders });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "Invalid execution ID." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const contactId = typeof body?.contactId === "string" ? body.contactId : "";
  const channel = body?.channel as OutreachChannel;
  const messageBody = typeof body?.body === "string" ? body.body.trim().slice(0, 8000) : "";
  const subject = typeof body?.subject === "string" && body.subject.trim() ? body.subject.trim().slice(0, 300) : null;
  const followUpCountRaw = Number(body?.followUpCount ?? 0);
  const followUpCount = Number.isInteger(followUpCountRaw)
    ? Math.max(0, Math.min(5, followUpCountRaw))
    : 0;
  const sequenceLabel =
    typeof body?.sequenceLabel === "string" && body.sequenceLabel.trim()
      ? body.sequenceLabel.trim().slice(0, 80)
      : followUpCount === 0
        ? "Initial Outreach"
        : `Follow-up ${followUpCount}`;
  const statusRaw = body?.status as OutreachStatus | undefined;
  const status: OutreachStatus = statusRaw && validStatuses.includes(statusRaw) ? statusRaw : "draft";
  const scheduledFor =
    typeof body?.scheduledFor === "string" && body.scheduledFor.trim() ? body.scheduledFor.trim() : null;

  if (!isUuid(contactId) || !validChannels.includes(channel) || !messageBody) {
    return Response.json({ error: "Provide a valid contact, channel, and message body." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data: saved, error } = await auth.supabase
    .from("agent_outreach")
    .upsert(
      {
        user_id: auth.user.id,
        execution_id: id,
        contact_id: contactId,
        channel,
        status,
        subject: channel === "email" ? subject : null,
        body: messageBody,
        follow_up_count: followUpCount,
        sequence_label: sequenceLabel,
        scheduled_for: scheduledFor,
        approved_at: status === "approved" ? now : null,
        sent_at: status === "sent" || status === "user_marked_sent" ? now : null,
        updated_at: now,
      },
      { onConflict: "contact_id,channel,follow_up_count" },
    )
    .select(outreachSelect)
    .single();

  if (error || !saved) {
    console.error("Could not save outreach draft.", error?.message);
    return Response.json({ error: "Outreach message could not be saved." }, { status: 503, headers: noStoreHeaders });
  }

  const stageKey =
    status === "approved"
      ? "outreach_approval"
      : channel === "email"
        ? "email_outreach"
        : "linkedin_outreach";
  const stageStatus =
    status === "sent" || status === "user_marked_sent" || status === "replied" || status === "approved"
      ? "completed"
      : "awaiting_approval";

  await auth.supabase.from("agent_execution_stages").upsert(
    {
      user_id: auth.user.id,
      execution_id: id,
      stage_key: stageKey,
      status: stageStatus,
      completed_at: stageStatus === "completed" ? now : null,
      details: { channel, follow_up_count: followUpCount, status },
    },
    { onConflict: "execution_id,stage_key" },
  );

  return Response.json({ outreach: saved }, { status: 201, headers: noStoreHeaders });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return Response.json({ error: "Invalid execution ID." }, { status: 400 });
  }

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const outreachId = typeof body?.outreachId === "string" ? body.outreachId : "";
  if (!isUuid(outreachId)) {
    return Response.json({ error: "Provide a valid outreach ID." }, { status: 400 });
  }

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body?.subject === "string") updates.subject = body.subject.trim().slice(0, 300) || null;
  if (typeof body?.body === "string" && body.body.trim()) updates.body = body.body.trim().slice(0, 8000);
  if (typeof body?.sequenceLabel === "string" && body.sequenceLabel.trim()) {
    updates.sequence_label = body.sequenceLabel.trim().slice(0, 80);
  }
  if (body?.scheduledFor === null || typeof body?.scheduledFor === "string") {
    updates.scheduled_for = body.scheduledFor;
  }
  if (typeof body?.status === "string" && validStatuses.includes(body.status as OutreachStatus)) {
    const nextStatus = body.status as OutreachStatus;
    updates.status = nextStatus;
    if (nextStatus === "approved") updates.approved_at = updates.updated_at;
    if (nextStatus === "sent" || nextStatus === "user_marked_sent") updates.sent_at = updates.updated_at;
  }

  const { data: updated, error } = await auth.supabase
    .from("agent_outreach")
    .update(updates)
    .eq("id", outreachId)
    .eq("execution_id", id)
    .eq("user_id", auth.user.id)
    .select(outreachSelect)
    .maybeSingle();

  if (error || !updated) {
    return Response.json({ error: "Outreach record could not be updated." }, { status: error ? 503 : 404, headers: noStoreHeaders });
  }

  return Response.json({ outreach: updated }, { headers: noStoreHeaders });
}
