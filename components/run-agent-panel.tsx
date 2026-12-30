"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UserPlus,
} from "lucide-react";
import type {
  AgentContact,
  AgentOutreach,
  AppMode,
  ConfigureSettings,
  OpportunityAnalysis,
  OpportunityPlatform,
  PersonaType,
  SalesProfile,
  StoredAgentRun,
  UserProfile,
} from "@/lib/types";
import { PERSONA_LABELS, PLATFORMS_BY_MODE } from "@/lib/types";
import { OutreachPanel } from "./outreach-panel";

export function RunAgentPanel({
  mode,
  selectedPlatform,
  onSelectPlatform,
  url,
  onUrlChange,
  description,
  onDescriptionChange,
  pending,
  error,
  status,
  analysis,
  onAnalysisChange,
  executionId,
  reviewConfirmed,
  contacts,
  onContactsChange,
  outreachItems,
  onOutreachChange,
  linkedinSearchUrl,
  storedRuns,
  runsLoading,
  runsError,
  jobProfile,
  salesProfile,
  settings,
  onRunSubmit,
  onConfirmAndDiscover,
  onRefreshContacts,
  onResumeRun,
  onTrackInPipeline,
}: {
  mode: AppMode;
  selectedPlatform: OpportunityPlatform;
  onSelectPlatform: (platform: OpportunityPlatform) => void;
  url: string;
  onUrlChange: (url: string) => void;
  description: string;
  onDescriptionChange: (desc: string) => void;
  pending: boolean;
  error: string;
  status: string;
  analysis: OpportunityAnalysis | null;
  onAnalysisChange: (next: OpportunityAnalysis | null) => void;
  executionId: string | null;
  reviewConfirmed: boolean;
  contacts: AgentContact[];
  onContactsChange: (contacts: AgentContact[]) => void;
  outreachItems: AgentOutreach[];
  onOutreachChange: (items: AgentOutreach[]) => void;
  linkedinSearchUrl: string | null;
  storedRuns: StoredAgentRun[];
  runsLoading: boolean;
  runsError: string;
  jobProfile: UserProfile;
  salesProfile: SalesProfile;
  settings: ConfigureSettings;
  onRunSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onConfirmAndDiscover: (domainOverride?: string) => Promise<void>;
  onRefreshContacts: (domainOverride?: string) => Promise<void>;
  onResumeRun: (run: StoredAgentRun) => Promise<void>;
  onTrackInPipeline: (analysis: OpportunityAnalysis, executionId: string, sourceUrl: string) => void;
}) {
  const isSales = mode === "project_sales";
  const platforms = PLATFORMS_BY_MODE[mode];
  const [activeContactId, setActiveContactId] = useState<string | null>(null);
  const [showManualContact, setShowManualContact] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualLinkedin, setManualLinkedin] = useState("");
  const [manualPersona, setManualPersona] = useState<PersonaType>(isSales ? "founder" : "recruiter");
  const [manualError, setManualError] = useState("");
  const [manualSaving, setManualSaving] = useState(false);

  const updateField = <K extends keyof OpportunityAnalysis>(field: K, value: OpportunityAnalysis[K]) => {
    if (!analysis) return;
    onAnalysisChange({ ...analysis, [field]: value });
  };

  const handleAddManualContact = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!executionId || !manualName.trim()) return;
    setManualSaving(true);
    setManualError("");
    try {
      const response = await fetch(`/api/agent/runs/${encodeURIComponent(executionId)}/contacts`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: manualName.trim(),
          email: manualEmail.trim() || null,
          jobTitle: manualTitle.trim() || null,
          linkedinUrl: manualLinkedin.trim() || null,
          personaType: manualPersona,
        }),
      });
      const result = (await response.json()) as { contact?: AgentContact; error?: string };
      if (!response.ok || !result.contact) {
        throw new Error(result.error || "Could not add contact.");
      }
      onContactsChange([result.contact, ...contacts]);
      setActiveContactId(result.contact.id);
      setManualName("");
      setManualEmail("");
      setManualTitle("");
      setManualLinkedin("");
      setShowManualContact(false);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : "Could not add contact.");
    } finally {
      setManualSaving(false);
    }
  };

  const personaOptions: PersonaType[] = isSales
    ? ["founder", "executive", "technical_buyer", "marketing_buyer", "procurement", "other"]
    : ["recruiter", "hiring_manager", "team_peer", "other"];

  return (
    <div className="external-agent-section">
      <div className="jobs-subsection-heading">
        <div>
          <h3>{isSales ? "Run Agent on a Project Lead / RFP" : "Run Agent on an external job"}</h3>
          <p>
            {isSales
              ? "Paste a prospect URL, Upwork brief, RFP, or LinkedIn post to extract scope, ICP fit, and buyer contacts."
              : "Choose a platform, paste a job URL, and review extracted details, fit score, and referral contacts."}
          </p>
        </div>
      </div>

      <div className="platform-tabs" role="tablist" aria-label="Source platform">
        {platforms.map((platform) => (
          <button
            type="button"
            role="tab"
            aria-selected={selectedPlatform === platform}
            className={selectedPlatform === platform ? "active" : ""}
            key={platform}
            onClick={() => onSelectPlatform(platform)}
            disabled={pending}
          >
            {platform}
          </button>
        ))}
      </div>

      <form className="external-agent-form" onSubmit={onRunSubmit}>
        <label htmlFor="external-job-url">
          Paste {selectedPlatform} URL
        </label>
        <div className="external-agent-input-row">
          <input
            id="external-job-url"
            type="url"
            required
            disabled={pending}
            value={url}
            onChange={(event) => onUrlChange(event.target.value)}
            placeholder={
              selectedPlatform === "LinkedIn"
                ? isSales
                  ? "https://www.linkedin.com/company/... or post URL"
                  : "https://www.linkedin.com/jobs/view/..."
                : selectedPlatform === "Upwork"
                  ? "https://www.upwork.com/jobs/..."
                  : "https://..."
            }
          />
          <button type="submit" className="add-button" disabled={pending}>
            <Sparkles size={16} /> {pending ? "Analyzing…" : "Run Agent"}
          </button>
        </div>

        <label className="external-job-description-label" htmlFor="external-job-description">
          {isSales ? "Lead / RFP / brief details" : "Job description"}{" "}
          <span>(optional; leave blank for the Chrome extension on LinkedIn or public page fetching)</span>
        </label>
        <textarea
          id="external-job-description"
          maxLength={12000}
          disabled={pending}
          value={description}
          onChange={(event) => onDescriptionChange(event.target.value)}
          placeholder={
            isSales
              ? "Paste the RFP, Upwork scope, LinkedIn post, or client requirements here if the URL requires sign-in."
              : "Paste the job description here if the link does not expose the posting."
          }
        />

        {error && <p className="agent-error light-error" role="alert">{error}</p>}
        {status && (
          <div className="external-agent-status" role="status">
            <span className="agent-status-dot" />
            <div>
              <strong>
                {pending
                  ? reviewConfirmed
                    ? "Discovering contacts"
                    : "Gemini is analyzing"
                  : contacts.length
                    ? "Ready for outreach"
                    : reviewConfirmed
                      ? "Confirmed & ready"
                      : "Analysis complete — review below"}
              </strong>
              <span>{status}</span>
              <div className="external-agent-progress">
                <span className="complete">URL validated</span>
                <span className={analysis ? "complete" : ""}>Extracted & scored</span>
                <span className={reviewConfirmed ? "complete" : ""}>Confirmed</span>
                <span className={contacts.length ? "complete" : ""}>Contacts ({contacts.length})</span>
                <span className={outreachItems.length ? "complete" : ""}>Outreach ({outreachItems.length})</span>
              </div>
            </div>
          </div>
        )}

        {analysis && (
          <section className="job-analysis-result" aria-label="AI extracted details">
            <div className="job-analysis-heading">
              <div>
                <span>{isSales ? "Review lead qualification" : "Review extracted job details"}</span>
                <h4>{analysis.title ?? "Title needs confirmation"}</h4>
              </div>
              {typeof analysis.fitScore === "number" ? (
                <span className="match-score">
                  {analysis.fitScore}% {isSales ? "ICP fit" : "Profile fit"}
                </span>
              ) : (
                <CheckCircle2 size={18} />
              )}
            </div>

            {analysis.fitNotes && (
              <p className="fit-rationale-banner">
                <strong>AI Fit Notes:</strong> {analysis.fitNotes}
              </p>
            )}

            <div className="job-review-fields">
              <label>
                {isSales ? "Project / lead title" : "Job title"}
                <input
                  value={analysis.title ?? ""}
                  onChange={(e) => updateField("title", e.target.value)}
                  maxLength={200}
                />
              </label>
              <label>
                {isSales ? "Prospect company" : "Company"}
                <input
                  value={analysis.company ?? ""}
                  onChange={(e) => updateField("company", e.target.value)}
                  maxLength={200}
                />
              </label>
              <label>
                Company domain (for Hunter accuracy)
                <input
                  value={analysis.companyDomain ?? ""}
                  onChange={(e) => updateField("companyDomain", e.target.value)}
                  placeholder="e.g. stripe.com"
                  maxLength={120}
                />
              </label>
              <label>
                Location
                <input
                  value={analysis.location ?? ""}
                  onChange={(e) => updateField("location", e.target.value)}
                  maxLength={200}
                />
              </label>

              {isSales ? (
                <>
                  <label>
                    Estimated budget
                    <input
                      value={analysis.estimatedBudget ?? ""}
                      onChange={(e) => updateField("estimatedBudget", e.target.value)}
                      placeholder="e.g. $15k–$30k"
                      maxLength={120}
                    />
                  </label>
                  <label>
                    Deal value ({salesProfile.currency})
                    <input
                      type="number"
                      min="0"
                      value={analysis.dealValue ?? ""}
                      onChange={(e) =>
                        updateField("dealValue", e.target.value ? Number(e.target.value) : null)
                      }
                      placeholder="e.g. 20000"
                    />
                  </label>
                  <label>
                    Timeline
                    <input
                      value={analysis.timeline ?? ""}
                      onChange={(e) => updateField("timeline", e.target.value)}
                      placeholder="e.g. 8–10 weeks"
                      maxLength={160}
                    />
                  </label>
                  <label>
                    Capabilities / tech stack
                    <input
                      value={analysis.requiredSkills.join(", ")}
                      onChange={(e) =>
                        updateField(
                          "requiredSkills",
                          e.target.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20),
                        )
                      }
                    />
                  </label>
                  <label className="job-review-wide">
                    Project scope
                    <textarea
                      rows={3}
                      value={analysis.projectScope ?? ""}
                      onChange={(e) => updateField("projectScope", e.target.value)}
                    />
                  </label>
                  <label className="job-review-wide">
                    Pain points (one per line)
                    <textarea
                      rows={2}
                      value={analysis.painPoints.join("\n")}
                      onChange={(e) =>
                        updateField(
                          "painPoints",
                          e.target.value.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 10),
                        )
                      }
                    />
                  </label>
                  <label className="job-review-wide">
                    Buying signals (one per line)
                    <textarea
                      rows={2}
                      value={analysis.buyingSignals.join("\n")}
                      onChange={(e) =>
                        updateField(
                          "buyingSignals",
                          e.target.value.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 10),
                        )
                      }
                    />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Employment type
                    <input
                      value={analysis.employmentType ?? ""}
                      onChange={(e) => updateField("employmentType", e.target.value)}
                    />
                  </label>
                  <label>
                    Experience
                    <input
                      value={analysis.experience ?? ""}
                      onChange={(e) => updateField("experience", e.target.value)}
                    />
                  </label>
                  <label className="job-review-wide">
                    Required skills (comma separated)
                    <input
                      value={analysis.requiredSkills.join(", ")}
                      onChange={(e) =>
                        updateField(
                          "requiredSkills",
                          e.target.value.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20),
                        )
                      }
                    />
                  </label>
                </>
              )}

              <label className="job-review-wide">
                Full source text / description
                <textarea
                  value={analysis.description}
                  onChange={(e) => updateField("description", e.target.value)}
                  maxLength={12000}
                  rows={5}
                />
              </label>
            </div>

            {analysis.summary && <p className="job-analysis-summary">{analysis.summary}</p>}

            <div className="review-action-bar">
              <button
                type="button"
                className="add-button"
                disabled={pending || !executionId}
                onClick={() => onConfirmAndDiscover(analysis.companyDomain ?? undefined)}
              >
                {pending
                  ? reviewConfirmed
                    ? "Finding contacts…"
                    : "Saving review…"
                  : reviewConfirmed
                    ? "Save edits & find contacts"
                    : isSales
                      ? "Confirm lead & find decision makers"
                      : "Confirm details & find contacts"}
              </button>
              {executionId && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => onTrackInPipeline(analysis, executionId, url)}
                >
                  <Plus size={14} /> Add to {isSales ? "Sales Pipeline" : "My Activity"}
                </button>
              )}
              {linkedinSearchUrl && (
                <a
                  className="secondary-button link-btn"
                  href={linkedinSearchUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={14} /> Search LinkedIn People
                </a>
              )}
            </div>

            {executionId && (reviewConfirmed || contacts.length > 0) && (
              <section className="agent-contact-results" aria-label="Contacts & outreach">
                <div className="jobs-subsection-heading">
                  <div>
                    <h3>{isSales ? "Decision makers & buyers" : "Referral & hiring contacts"}</h3>
                    <p>
                      {isSales
                        ? "Scored by buyer authority (Founder, CTO, VP, Growth)."
                        : "Scored by role match, recruiter/HM signal, and email verification."}
                    </p>
                  </div>
                  <div className="contact-header-actions">
                    <button
                      type="button"
                      className="secondary-button compact-btn"
                      onClick={() => onRefreshContacts(analysis.companyDomain ?? undefined)}
                      disabled={pending}
                    >
                      <RefreshCw size={13} /> Refresh Hunter
                    </button>
                    <button
                      type="button"
                      className="secondary-button compact-btn"
                      onClick={() => setShowManualContact((v) => !v)}
                    >
                      <UserPlus size={13} /> Add manual contact
                    </button>
                  </div>
                </div>

                {showManualContact && (
                  <div className="manual-contact-form">
                    <div className="job-review-fields">
                      <label>
                        Full name *
                        <input value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="Jane Doe" />
                      </label>
                      <label>
                        Role / title
                        <input value={manualTitle} onChange={(e) => setManualTitle(e.target.value)} placeholder={isSales ? "VP Product" : "Tech Recruiter"} />
                      </label>
                      <label>
                        Work email (optional)
                        <input type="email" value={manualEmail} onChange={(e) => setManualEmail(e.target.value)} placeholder="jane@company.com" />
                      </label>
                      <label>
                        Persona
                        <select value={manualPersona} onChange={(e) => setManualPersona(e.target.value as PersonaType)}>
                          {personaOptions.map((p) => (
                            <option key={p} value={p}>{PERSONA_LABELS[p]}</option>
                          ))}
                        </select>
                      </label>
                      <label className="job-review-wide">
                        LinkedIn profile URL (optional)
                        <input value={manualLinkedin} onChange={(e) => setManualLinkedin(e.target.value)} placeholder="https://www.linkedin.com/in/..." />
                      </label>
                    </div>
                    {manualError && <p className="agent-error light-error">{manualError}</p>}
                    <div className="contact-header-actions">
                      <button type="button" className="add-button compact-btn" disabled={manualSaving || !manualName.trim()} onClick={handleAddManualContact}>
                        {manualSaving ? "Saving…" : "Save Contact"}
                      </button>
                      <button type="button" className="secondary-button compact-btn" onClick={() => setShowManualContact(false)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {contacts.map((contact) => {
                  const isOpen = activeContactId === contact.id;
                  const contactOutreachCount = outreachItems.filter((o) => o.contact_id === contact.id).length;
                  return (
                    <article className="agent-contact-card" key={contact.id}>
                      <div className="agent-contact-heading">
                        <div>
                          <strong>
                            {contact.full_name}{" "}
                            <span className="persona-badge">
                              {PERSONA_LABELS[contact.persona_type ?? "other"]}
                            </span>
                          </strong>
                          <span>
                            {[contact.job_title, contact.department, contact.seniority].filter(Boolean).join(" · ") || "Employee"}
                          </span>
                        </div>
                        <span className="agent-contact-score">Score {contact.relevance_score}/100</span>
                      </div>
                      <p>
                        <span>{contact.email || "No email"}</span>
                        <span className={contact.email_status === "valid" || contact.email_status === "manual" ? "agent-contact-verified" : "agent-contact-unverified"}>
                          {contact.email_status === "valid" ? "Verified" : contact.email_status === "manual" ? "Manual" : contact.email_status}
                        </span>
                        {contact.email && <span>Confidence {contact.email_confidence}%</span>}
                        <span>via {contact.provider}</span>
                      </p>
                      <div className="agent-contact-actions">
                        {contact.linkedin_url && (
                          <a href={contact.linkedin_url} target="_blank" rel="noreferrer">
                            LinkedIn <ArrowUpRight size={12} />
                          </a>
                        )}
                        <button
                          type="button"
                          className="text-button inline-link-btn"
                          onClick={() => setActiveContactId(isOpen ? null : contact.id)}
                        >
                          {isOpen ? "Hide outreach sequence" : `Open outreach sequence (${contactOutreachCount})`}
                        </button>
                      </div>
                      {isOpen && (
                        <OutreachPanel
                          executionId={executionId}
                          mode={mode}
                          contact={contact}
                          analysis={analysis}
                          jobProfile={jobProfile}
                          salesProfile={salesProfile}
                          settings={settings}
                          outreachItems={outreachItems}
                          onOutreachChange={onOutreachChange}
                        />
                      )}
                    </article>
                  );
                })}
                {!contacts.length && (
                  <p className="job-review-note">
                    No contacts yet. Click <strong>Refresh Hunter</strong>, search LinkedIn People, or add a contact manually.
                  </p>
                )}
              </section>
            )}
          </section>
        )}

        <section className="agent-history" aria-labelledby="agent-history-heading">
          <div className="jobs-subsection-heading">
            <div>
              <h3 id="agent-history-heading">
                Saved {isSales ? "lead" : "agent"} runs
              </h3>
              <p>Click any run to resume review, contacts, or outreach sequences.</p>
            </div>
          </div>
          {runsLoading ? (
            <p role="status">Loading saved runs…</p>
          ) : runsError ? (
            <p role="alert" className="agent-error light-error">{runsError}</p>
          ) : storedRuns.length ? (
            <div className="agent-history-list">
              {storedRuns.map((run) => (
                <article className="agent-history-row" key={run.id}>
                  <div>
                    <strong>
                      {run.job?.title || "Details pending"}
                      {typeof run.job?.fit_score === "number" ? ` · ${run.job.fit_score}% fit` : ""}
                    </strong>
                    <span>
                      {run.job?.company || run.source_platform} · {new Date(run.started_at).toLocaleString()} · {run.contacts_count ?? 0} contacts · {run.outreach_count ?? 0} drafts
                    </span>
                    <a href={run.submitted_url} target="_blank" rel="noreferrer">View source link</a>
                    {run.error_message && <small role="alert">{run.error_message}</small>}
                    <ul className="agent-stage-list">
                      {run.stages.map((stage) => (
                        <li key={stage.stage_key}>
                          <span>{stage.stage_key.replace(/_/g, " ")}</span>
                          <strong>{stage.status.replace(/_/g, " ")}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <span className={`agent-run-status status-${run.status}`}>
                    {run.status.replace(/_/g, " ")}
                  </span>
                  {run.job && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => onResumeRun(run)}
                    >
                      {run.status === "reviewed" ? "Open contacts" : "Resume review"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="jobs-empty-state">
              <Search size={20} />
              <strong>No saved {isSales ? "lead" : "agent"} runs yet</strong>
              <span>Analyze a URL above to start your first execution.</span>
            </div>
          )}
        </section>
      </form>
    </div>
  );
}
