"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowRight, BriefcaseBusiness, Building2, Sparkles } from "lucide-react";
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

export function AuthGate({ children }: { children: (userId: string) => ReactNode }) {
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [session, setSession] = useState<Session | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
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

    const result =
      mode === "signIn"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });

    setPending(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }

    if (mode === "signUp" && !result.data.session) {
      setNotice("Check your email to confirm your account, then sign in.");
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
        <section className="auth-card auth-loading-card">
          <div className="brand-mark auth-brand-mark"><Sparkles size={20} /></div>
          <p>Checking your workspace…</p>
        </section>
      </main>
    );
  }

  if (!supabase && previewMode) {
    return (
      <div className="authenticated-workspace">
        <div className="auth-session-bar preview-session-bar">
          <span>
            <span className="preview-dot" /> <strong>Local UI Preview</strong> — Supabase is not connected; changes stay in this browser.
          </span>
          <button type="button" className="secondary-button" onClick={() => setPreviewMode(false)}>
            Setup Guide
          </button>
        </div>
        {children("local-preview")}
      </div>
    );
  }

  if (!supabase) {
    return (
      <main className="auth-page">
        <section className="auth-shell">
          <div className="auth-hero">
            <div className="auth-hero-brand">
              <div className="brand-mark auth-brand-mark"><Sparkles size={18} /></div>
              <span>Happpy Agent</span>
            </div>
            <h1>One AI pipeline for <span>job searches</span> & <span>project sales</span>.</h1>
            <p>
              Extract roles or RFPs with Gemini, score fit automatically, discover recruiters or buyers,
              and run multi-step outreach sequences from one calm workspace.
            </p>
            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <BriefcaseBusiness size={16} />
                <div>
                  <strong>Job Search Mode</strong>
                  <span>Multi-source feeds, AI resume autofill & referral outreach</span>
                </div>
              </div>
              <div className="auth-feature-item">
                <Building2 size={16} />
                <div>
                  <strong>Project Sales Mode</strong>
                  <span>Lead/RFP intake, ICP scoring, case studies & Kanban deals</span>
                </div>
              </div>
            </div>
          </div>

          <div className="auth-card">
            <p className="eyebrow">Workspace ready</p>
            <h2>Launch Happpy Agent</h2>
            <p>
              Supabase credentials weren&apos;t detected in <code>.env.local</code>. You can explore the full
              UI immediately in local preview mode, or connect your Supabase project for cloud sync and auth.
            </p>

            <button
              type="button"
              className="add-button auth-preview-cta"
              onClick={() => setPreviewMode(true)}
            >
              Open Local UI Preview <ArrowRight size={16} />
            </button>

            <div className="auth-divider"><span>or connect Supabase</span></div>

            <pre>NEXT_PUBLIC_SUPABASE_URL={"<project-url>"}{"\n"}NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY={"<publishable-key>"}</pre>
            <p className="auth-help">
              Run the SQL files in <code>supabase/migrations/</code> in your Supabase SQL Editor, then restart <code>npm run dev</code>.
            </p>
          </div>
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
        {children(session.user.id)}
      </div>
    );
  }

  return (
    <main className="auth-page">
      <section className="auth-shell">
        <div className="auth-hero">
          <div className="auth-hero-brand">
            <div className="brand-mark auth-brand-mark"><Sparkles size={18} /></div>
            <span>Happpy Agent</span>
          </div>
          <h1>One AI pipeline for <span>job searches</span> & <span>project sales</span>.</h1>
          <p>
            Your runs, contacts, outreach sequences, and pipelines are stored privately in your account with row-level security.
          </p>
          <div className="auth-feature-list">
            <div className="auth-feature-item">
              <BriefcaseBusiness size={16} />
              <div>
                <strong>Personal Job Search</strong>
                <span>Live feeds, resume autofill & referral tracking</span>
              </div>
            </div>
            <div className="auth-feature-item">
              <Building2 size={16} />
              <div>
                <strong>Project Sales</strong>
                <span>ICP qualification, decision makers & deal Kanban</span>
              </div>
            </div>
          </div>
        </div>

        <div className="auth-card">
          <p className="eyebrow">HAPPY Agent</p>
          <h2>{mode === "signIn" ? "Sign in to your account" : "Create your account"}</h2>
          <p>Access both your Job Search and Project Sales workspaces.</p>
          <form onSubmit={submitCredentials}>
            <label>
              Email
              <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={mode === "signIn" ? "current-password" : "new-password"}
                minLength={8}
                placeholder="At least 8 characters"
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
              setMode((current) => (current === "signIn" ? "signUp" : "signIn"));
              setError("");
              setNotice("");
            }}
          >
            {mode === "signIn" ? "New here? Create an account" : "Already have an account? Sign in"}
          </button>
        </div>
      </section>
    </main>
  );
}
