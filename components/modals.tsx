"use client";

import { useState } from "react";
import { Send, Sparkles, X } from "lucide-react";
import {
  PLATFORMS_BY_MODE,
  type AppMode,
  type Opportunity,
  type OpportunityPlatform,
} from "@/lib/types";

export function AddOpportunityModal({
  mode,
  onClose,
  onSubmit,
}: {
  mode: AppMode;
  onClose: () => void;
  onSubmit: (item: Omit<Opportunity, "id" | "logo" | "postedAt" | "status" | "score">) => void;
}) {
  const isSales = mode === "project_sales";
  const platforms = PLATFORMS_BY_MODE[mode];

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") || "").trim();
    const company = String(form.get("company") || "").trim();
    if (!title || !company) return;

    const dealValRaw = Number(form.get("dealValue"));
    onSubmit({
      mode,
      title,
      company,
      companyDomain: String(form.get("companyDomain") || "").trim() || undefined,
      location: String(form.get("location") || "Remote").trim(),
      experience: String(form.get("experience") || "Not specified").trim(),
      employmentType: String(form.get("employmentType") || (isSales ? "Fixed-price" : "Full-time")),
      description: String(form.get("description") || "").trim(),
      requiredSkills: String(form.get("requiredSkills") || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      jobUrl: String(form.get("jobUrl") || "").trim(),
      platform: (String(form.get("platform") || platforms[0]) as OpportunityPlatform),
      estimatedBudget: isSales ? String(form.get("estimatedBudget") || "").trim() || undefined : undefined,
      dealValue: isSales && Number.isFinite(dealValRaw) && dealValRaw > 0 ? dealValRaw : null,
      timeline: isSales ? String(form.get("timeline") || "").trim() || undefined : undefined,
    });
  };

  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div className="modal job-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">{isSales ? "New project lead" : "New opportunity"}</p>
            <h2>{isSales ? "Add a lead" : "Add a job"}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose}><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit}>
          <label>{isSales ? "Project / lead title" : "Job title"}<input name="title" placeholder={isSales ? "e.g. SaaS Dashboard Redesign" : "e.g. Senior Product Designer"} required /></label>
          <div className="job-modal-fields">
            <label>Company<input name="company" placeholder="e.g. Acme" required /></label>
            <label>Company domain<input name="companyDomain" placeholder="e.g. acme.com" /></label>
          </div>
          <div className="job-modal-fields">
            <label>Location<input name="location" placeholder="e.g. Remote" defaultValue="Remote" /></label>
            <label>Source platform
              <select name="platform" defaultValue={platforms[0]}>
                {platforms.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
          </div>
          {isSales ? (
            <div className="job-modal-fields">
              <label>Estimated budget<input name="estimatedBudget" placeholder="e.g. $15k–$25k" /></label>
              <label>Deal value (numeric)<input name="dealValue" type="number" min="0" placeholder="20000" /></label>
              <label>Timeline<input name="timeline" placeholder="e.g. 6–8 weeks" /></label>
              <label>Engagement type
                <select name="employmentType" defaultValue="Fixed-price">
                  <option>Fixed-price</option><option>Retainer</option><option>Time & Materials</option><option>Advisory</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="job-modal-fields">
              <label>Experience required<input name="experience" placeholder="e.g. 5+ years" /></label>
              <label>Employment type
                <select name="employmentType" defaultValue="Full-time">
                  <option>Full-time</option><option>Part-time</option><option>Contract</option><option>Internship</option>
                </select>
              </label>
            </div>
          )}
          <label>Source URL<input name="jobUrl" type="url" placeholder="https://..." /></label>
          <label>{isSales ? "Scope / notes" : "Job description"}<textarea name="description" rows={4} required /></label>
          <label>{isSales ? "Tech / capabilities" : "Required skills"}<input name="requiredSkills" placeholder="Comma-separated" /></label>
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button type="submit" className="add-button">{isSales ? "Save lead" : "Add job"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function QuickOutreachModal({
  mode,
  opportunity,
  initialSubject,
  initialBody,
  onClose,
  onSent,
}: {
  mode: AppMode;
  opportunity: Opportunity;
  initialSubject: string;
  initialBody: string;
  onClose: () => void;
  onSent: (recipient: string, subject: string, body: string, markSent: boolean) => void;
}) {
  const isSales = mode === "project_sales";
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState(initialBody);
  const [aiPending, setAiPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [openedMail, setOpenedMail] = useState(false);

  const handleAiRewrite = async (action: "rewrite" | "cover_letter" | "proposal_outline") => {
    setAiPending(true);
    setFeedback("");
    try {
      const res = await fetch("/api/ai/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          action,
          channel: "email",
          draft: body,
          context: `Title: ${opportunity.title}. Company: ${opportunity.company}. Details: ${opportunity.description.slice(0, 1200)}`,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) throw new Error(data.error || "AI rewrite failed.");
      setBody(data.text);
      setFeedback("Updated with Gemini.");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Could not rewrite.");
    } finally {
      setAiPending(false);
    }
  };

  const handleOpenMail = (event: React.FormEvent) => {
    event.preventDefault();
    const mailtoUrl = `mailto:${encodeURIComponent(recipient.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoUrl;
    setOpenedMail(true);
    setFeedback("Email app opened. Review and send it, then click 'Mark as sent' below.");
    onSent(recipient.trim(), subject, body, false);
  };

  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div className="modal referral-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">{isSales ? "Quick Pitch" : "HAPPY Referral"} · {opportunity.company}</p>
            <h2>{isSales ? "Pitch this lead" : "Request a referral"}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="referral-job-context">{opportunity.title} · {opportunity.location}</p>
        <form className="referral-email-form" onSubmit={handleOpenMail}>
          <label>Recipient email<input type="email" required value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder={isSales ? "founder@company.com" : "referrer@company.com"} /></label>
          <label>Subject<input required value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
          <label>Message<textarea required rows={9} value={body} onChange={(e) => setBody(e.target.value)} /></label>
          <div className="outreach-ai-toolbar">
            <button type="button" className="secondary-button compact-btn" disabled={aiPending} onClick={() => handleAiRewrite("rewrite")}>
              <Sparkles size={13} /> {aiPending ? "Working…" : "AI Rewrite"}
            </button>
            <button type="button" className="secondary-button compact-btn" disabled={aiPending} onClick={() => handleAiRewrite(isSales ? "proposal_outline" : "cover_letter")}>
              {isSales ? "Generate Proposal Outline" : "Generate Cover Letter"}
            </button>
          </div>
          {feedback && <p className="referral-feedback" role="status">{feedback}</p>}
          {openedMail && (
            <button
              type="button"
              className="mark-sent-button"
              onClick={() => {
                onSent(recipient.trim(), subject, body, true);
                onClose();
              }}
            >
              I sent the email — mark sent in pipeline
            </button>
          )}
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
            <button type="submit" className="add-button"><Send size={15} /> Open email to send</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <p className="eyebrow">Guide & setup</p>
            <h2>Using Happpy Dual-Mode Agent</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="help-modal-body">
          <p><strong>Switch modes anytime</strong> from the top of the sidebar: <em>Job Search</em> for applications/referrals or <em>Project Sales</em> for B2B leads, RFPs, and client outreach.</p>
          <ul>
            <li><strong>Supabase migration:</strong> Run <code>supabase/migrations/20261230000000_dual_mode_enhancements.sql</code> to persist profiles, settings, saved opportunities, pipeline boards, and multi-step outreach.</li>
            <li><strong>Gemini AI:</strong> Powers URL extraction, fit scoring, resume autofill, message rewriting, cover letters, proposals, and 3-step follow-up sequences.</li>
            <li><strong>Hunter & LinkedIn fallback:</strong> Supply a company domain during review for the best Hunter email hit rate, or use the LinkedIn People search link and add contacts manually.</li>
            <li><strong>Chrome extension:</strong> Reload <code>browser-extension/</code> to capture LinkedIn jobs, LinkedIn company/post leads, Indeed, Naukri, and Upwork pages directly into Happpy.</li>
          </ul>
        </div>
        <div className="modal-actions">
          <button type="button" className="add-button" onClick={onClose}>Got it</button>
        </div>
      </div>
    </div>
  );
}
