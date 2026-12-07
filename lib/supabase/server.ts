import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";

type AuthenticatedSupabaseResult =
  | { supabase: null; user: null; status: 503; error: string }
  | { supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>; user: null; status: 401; error: string }
  | { supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>; user: User; status: 200; error: null };

export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

export async function createSupabaseServerClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    throw new Error("Supabase is not configured. Set the required environment variables.");
  }

  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
        });
      },
    },
  });
}

export async function getAuthenticatedSupabase(): Promise<AuthenticatedSupabaseResult> {
  if (!isSupabaseConfigured()) {
    return {
      supabase: null,
      user: null,
      status: 503,
      error: "Supabase is not configured. Add the project URL and publishable key, then restart the app.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return {
      supabase,
      user: null,
      status: 401,
      error: "Sign in to save or view agent executions.",
    };
  }

  return { supabase, user: data.user, status: 200, error: null };
}
