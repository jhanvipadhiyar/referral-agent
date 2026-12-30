import { getAuthenticatedSupabase } from "@/lib/supabase/server";

const noStoreHeaders = { "Cache-Control": "private, no-store" };

export async function GET() {
  const oauthConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.TOKEN_ENCRYPTION_KEY,
  );

  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json(
      { oauthConfigured, connected: false, accountEmail: null },
      { status: auth.status, headers: noStoreHeaders },
    );
  }

  const { data } = await auth.supabase
    .from("agent_integrations")
    .select("account_email,connected_at")
    .eq("user_id", auth.user.id)
    .eq("provider", "gmail")
    .maybeSingle();

  return Response.json(
    {
      oauthConfigured,
      connected: Boolean(data?.account_email),
      accountEmail: data?.account_email ?? null,
      connectedAt: data?.connected_at ?? null,
    },
    { headers: noStoreHeaders },
  );
}
