"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Mail, Save, Sparkles, Users } from "lucide-react";
import {
  TEMPLATE_VARIABLES,
  getAutoReplyTopics,
  type AppMode,
  type ConfigureSettings,
  type ConfigureTab,
} from "@/lib/types";
import { RichTextEditor } from "./form-controls";

export function ConfigureView({
  mode,
  settings,
  onUpdateSettings,
  onSaveSettings,
  saveMessage,
  saveError,
}: {
  mode: AppMode;
  settings: ConfigureSettings;
  onUpdateSettings: (updates: Partial<ConfigureSettings>) => void;
  onSaveSettings: (message: string) => void;
  saveMessage: string;
  saveError: string;
}) {
  const isSales = mode === "project_sales";
  const [tab, setTab] = useState<ConfigureTab>("Message Templates");
  const [channel, setChannel] = useState<"Gmail" | "LinkedIn">("Gmail");
  const [viewMode, setViewMode] = useState<"Rich Text" | "View HTML">("Rich Text");
  const [rewritePending, setRewritePending] = useState(false);
  const [rewriteNotice, setRewriteNotice] = useState("");
  const [geminiPending, setGeminiPending] = useState(false);
  const [geminiMessage, setGeminiMessage] = useState("");
  const [geminiError, setGeminiError] = useState("");
  const [gmailStatus, setGmailStatus] = useState<{
    oauthConfigured: boolean;
    connected: boolean;
    accountEmail: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/integrations/gmail/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setGmailStatus(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const topics = getAutoReplyTopics(mode);
  const variables = TEMPLATE_VARIABLES[mode];

  const testGemini = async () => {
    setGeminiPending(true);
    setGeminiMessage("");
    setGeminiError("");
    try {
      const response = await fetch("/api/agent/test", { method: "POST" });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "Gemini check failed.");
      setGeminiMessage(result.message || "Gemini is connected.");
    } catch (err) {
      setGeminiError(err instanceof Error ? err.message : "Could not reach Gemini API.");
    } finally {
      setGeminiPending(false);
    }
  };

  const rewriteTemplate = async () => {
    setRewritePending(true);
    setRewriteNotice("");
    const currentMarkup =
      channel === "Gmail" ? settings.gmailTemplateMessage : settings.linkedinTemplateMessage;
    try {
      const response = await fetch("/api/ai/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          action: "rewrite",
          channel: channel === "Gmail" ? "email" : "linkedin",
          draft: currentMarkup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
          tone: isSales ? "consultative, value-first, crisp" : "warm, genuine, concise",
        }),
      });
      const result = (await response.json()) as { text?: string; error?: string };
      if (!response.ok || !result.text) {
        throw new Error(result.error || "AI rewrite failed.");
      }
      const html = result.text
        .split(/\n{2,}/)
        .map((para) => `<p>${para.replace(/\n/g, "<br>")}</p>`)
        .join("");
      if (channel === "Gmail") {
        onUpdateSettings({ gmailTemplateMessage: html, gmailTemplateMode: "Write Your Own" });
      } else {
        onUpdateSettings({ linkedinTemplateMessage: html, linkedinTemplateMode: "Write Your Own" });
      }
      setRewriteNotice("Template rewritten with Gemini! Click Save Template to keep it.");
    } catch (err) {
      setRewriteNotice(err instanceof Error ? err.message : "AI rewrite unavailable.");
    } finally {
      setRewritePending(false);
    }
  };

  const insertToken = (token: string) => {
    if (channel === "Gmail") {
      onUpdateSettings({
        gmailTemplateMode: "Write Your Own",
        gmailTemplateMessage: `${settings.gmailTemplateMessage} ${token}`,
      });
    } else {
      onUpdateSettings({
        linkedinTemplateMode: "Write Your Own",
        linkedinTemplateMessage: `${settings.linkedinTemplateMessage} ${token}`,
      });
    }
  };

  return (
    <section className="configure-module">
      <div className="configure-heading">
        <div>
          <p className="eyebrow">{isSales ? "Project sales automation" : "Job search preferences"}</p>
          <h2>Configure ({isSales ? "Project Sales" : "Job Search"})</h2>
          <p>Settings and templates are stored separately for each workspace mode.</p>
        </div>
      </div>

      <section className="gemini-connection-card">
        <div>
          <h3>Gemini AI connection</h3>
          <p>Powers URL extraction, fit scoring, resume parsing, and message rewriting.</p>
        </div>
        <button className="secondary-button" type="button" onClick={testGemini} disabled={geminiPending}>
          {geminiPending ? "Checking…" : "Test Gemini connection"}
        </button>
        {geminiMessage && <p className="gemini-connection-success" role="status"><CheckCircle2 size={15} />{geminiMessage}</p>}
        {geminiError && <p className="gemini-connection-error" role="alert">{geminiError}</p>}
      </section>

      <div className="configure-tabs" role="tablist">
        {(["Auto Reply", "Message Templates", "Connected Accounts", "Auto Run"] as const).map((t) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "active" : ""}
            key={t}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Auto Reply" ? (
        <form className="configure-panel" onSubmit={(e) => { e.preventDefault(); onSaveSettings("Auto-reply settings saved."); }}>
          <div className="configure-panel-heading">
            <div><h3>Auto Reply Topics</h3><p>Topics the agent may prepare replies for in {isSales ? "sales threads" : "recruiter threads"}.</p></div>
          </div>
          <label className="configure-check-row configure-primary-check">
            <input
              type="checkbox"
              checked={settings.autoReplyEnabled}
              onChange={(e) => onUpdateSettings({ autoReplyEnabled: e.target.checked })}
            />
            <span><strong>Enable auto-reply drafting</strong><small>Only applies once Gmail OAuth is connected.</small></span>
          </label>
          <div className="configure-setting-block">
            <label className="configure-field-label" htmlFor="auto-reply-delay">Reply delay (hours)</label>
            <select
              id="auto-reply-delay"
              value={settings.autoReplyDelayHours}
              onChange={(e) => onUpdateSettings({ autoReplyDelayHours: Number(e.target.value) })}
            >
              {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
                <option value={h} key={h}>After {h} {h === 1 ? "hour" : "hours"}</option>
              ))}
            </select>
          </div>
          <div className="configure-option-grid">
            {topics.map((topic) => (
              <label className="configure-check-row" key={topic}>
                <input
                  type="checkbox"
                  checked={settings.autoReplyTopics.includes(topic)}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...settings.autoReplyTopics, topic]
                      : settings.autoReplyTopics.filter((item) => item !== topic);
                    onUpdateSettings({ autoReplyTopics: next });
                  }}
                />
                <span>{topic}</span>
              </label>
            ))}
          </div>
          <button className="add-button configure-save-button" type="submit"><Save size={15} /> Save Auto-Reply Settings</button>
        </form>
      ) : tab === "Message Templates" ? (
        <section className="configure-panel">
          <div className="configure-panel-heading">
            <div><h3>Message Templates</h3><p>Customize outreach templates with mode-specific placeholders and Gemini rewriting.</p></div>
          </div>
          <div className="template-channel-tabs" role="tablist">
            {(["Gmail", "LinkedIn"] as const).map((ch) => (
              <button
                type="button"
                role="tab"
                aria-selected={channel === ch}
                className={channel === ch ? "active" : ""}
                key={ch}
                onClick={() => {
                  setChannel(ch);
                  setRewriteNotice("");
                }}
              >
                {ch} Template
              </button>
            ))}
          </div>

          <div className="variable-chip-bar">
            <span className="configure-helper-note">Insert variable:</span>
            {variables.map((v) => (
              <button type="button" className="variable-chip" key={v.token} onClick={() => insertToken(v.token)} title={v.label}>
                {v.token}
              </button>
            ))}
          </div>

          {channel === "Gmail" && (
            <label className="configure-template-subject">
              Email Subject
              <input
                value={settings.gmailTemplateSubject}
                onChange={(e) => onUpdateSettings({ gmailTemplateSubject: e.target.value, gmailTemplateMode: "Write Your Own" })}
              />
            </label>
          )}

          <div className="configure-editor-section">
            <div className="configure-editor-toolbar">
              <button type="button" className={viewMode === "Rich Text" ? "selected" : ""} onClick={() => setViewMode("Rich Text")}>Rich Text</button>
              <button type="button" className={viewMode === "View HTML" ? "selected" : ""} onClick={() => setViewMode("View HTML")}>View HTML</button>
              <button type="button" className="rewrite-button" disabled={rewritePending} onClick={rewriteTemplate}>
                <Sparkles size={14} /> {rewritePending ? "Rewriting…" : "Rewrite with Gemini"}
              </button>
            </div>
            {viewMode === "Rich Text" ? (
              <RichTextEditor
                value={channel === "Gmail" ? settings.gmailTemplateMessage : settings.linkedinTemplateMessage}
                onChange={(value) =>
                  onUpdateSettings(
                    channel === "Gmail"
                      ? { gmailTemplateMessage: value, gmailTemplateMode: "Write Your Own" }
                      : { linkedinTemplateMessage: value, linkedinTemplateMode: "Write Your Own" },
                  )
                }
              />
            ) : (
              <pre className="configure-html-view">
                {channel === "Gmail" ? settings.gmailTemplateMessage : settings.linkedinTemplateMessage}
              </pre>
            )}
            {rewriteNotice && <p className="configure-inline-note" role="status">{rewriteNotice}</p>}
          </div>

          <button className="add-button configure-save-button" type="button" onClick={() => onSaveSettings(`${channel} template saved.`)}>
            <Save size={15} /> Save Template
          </button>
        </section>
      ) : tab === "Connected Accounts" ? (
        <form className="configure-panel" onSubmit={(e) => { e.preventDefault(); onSaveSettings("Channel preferences saved."); }}>
          <div className="configure-panel-heading">
            <div><h3>Connected Accounts</h3><p>Manage Gmail and LinkedIn preferences.</p></div>
          </div>
          <div className="connected-account-grid">
            <article className="connected-account-card">
              <div className="connected-account-heading">
                <div className="connected-account-icon gmail"><Mail size={18} /></div>
                <div>
                  <h4>Gmail</h4>
                  <span className={`account-status ${gmailStatus?.connected ? "connected" : "disconnected"}`}>
                    <i /> {gmailStatus?.connected ? `Connected: ${gmailStatus.accountEmail}` : gmailStatus?.oauthConfigured ? "Ready to connect" : "Env vars not set"}
                  </span>
                </div>
              </div>
              <p className="connected-account-detail">
                {gmailStatus?.oauthConfigured
                  ? "Google OAuth environment variables are configured."
                  : "Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and TOKEN_ENCRYPTION_KEY in .env.local for direct sending. Email drafts & mailto links work without OAuth."}
              </p>
              <label className="configure-toggle-row">
                <span><strong>Enable Gmail outreach</strong></span>
                <input type="checkbox" role="switch" checked={settings.gmailOutreachEnabled} onChange={(e) => onUpdateSettings({ gmailOutreachEnabled: e.target.checked })} />
              </label>
              <label className="configure-toggle-row">
                <span><strong>Enable Gmail follow-ups</strong></span>
                <input type="checkbox" role="switch" checked={settings.gmailFollowUpsEnabled} onChange={(e) => onUpdateSettings({ gmailFollowUpsEnabled: e.target.checked })} />
              </label>
            </article>

            <article className="connected-account-card">
              <div className="connected-account-heading">
                <div className="connected-account-icon linkedin"><Users size={18} /></div>
                <div>
                  <h4>LinkedIn (User-assisted)</h4>
                  <span className="account-status disconnected"><i /> Extension + Manual Send</span>
                </div>
              </div>
              <p className="connected-account-detail">
                Uses the local Chrome extension to read pages you can view. Outreach messages are copied and sent by you on LinkedIn.
              </p>
              <label className="configure-toggle-row">
                <span><strong>Enable LinkedIn drafts</strong></span>
                <input type="checkbox" role="switch" checked={settings.linkedinOutreachEnabled} onChange={(e) => onUpdateSettings({ linkedinOutreachEnabled: e.target.checked })} />
              </label>
              <label className="configure-toggle-row">
                <span><strong>Include LinkedIn follow-ups</strong></span>
                <input type="checkbox" role="switch" checked={settings.linkedinFollowUpsEnabled} onChange={(e) => onUpdateSettings({ linkedinFollowUpsEnabled: e.target.checked })} />
              </label>
            </article>
          </div>
          <button className="add-button configure-save-button" type="submit"><Save size={15} /> Save Account Settings</button>
        </form>
      ) : (
        <form className="configure-panel" onSubmit={(e) => { e.preventDefault(); onSaveSettings("Sequence & run settings saved."); }}>
          <div className="configure-panel-heading">
            <div><h3>Sequences & Outreach Mode</h3><p>Control default follow-up steps and approval mode.</p></div>
          </div>
          <div className="job-review-fields">
            <label>
              Default follow-up steps (1–5)
              <select
                value={settings.maxFollowUps}
                onChange={(e) => onUpdateSettings({ maxFollowUps: Number(e.target.value) })}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option value={n} key={n}>{n} {n === 1 ? "follow-up" : "follow-ups"}</option>
                ))}
              </select>
            </label>
            <label>
              Days between follow-ups
              <select
                value={settings.followUpGapDays}
                onChange={(e) => onUpdateSettings({ followUpGapDays: Number(e.target.value) })}
              >
                {[2, 3, 4, 5, 7, 10].map((d) => (
                  <option value={d} key={d}>Every {d} days</option>
                ))}
              </select>
            </label>
          </div>
          <div className="outreach-mode-cards">
            {(["Manual", "Auto"] as const).map((m) => (
              <label className={`outreach-mode-card ${settings.outreachMode === m ? "selected" : ""}`} key={m}>
                <input
                  type="radio"
                  name="outreach-mode"
                  checked={settings.outreachMode === m}
                  onChange={() => onUpdateSettings({ outreachMode: m })}
                />
                <span>
                  <strong>{m} Review Mode</strong>
                  <small>{m === "Manual" ? "Review and approve every draft before sending." : "Prepare full sequences using saved templates automatically."}</small>
                </span>
              </label>
            ))}
          </div>
          <button className="add-button configure-save-button" type="submit"><Save size={15} /> Save Sequence Settings</button>
        </form>
      )}

      {saveMessage && <p className="configure-feedback" role="status"><CheckCircle2 size={16} />{saveMessage}</p>}
      {saveError && <p className="configure-error" role="alert">{saveError}</p>}
    </section>
  );
}
