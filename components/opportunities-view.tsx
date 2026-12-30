"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  BriefcaseBusiness,
  Building2,
  Clock3,
  Mail,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import type {
  ActivityItem,
  AgentContact,
  AgentOutreach,
  AppMode,
  ConfigureSettings,
  Opportunity,
  OpportunityAnalysis,
  OpportunityPlatform,
  SalesProfile,
  StoredAgentRun,
  UserProfile,
} from "@/lib/types";
import { RunAgentPanel } from "./run-agent-panel";

export type OpportunitiesSection = "All" | "Outreach" | "Run Agent" | "Queue";

export function OpportunitiesView({
  mode,
  section,
  onSectionChange,
  opportunities,
  marketplaceLoading,
  marketplaceError,
  marketplaceMessage,
  onRefreshMarketplace,
  onOpenAddModal,
  onSaveOpportunity,
  onOpenOutreach,
  onAnalyzeFromCard,
  queuedActivities,
  runAgentProps,
}: {
  mode: AppMode;
  section: OpportunitiesSection;
  onSectionChange: (section: OpportunitiesSection) => void;
  opportunities: Opportunity[];
  marketplaceLoading: boolean;
  marketplaceError: string;
  marketplaceMessage: string;
  onRefreshMarketplace: () => void;
  onOpenAddModal: () => void;
  onSaveOpportunity: (opp: Opportunity) => void;
  onOpenOutreach: (opp: Opportunity) => void;
  onAnalyzeFromCard: (opp: Opportunity) => void;
  queuedActivities: ActivityItem[];
  runAgentProps: {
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
  };
}) {
  const isSales = mode === "project_sales";
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [platformFilter, setPlatformFilter] = useState("All platforms");
  const [typeFilter, setTypeFilter] = useState("All types");

  const filtered = opportunities.filter((item) => {
    const q = search.trim().toLowerCase();
    const hay = [
      item.title,
      item.company,
      item.location,
      item.experience,
      item.employmentType,
      item.description,
      item.requiredSkills.join(" "),
      (item.categories ?? []).join(" "),
      item.platform,
      item.status,
      item.estimatedBudget ?? "",
    ]
      .join(" ")
      .toLowerCase();

    return (
      (!q || hay.includes(q)) &&
      (statusFilter === "All statuses" || item.status === statusFilter) &&
      (platformFilter === "All platforms" || item.platform === platformFilter) &&
      (typeFilter === "All types" || item.employmentType === typeFilter)
    );
  });

  return (
    <section className="jobs-module">
      <div className="jobs-module-header">
        <div>
          <p className="eyebrow">{isSales ? "Lead discovery & RFPs" : "Job discovery"}</p>
          <h2>{isSales ? "Find your next client project" : "Find your next move"}</h2>
          <p>
            {isSales
              ? "Save leads, qualify RFPs or company sites with Gemini, and reach decision makers."
              : "Explore multi-source live jobs, request warm referrals, or run your agent on any job URL."}
          </p>
          {!isSales && (
            <p className="marketplace-attribution">
              {marketplaceMessage || "Live feed from Himalayas, Remotive, and Arbeitnow."}
            </p>
          )}
        </div>
        <span className="jobs-total">
          {isSales ? <Building2 size={16} /> : <BriefcaseBusiness size={16} />}
          {opportunities.length} {isSales ? "leads" : "jobs"} in workspace
        </span>
      </div>

      <div className="jobs-subnav" role="tablist" aria-label="Workspace sections">
        {(
          [
            ["All", isSales ? "All Leads" : "All Jobs"],
            ["Outreach", isSales ? "Quick Pitch" : "HAPPY Referrals"],
            ["Run Agent", "Run Agent"],
          ] as const
        ).map(([key, label]) => (
          <button
            type="button"
            role="tab"
            aria-selected={section === key}
            className={section === key ? "active" : ""}
            key={key}
            onClick={() => onSectionChange(key)}
          >
            {label}
          </button>
        ))}
        {queuedActivities.length > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={section === "Queue"}
            className={section === "Queue" ? "active" : ""}
            onClick={() => onSectionChange("Queue")}
          >
            Queue <span className="queue-tab-count">{queuedActivities.length}</span>
          </button>
        )}
      </div>

      {section === "Queue" ? (
        <section className="queue-section">
          <div className="jobs-subsection-heading">
            <div>
              <h3>Pending follow-ups & runs</h3>
              <p>Items waiting for action or follow-up.</p>
            </div>
            <span>{queuedActivities.length} pending</span>
          </div>
          <div className="queue-job-list">
            {queuedActivities.map((item) => (
              <article className="queue-job-card" key={item.id}>
                <div className={`company-logo logo-${item.logo.toLowerCase()}`}>{item.logo}</div>
                <div className="queue-job-info">
                  <strong>{item.jobTitle}</strong>
                  <span>{item.company} · {item.runType} mode</span>
                </div>
                <span className="activity-status status-pending">Pending</span>
                <span className="activity-date">{item.lastActivityDate}</span>
              </article>
            ))}
          </div>
        </section>
      ) : section === "All" ? (
        <div className="jobs-content">
          <div className="jobs-actions">
            {!isSales && (
              <button type="button" className="secondary-button" onClick={onRefreshMarketplace}>
                Refresh feeds
              </button>
            )}
            <button type="button" className="add-button" onClick={onOpenAddModal}>
              <Plus size={16} /> {isSales ? "Add lead" : "Add job"}
            </button>
          </div>
          <div className="jobs-filter-bar">
            <label className="jobs-search">
              <Search size={16} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isSales ? "Search project, company, budget..." : "Search title, company, skills..."}
              />
            </label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option>All statuses</option>
              {[...new Set(opportunities.map((j) => j.status))].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)}>
              <option>All platforms</option>
              {[...new Set(opportunities.map((j) => j.platform))].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option>All types</option>
              {[...new Set(opportunities.map((j) => j.employmentType))].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>

          <div className="all-jobs-list">
            {filtered.length ? (
              filtered.map((item) => (
                <article className="all-job-card" key={item.id}>
                  <div className="all-job-heading">
                    {item.logoUrl ? (
                      <img className="company-logo company-logo-image" src={item.logoUrl} alt={`${item.company} logo`} loading="lazy" />
                    ) : (
                      <div className={`company-logo logo-${item.logo.toLowerCase()}`}>{item.logo}</div>
                    )}
                    <div className="all-job-title">
                      <h3>{item.title}</h3>
                      <span>{item.company} · {item.location}</span>
                    </div>
                    <span className="status">
                      {item.score > 0 ? `${item.score}% match` : item.status}
                    </span>
                  </div>
                  <div className="job-detail-pills">
                    <span>{item.platform}</span>
                    <span>{item.employmentType}</span>
                    {isSales && item.estimatedBudget && <span>Budget: {item.estimatedBudget}</span>}
                    {isSales && item.timeline && <span>Timeline: {item.timeline}</span>}
                    {!isSales && <span>{item.experience}</span>}
                    <span>Posted {item.postedAt}</span>
                  </div>
                  <p className="all-job-description">{item.description}</p>
                  <div className="job-skills">
                    <strong>{isSales ? "Capabilities / tags" : "Skills / categories"}</strong>
                    <div>
                      {(item.requiredSkills.length ? item.requiredSkills : item.categories ?? []).length ? (
                        (item.requiredSkills.length ? item.requiredSkills : item.categories ?? []).map((tag) => (
                          <span key={tag}>{tag.replace(/-/g, " ")}</span>
                        ))
                      ) : (
                        <span>Not specified</span>
                      )}
                    </div>
                  </div>
                  <div className="all-job-footer">
                    <div className="footer-action-group">
                      {item.jobUrl && (
                        <a href={item.jobUrl} target="_blank" rel="noreferrer">
                          {isSales ? "Open lead" : "View posting"} <ArrowUpRight size={14} />
                        </a>
                      )}
                      {!item.isPersisted && (
                        <button type="button" className="text-button inline-link-btn" onClick={() => onSaveOpportunity(item)}>
                          <Bookmark size={13} /> Save
                        </button>
                      )}
                      <button type="button" className="text-button inline-link-btn" onClick={() => onOpenOutreach(item)}>
                        <Mail size={13} /> {isSales ? "Pitch" : "Ask Referral"}
                      </button>
                    </div>
                    {item.jobUrl && (
                      <button type="button" className="secondary-button compact-btn" onClick={() => onAnalyzeFromCard(item)}>
                        <Sparkles size={13} /> Analyze with AI
                      </button>
                    )}
                  </div>
                </article>
              ))
            ) : (
              <div className="jobs-empty-state">
                {!isSales && marketplaceLoading ? <Clock3 size={22} /> : <Search size={22} />}
                <strong>
                  {!isSales && marketplaceLoading
                    ? "Loading live job feeds…"
                    : !isSales && marketplaceError
                      ? "Live feeds are unavailable"
                      : `No ${isSales ? "leads" : "jobs"} to display`}
                </strong>
                <span>
                  {!isSales && marketplaceError
                    ? marketplaceError
                    : isSales
                      ? "Add a lead manually or run the agent on a client/RFP URL."
                      : "Update your target roles in Profile or add a job manually."}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : section === "Outreach" ? (
        <div className="happy-referrals">
          <div className="jobs-subsection-heading">
            <div>
              <h3>{isSales ? "Quick Pitch · Saved Leads" : "HAPPY · Referral listings"}</h3>
              <p>
                {isSales
                  ? "Draft tailored client pitches using your services and case studies."
                  : "Pick an opportunity and draft a warm referral or recruiter message."}
              </p>
            </div>
            <span>{opportunities.length} available</span>
          </div>
          <div className="happy-job-list">
            {opportunities.length ? (
              opportunities.map((item) => (
                <article className="happy-job-card" key={item.id}>
                  {item.logoUrl ? (
                    <img className="company-logo company-logo-image" src={item.logoUrl} alt={`${item.company} logo`} loading="lazy" />
                  ) : (
                    <div className={`company-logo logo-${item.logo.toLowerCase()}`}>{item.logo}</div>
                  )}
                  <div className="happy-job-main">
                    <div className="happy-job-heading">
                      <h3>{item.title}</h3>
                      <span>{item.platform}</span>
                    </div>
                    <p>{item.company} · {item.location}</p>
                    <div className="job-detail-pills">
                      {item.score > 0 && <span>{item.score}% match</span>}
                      <span>{item.employmentType}</span>
                      {item.estimatedBudget && <span>{item.estimatedBudget}</span>}
                    </div>
                  </div>
                  <button type="button" className="add-button" onClick={() => onOpenOutreach(item)}>
                    <Mail size={15} /> {isSales ? "Send Pitch" : "Ask Referral"}
                  </button>
                </article>
              ))
            ) : (
              <div className="jobs-empty-state">
                <Search size={22} />
                <strong>No {isSales ? "leads" : "jobs"} yet</strong>
                <span>Add one or analyze a URL in Run Agent.</span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <RunAgentPanel mode={mode} {...runAgentProps} />
      )}
    </section>
  );
}
