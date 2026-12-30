"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

function scopeLegacyPreferences(userId: string) {
  for (const key of ["happpy-user-profile", "happpy-agent-configuration"]) {
    const userKey = `${key}:${userId}`;
    const legacyValue = window.localStorage.getItem(key);
    if (!window.localStorage.getItem(userKey) && legacyValue) {
      window.localStorage.setItem(userKey, legacyValue);
    }
    window.localStorage.removeItem(key);
  }
}

export function AuthGate({ children }: { children: (userId: string, userEmail: string) => ReactNode }) {
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [session, setSession] = useState<Session | null>(null);
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [loading, setLoading] = useState(() => Boolean(supabase));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!supabase) return;

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      let preferenceError = "";
      if (nextSession) {
        try {
          scopeLegacyPreferences(nextSession.user.id);
        } catch {
          preferenceError = "Saved local preferences could not be moved into your account. Re-save them from your profile.";
        }
      }
      setSession(nextSession);
      setLoading(false);
      setError(preferenceError);
    });

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      let preferenceError = sessionError?.message ?? "";
      if (data.session) {
        try {
          scopeLegacyPreferences(data.session.user.id);
        } catch {
          preferenceError = "Saved local preferences could not be moved into your account. Re-save them from your profile.";
        }
      }
      setError(preferenceError);
      setSession(data.session);
      setLoading(false);
    });

    return () => authListener.subscription.unsubscribe();
  }, [supabase]);

  const submitCredentials = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    setPending(true);
    setError("");
    setNotice("");

    try {
      const result =
        mode === "signIn"
          ? await supabase.auth.signInWithPassword({ email, password })
          : await supabase.auth.signUp({ email, password });

      if (result.error) {
        setError(result.error.message);
        return;
      }

      if (result.data.session) {
        try {
          scopeLegacyPreferences(result.data.session.user.id);
        } catch {
          setError("Saved local preferences could not be moved into your account. Re-save them from your profile.");
        }
        setSession(result.data.session);
        return;
      }

      if (mode === "signUp") {
        const signInResult = await supabase.auth.signInWithPassword({ email, password });
        if (signInResult.data.session) {
          try {
            scopeLegacyPreferences(signInResult.data.session.user.id);
          } catch {
            setError("Saved local preferences could not be moved into your account. Re-save them from your profile.");
          }
          setSession(signInResult.data.session);
          return;
        }

        setError(
          "Account was created, but Supabase still requires email confirmation before sign-in. Turn off 'Confirm email' in Supabase Dashboard → Authentication → Providers → Email, confirm or delete the unconfirmed user, and try again.",
        );
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Authentication request failed.");
    } finally {
      setPending(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    setPending(true);
    const { error: signOutError } = await supabase.auth.signOut();
    setPending(false);
    if (signOutError) setError(signOutError.message);
  };

  if (loading) {
    return (
      <main className="auth-page" role="status">
        <section className="auth-card"><p>Checking your account…</p></section>
      </main>
    );
  }

  if (!supabase) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <p className="eyebrow">Supabase setup required</p>
          <h1>Connect your project</h1>
          <p>Add your Supabase project URL and publishable key to the root <code>.env.local</code>, then restart the development server.</p>
          <pre>NEXT_PUBLIC_SUPABASE_URL={"<project-url>"}{"\n"}NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY={"<publishable-key>"}</pre>
          <p className="auth-help">Run the SQL migration in <code>supabase/migrations</code> in your Supabase SQL Editor before signing in.</p>
        </section>
      </main>
    );
  }

  if (session) {
    return (
      <div className="authenticated-workspace">
        <div className="auth-session-bar">
          <span>Signed in as <strong>{session.user.email}</strong></span>
          <button type="button" className="secondary-button" onClick={signOut} disabled={pending}>
            {pending ? "Signing out…" : "Sign out"}
          </button>
        </div>
        {error && <p className="auth-session-error" role="alert">{error}</p>}
        {children(session.user.id, session.user.email ?? "")}
      </div>
    );
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">HAPPY Agent</p>
        <h1>{mode === "signIn" ? "Sign in to your account" : "Create your account"}</h1>
        <p>Agent runs and job details are stored privately in your account.</p>
        <form onSubmit={submitCredentials}>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={mode === "signIn" ? "current-password" : "new-password"}
              minLength={8}
              required
            />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <button type="submit" className="add-button" disabled={pending}>
            {pending ? "Please wait…" : mode === "signIn" ? "Sign in" : "Create account"}
          </button>
        </form>
        <button
          type="button"
          className="auth-mode-button"
          onClick={() => {
            setMode((current) => current === "signIn" ? "signUp" : "signIn");
            setError("");
            setNotice("");
          }}
        >
          {mode === "signIn" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </section>
    </main>
  );
}
