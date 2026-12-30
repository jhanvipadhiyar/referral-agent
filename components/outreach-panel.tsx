"use client";

import { useState } from "react";
import { Check, Copy, Mail, Send, Sparkles } from "lucide-react";
import type {
  AgentContact,
  AgentOutreach,
  AppMode,
  ConfigureSettings,
  OpportunityAnalysis,
  OutreachChannel,
  OutreachStatus,
  SalesProfile,
  UserProfile,
} from "@/lib/types";
import { fillTemplate, templateAsText } from "@/lib/template-and-scoring";

export function OutreachPanel({
  executionId,
  mode,
  contact,
  analysis,
  jobProfile,
  salesProfile,
  settings,
  outreachItems,
  onOutreachChange,
}: {
  executionId: string;
  mode: AppMode;
  contact: AgentContact;
  analysis: OpportunityAnalysis;
  jobProfile: UserProfile;
  salesProfile: SalesProfile;
  settings: ConfigureSettings;
  outreachItems: AgentOutreach[];
  onOutreachChange: (items: AgentOutreach[]) => void;
}) {
  const isSales = mode === "project_sales";
  const [channel, setChannel] = useState<OutreachChannel>(contact.email ? "email" : "linkedin");
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [aiPending, setAiPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const existing = outreachItems.find(
    (item) => item.contact_id === contact.id && item.channel === channel && item.follow_up_count === step,
  );

  const defaultSubject = fillTemplate(settings.gmailTemplateSubject, {
    mode,
    contactName: contact.full_name,
    opportunity: {
      title: analysis.title ?? "",
      company: analysis.company ?? "",
      location: analysis.location ?? "",
      estimatedBudget: analysis.estimatedBudget ?? undefined,
      painPoint: analysis.painPoints[0] ?? analysis.title ?? "",
    },
    jobProfile,
    salesProfile,
  });

  const defaultBody = templateAsText(
    fillTemplate(
      channel === "email" ? settings.gmailTemplateMessage : settings.linkedinTemplateMessage,
      {
        mode,
        contactName: contact.full_name,
        opportunity: {
          title: analysis.title ?? "",
          company: analysis.company ?? "",
          location: analysis.location ?? "",
          estimatedBudget: analysis.estimatedBudget ?? undefined,
          painPoint: analysis.painPoints[0] ?? analysis.title ?? "",
        },
        jobProfile,
        salesProfile,
      },
    ),
  );

  const [subject, setSubject] = useState(existing?.subject ?? defaultSubject);
  const [body, setBody] = useState(existing?.body ?? defaultBody);

  const switchChannelOrStep = (nextChannel: OutreachChannel, nextStep: number) => {
    setChannel(nextChannel);
    setStep(nextStep);
    setFeedback("");
    setError("");
    const match = outreachItems.find(
      (item) => item.contact_id === contact.id && item.channel === nextChannel && item.follow_up_count === nextStep,
    );
    if (match) {
      setSubject(match.subject ?? defaultSubject);
      setBody(match.body);
    } else if (nextStep === 0) {
      setSubject(defaultSubject);
      setBody(
        templateAsText(
          fillTemplate(
            nextChannel === "email" ? settings.gmailTemplateMessage : settings.linkedinTemplateMessage,
            {
              mode,
              contactName: contact.full_name,
              opportunity: {
                title: analysis.title ?? "",
                company: analysis.company ?? "",
                location: analysis.location ?? "",
                estimatedBudget: analysis.estimatedBudget ?? undefined,
                painPoint: analysis.painPoints[0] ?? analysis.title ?? "",
              },
              jobProfile,
              salesProfile,
            },
          ),
        ),
      );
    } else {
      const first = contact.full_name.split(/\s+/)[0] || "there";
      setSubject(`Re: ${defaultSubject}`);
      setBody(
        isSales
          ? `Hi ${first}, following up briefly on my note regarding ${analysis.company || "your project"}. Happy to send a 2-minute breakdown or relevant case study if timing is better next week.`
          : `Hi ${first}, just bumping my previous note about the ${analysis.title || "open"} role at ${analysis.company || "your team"}. Would really appreciate a quick pointer if you have a minute!`,
      );
    }
  };

  const contextSummary = isSales
    ? `Company: ${analysis.company}. Project: ${analysis.title}. Scope: ${analysis.projectScope || analysis.summary}. Pain points: ${analysis.painPoints.join("; ")}. Contact: ${contact.full_name} (${contact.job_title || "decision maker"}). Our services: ${salesProfile.services.join(", ")}. Case study: ${salesProfile.caseStudies[0]?.title || ""} ${salesProfile.caseStudies[0]?.url || ""} ${salesProfile.caseStudies[0]?.outcome || ""}. Booking link: ${salesProfile.bookingLink}.`
    : `Company: ${analysis.company}. Role: ${analysis.title}. Required skills: ${analysis.requiredSkills.join(", ")}. Summary: ${analysis.summary}. Contact: ${contact.full_name} (${contact.job_title || "employee"}). Candidate skills: ${jobProfile.skills.join(", ")}. Achievements: ${jobProfile.achievements}. Resume: ${jobProfile.resumeLink}.`;

  const saveOutreach = async (status: OutreachStatus) => {
    if (!body.trim()) {
      setError("Write a message before saving.");
      return;
    }
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch(`/api/agent/runs/${encodeURIComponent(executionId)}/outreach`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: contact.id,
          channel,
          followUpCount: step,
          sequenceLabel: step === 0 ? "Initial Outreach" : `Follow-up ${step}`,
          subject: channel === "email" ? subject : null,
          body,
          status,
        }),
      });
      const result = (await response.json()) as { outreach?: AgentOutreach; error?: string };
      if (!response.ok || !result.outreach) {
        throw new Error(result.error || "Could not save outreach.");
      }
      const next = [
        ...outreachItems.filter((item) => item.id !== result.outreach!.id),
        result.outreach,
      ];
      onOutreachChange(next);
      setFeedback(`Saved as "${status.replace(/_/g, " ")}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save outreach.");
    } finally {
      setSaving(false);
    }
  };

  const runAiAction = async (
    action: "rewrite" | "cover_letter" | "proposal_outline" | "follow_up_sequence",
  ) => {
    setAiPending(true);
    setError("");
    setFeedback("");
    try {
      const response = await fetch("/api/ai/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, action, channel, draft: body, context: contextSummary }),
      });
      const result = (await response.json()) as {
        text?: string;
        steps?: Array<{ step: number; label: string; subject?: string; body: string }>;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || "AI generation failed.");

      if (action === "follow_up_sequence" && Array.isArray(result.steps)) {
        const savedBatch: AgentOutreach[] = [];
        for (const seqStep of result.steps.slice(0, 4)) {
          const r = await fetch(`/api/agent/runs/${encodeURIComponent(executionId)}/outreach`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contactId: contact.id,
              channel,
              followUpCount: Math.max(0, Math.min(5, seqStep.step)),
              sequenceLabel: seqStep.label || `Step ${seqStep.step + 1}`,
              subject: channel === "email" ? seqStep.subject || subject : null,
              body: seqStep.body,
              status: "draft",
            }),
          });
          const saved = (await r.json()) as { outreach?: AgentOutreach };
          if (r.ok && saved.outreach) savedBatch.push(saved.outreach);
        }
        if (savedBatch.length) {
          const merged = [
            ...outreachItems.filter((item) => !savedBatch.some((s) => s.id === item.id)),
            ...savedBatch,
          ];
          onOutreachChange(merged);
          const first = savedBatch.find((s) => s.follow_up_count === 0) ?? savedBatch[0];
          setStep(first.follow_up_count);
          if (first.subject) setSubject(first.subject);
          setBody(first.body);
          setFeedback(`Generated and saved ${savedBatch.length}-step sequence.`);
        }
      } else if (result.text) {
        setBody(result.text);
        setFeedback(
          action === "cover_letter"
            ? "Generated tailored cover letter."
            : action === "proposal_outline"
              ? "Generated proposal outline."
              : "Rewrote message with Gemini.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI generation failed.");
    } finally {
      setAiPending(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(channel === "email" ? `Subject: ${subject}\n\n${body}` : body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard copy failed. Copy manually from the box.");
    }
  };

  const openMailto = () => {
    if (!contact.email) {
      setError("No email address available for this contact.");
      return;
    }
    window.location.href = `mailto:${encodeURIComponent(contact.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    void saveOutreach("prepared");
  };

  const maxSteps = Math.max(2, Math.min(5, settings.maxFollowUps || 3));

  return (
    <div className="outreach-sequence-box">
      <div className="outreach-seq-top">
        <div className="segmented">
          <button
            type="button"
            className={channel === "email" ? "selected" : ""}
            onClick={() => switchChannelOrStep("email", step)}
          >
            <Mail size={12} /> Email
          </button>
          <button
            type="button"
            className={channel === "linkedin" ? "selected" : ""}
            onClick={() => switchChannelOrStep("linkedin", step)}
          >
            LinkedIn
          </button>
        </div>

        <div className="sequence-step-pills" role="tablist" aria-label="Sequence steps">
          {Array.from({ length: maxSteps + 1 }, (_, index) => {
            const savedForStep = outreachItems.find(
              (item) => item.contact_id === contact.id && item.channel === channel && item.follow_up_count === index,
            );
            return (
              <button
                type="button"
                role="tab"
                aria-selected={step === index}
                key={index}
                className={`step-pill ${step === index ? "active" : ""} ${savedForStep ? "saved" : ""}`}
                onClick={() => switchChannelOrStep(channel, index)}
              >
                {index === 0 ? "Initial" : `FU #${index}`}
                {savedForStep ? ` · ${savedForStep.status.replace("user_marked_", "")}` : ""}
              </button>
            );
          })}
        </div>
      </div>

      {channel === "email" && (
        <label className="outreach-field">
          Subject
          <input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </label>
      )}

      <label className="outreach-field">
        Message ({step === 0 ? "Initial outreach" : `Follow-up ${step}`})
        <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>

      <div className="outreach-ai-toolbar">
        <button
          type="button"
          className="secondary-button compact-btn"
          disabled={aiPending}
          onClick={() => runAiAction("rewrite")}
        >
          <Sparkles size={13} /> {aiPending ? "Working…" : "AI Rewrite"}
        </button>
        <button
          type="button"
          className="secondary-button compact-btn"
          disabled={aiPending}
          onClick={() => runAiAction(isSales ? "proposal_outline" : "cover_letter")}
        >
          {isSales ? "Proposal Outline" : "Cover Letter"}
        </button>
        <button
          type="button"
          className="secondary-button compact-btn"
          disabled={aiPending}
          onClick={() => runAiAction("follow_up_sequence")}
        >
          Generate 3-Step Sequence
        </button>
      </div>

      <div className="outreach-action-row">
        <button type="button" className="secondary-button compact-btn" onClick={handleCopy}>
          {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
        </button>
        {channel === "email" && contact.email && (
          <button type="button" className="secondary-button compact-btn" onClick={openMailto}>
            <Send size={13} /> Open Mail
          </button>
        )}
        {channel === "linkedin" && contact.linkedin_url && (
          <a
            className="secondary-button compact-btn link-btn"
            href={contact.linkedin_url}
            target="_blank"
            rel="noreferrer"
          >
            Open Profile
          </a>
        )}
        <button
          type="button"
          className="secondary-button compact-btn"
          disabled={saving}
          onClick={() => saveOutreach("draft")}
        >
          Save Draft
        </button>
        <button
          type="button"
          className="add-button compact-btn"
          disabled={saving}
          onClick={() => saveOutreach(existing?.status === "user_marked_sent" ? "replied" : "user_marked_sent")}
        >
          {existing?.status === "user_marked_sent" ? "Mark Replied" : "Mark Sent"}
        </button>
      </div>

      {feedback && <p className="outreach-feedback" role="status">{feedback}</p>}
      {error && <p className="agent-error light-error" role="alert">{error}</p>}
    </div>
  );
}
