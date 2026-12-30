"use client";

import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  CircleHelp,
  Clock3,
  DollarSign,
  MapPin,
  Search,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import type {
  ActivityItem,
  ActivityRunBy,
  ActivityStatus,
  ActivityTab,
  AppMode,
  Opportunity,
  SalesProfile,
  StoredAgentRun,
  UserProfile,
} from "@/lib/types";
import { getStageLabel } from "@/lib/types";

export function OverviewView({
  mode,
  jobProfile,
  salesProfile,
  runs,
  activities,
  opportunities,
  marketplaceLoading,
  marketplaceError,
  marketplaceMessage,
  onRefreshMarketplace,
  onQuickLaunch,
  onNavigateOpportunities,
  onNavigateActivity,
  onSaveOpportunity,
  onOpenOutreach,
  onResumeRun,
}: {
  mode: AppMode;
  jobProfile: UserProfile;
  salesProfile: SalesProfile;
  runs: StoredAgentRun[];
  activities: ActivityItem[];
  opportunities: Opportunity[];
  marketplaceLoading: boolean;
  marketplaceError: string;
  marketplaceMessage: string;
  onRefreshMarketplace: () => void;
  onQuickLaunch: (url: string) => Promise<void>;
  onNavigateOpportunities: (section: "All" | "Outreach" | "Run Agent" | "Queue") => void;
  onNavigateActivity: (options?: {
    runBy?: ActivityRunBy | "All";
    status?: "All statuses" | ActivityStatus;
    tab?: ActivityTab;
    positiveOnly?: boolean;
  }) => void;
  onSaveOpportunity: (opp: Opportunity) => void;
  onOpenOutreach: (opp: Opportunity) => void;
  onResumeRun: (run: StoredAgentRun) => void;
}) {
  const isSales = mode === "project_sales";
  const [quickUrl, setQuickUrl] = useState("");
  const [quickError, setQuickError] = useState("");

  const todayStr = new Date().toISOString().slice(0, 10);
  const runsToday = runs.filter((run) => run.started_at.slice(0, 10) === todayStr).length;
  const completedRuns = runs.filter((run) => run.status === "reviewed").length;
  const awaitingReviewRuns = runs.filter((run) => run.status === "awaiting_review").length;
  const totalContacts = runs.reduce((acc, run) => acc + (run.contacts_count ?? 0), 0);

  const positiveResponses = activities.filter(
    (a) => a.hasResponse && a.responseSentiment === "Positive",
  );
  const dueFollowUps = activities.filter(
    (a) => a.upcomingFollowUp || a.reminder || (a.nextFollowUpDate && a.nextFollowUpDate <= todayStr),
  );
  const openPipelineValue = isSales
    ? activities
        .filter((a) => a.pipelineStage !== "lost" && a.pipelineStage !== "won")
        .reduce((sum, a) => sum + (a.dealValue ?? 0), 0)
    : 0;
  const wonValue = isSales
    ? activities
        .filter((a) => a.pipelineStage === "won")
        .reduce((sum, a) => sum + (a.dealValue ?? 0), 0)
    : 0;

  const firstName =
    (isSales ? salesProfile.fullName : jobProfile.fullName).trim().split(/\s+/)[0] || "there";

  const handleQuickSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = quickUrl.trim();
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:") throw new Error("HTTPS required");
    } catch {
      setQuickError(
        isSales
          ? "Enter a valid HTTPS lead, Upwork, LinkedIn, or company URL."
          : "Enter a valid HTTPS LinkedIn, Naukri, Indeed, or careers URL.",
      );
      return;
    }
    setQuickError("");
    await onQuickLaunch(trimmed);
    setQuickUrl("");
  };

  const statCards = isSales
    ? [
        {
          label: "Leads analyzed today",
          value: runsToday,
          detail: `${runs.length} total lead runs`,
          icon: <Send size={17} />,
          action: () => onNavigateOpportunities("Run Agent"),
        },
        {
          label: "Decision makers found",
          value: totalContacts,
          detail: "Across analyzed accounts",
          icon: <Users size={17} />,
          action: () => onNavigateOpportunities("Run Agent"),
        },
        {
          label: "Active pipeline",
          value: `${salesProfile.currency} ${openPipelineValue.toLocaleString()}`,
          detail: `${activities.filter((a) => a.pipelineStage !== "lost" && a.pipelineStage !== "won").length} open deals`,
          icon: <DollarSign size={17} />,
          action: () => onNavigateActivity(),
        },
        {
          label: "Deals won",
          value: `${salesProfile.currency} ${wonValue.toLocaleString()}`,
          detail: `${activities.filter((a) => a.pipelineStage === "won").length} closed-won`,
          icon: <CheckCircle2 size={17} />,
          action: () => onNavigateActivity({ status: "Completed" }),
        },
      ]
    : [
        {
          label: "Runs started today",
          value: runsToday,
          detail: `${runs.length} total saved runs`,
          icon: <Send size={17} />,
          action: () => onNavigateOpportunities("Run Agent"),
        },
        {
          label: "Reviewed jobs",
          value: completedRuns,
          detail: `${awaitingReviewRuns} awaiting review`,
          icon: <CheckCircle2 size={17} />,
          action: () => onNavigateOpportunities("Run Agent"),
        },
        {
          label: "Tracked applications",
          value: activities.length,
          detail: "In your job pipeline",
          icon: <BriefcaseBusiness size={17} />,
          action: () => onNavigateActivity(),
        },
        {
          label: "Contacts discovered",
          value: totalContacts,
          detail: "Recruiters & peers",
          icon: <Users size={17} />,
          action: () => onNavigateOpportunities("Run Agent"),
        },
      ];

  const featuredOpportunities = opportunities.slice(0, 6);

  return (
    <>
      <div className="overview-heading">
        <div>
          <p className="eyebrow">
            {isSales ? "Project sales pipeline at a glance" : "Your job search at a glance"}
          </p>
          <h2>Welcome back, {firstName}</h2>
          <p>
            {isSales
              ? "Qualify project leads, find decision makers, and close deals with AI-assisted outreach."
              : "Track applications, discover referral contacts, and stay on top of follow-ups."}
          </p>
        </div>
        <span className="today-badge">
          <span />
          Live account data
        </span>
      </div>

      <section className="dashboard-section" aria-labelledby="daily-activity-title">
        <div className="section-heading">
          <div>
            <h2 id="daily-activity-title">
              {isSales ? "Sales & lead metrics" : "Job search & referral metrics"}
            </h2>
            <p>Computed directly from your saved runs and pipeline</p>
          </div>
        </div>
        <div className="daily-stat-grid">
          {statCards.map((stat) => (
            <button
              className="daily-stat-card is-clickable"
              type="button"
              onClick={stat.action}
              key={stat.label}
            >
              <div className="daily-stat-icon">{stat.icon}</div>
              <strong>{stat.value}</strong>
              <span>{stat.label}</span>
              <small>{stat.detail}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="agent-panel" aria-labelledby="agent-panel-title">
        <div className="agent-panel-copy">
          <span className="hero-kicker">
            <Sparkles size={14} />{" "}
            {isSales ? "AI Lead & Proposal Agent" : "AI Job & Referral Agent"}
          </span>
          <h2 id="agent-panel-title">
            {isSales ? "Analyze a new client lead or RFP" : "Ready for your next opportunity?"}
          </h2>
          <p>
            {isSales
              ? "Paste a LinkedIn post, Upwork project, RFP, or company URL to extract scope, budget, pain points, and buyers."
              : "Paste a LinkedIn, Naukri, Indeed, or company careers URL to extract facts, fit score, and referral contacts."}
          </p>
        </div>
        <form className="agent-form" onSubmit={handleQuickSubmit}>
          <label htmlFor="overview-quick-url">
            {isSales ? "Lead / RFP / Company URL" : "Job posting URL"}
          </label>
          <div className="agent-url-row">
            <input
              id="overview-quick-url"
              type="url"
              required
              value={quickUrl}
              onChange={(event) => {
                setQuickUrl(event.target.value);
                setQuickError("");
              }}
              placeholder={isSales ? "https://company.com or https://www.upwork.com/..." : "https://www.linkedin.com/jobs/view/..."}
            />
            <button type="submit" className="add-button">
              <Sparkles size={16} /> Run Agent
            </button>
          </div>
          {quickError && <p className="agent-error" role="alert">{quickError}</p>}
        </form>
      </section>

      <section className="dashboard-section" aria-labelledby="journey-title">
        <div className="section-heading">
          <div>
            <h2 id="journey-title">{isSales ? "Sales pipeline summary" : "Application journey"}</h2>
            <p>Where your active opportunities stand right now</p>
          </div>
          <button type="button" className="text-button" onClick={() => onNavigateActivity()}>
            Open {isSales ? "pipeline" : "activity"} <ArrowRight size={14} />
          </button>
        </div>
        <div className="journey-grid">
          <button
            className="journey-card is-clickable"
            type="button"
            onClick={() => onNavigateOpportunities("Run Agent")}
          >
            <div className="journey-card-heading">
              <span><Clock3 size={18} /></span>
              <small>Awaiting review</small>
            </div>
            <strong>{awaitingReviewRuns}</strong>
            <p>Extracted runs ready for your confirmation</p>
            <div className="journey-progress">
              <span style={{ width: `${Math.min(awaitingReviewRuns * 25, 100)}%` }} />
            </div>
          </button>
          <button
            className="journey-card is-clickable"
            type="button"
            onClick={() => onNavigateActivity({ tab: "Upcoming Follow-Ups" })}
          >
            <div className="journey-card-heading">
              <span><Send size={18} /></span>
              <small>Due follow-ups</small>
            </div>
            <strong>{dueFollowUps.length}</strong>
            <p>{isSales ? "Leads & proposals to nudge" : "Applications & referrals to follow up"}</p>
            <div className="journey-progress">
              <span style={{ width: `${Math.min(dueFollowUps.length * 20, 100)}%` }} />
            </div>
          </button>
          <button
            className="journey-card is-clickable"
            type="button"
            onClick={() => onNavigateActivity({ tab: "Responses", positiveOnly: true })}
          >
            <div className="journey-card-heading">
              <span><CheckCircle2 size={18} /></span>
              <small>Positive responses</small>
            </div>
            <strong>{positiveResponses.length}</strong>
            <p>{isSales ? "Interested prospects & calls" : "Recruiter & referral replies"}</p>
            <div className="journey-progress">
              <span style={{ width: `${Math.min(positiveResponses.length * 25, 100)}%` }} />
            </div>
          </button>
        </div>
      </section>

      {!isSales && (
        <section className="dashboard-section" aria-labelledby="recommended-jobs-title">
          <div className="section-heading">
            <div>
              <h2 id="recommended-jobs-title">
                {featuredOpportunities.some((j) => !j.isPersisted) ? "Recommended live jobs" : "Saved & matched jobs"}
              </h2>
              <p>
                {featuredOpportunities.some((j) => !j.isPersisted)
                  ? marketplaceMessage || "Aggregated from Himalayas, Remotive, and Arbeitnow."
                  : "Saved opportunities from your workspace ready for outreach and analysis."}
              </p>
            </div>
            <button type="button" className="text-button" onClick={() => onNavigateOpportunities("All")}>
              View all <ArrowRight size={14} />
            </button>
          </div>
          {marketplaceLoading ? (
            <div className="jobs-empty-state" role="status">
              <Clock3 size={22} />
              <strong>Loading live job recommendations</strong>
              <span>Searching Himalayas, Remotive, and Arbeitnow for your roles.</span>
            </div>
          ) : marketplaceError ? (
            <div className="jobs-empty-state" role="alert">
              <CircleHelp size={22} />
              <strong>Live job listings could not be loaded</strong>
              <span>{marketplaceError}</span>
              <button className="secondary-button" type="button" onClick={onRefreshMarketplace}>
                Try again
              </button>
            </div>
          ) : featuredOpportunities.length ? (
            <div className="recommended-job-grid">
              {featuredOpportunities.map((job) => (
                <article className="recommended-job-card" key={job.id}>
                  <div className="job-card-top">
                    {job.logoUrl ? (
                      <img className="company-logo company-logo-image" src={job.logoUrl} alt={`${job.company} logo`} loading="lazy" />
                    ) : (
                      <div className={`company-logo logo-${job.logo.toLowerCase()}`}>{job.logo}</div>
                    )}
                    <span className="match-score">{job.score > 0 ? `${job.score}% match` : job.platform}</span>
                  </div>
                  <h3>{job.title}</h3>
                  <p className="company-name">{job.company} · {job.platform}</p>
                  <p className="recommended-location"><MapPin size={14} />{job.location}</p>
                  <div className="marketplace-job-links">
                    <button type="button" className="text-button inline-link-btn" onClick={() => onSaveOpportunity(job)}>
                      Save
                    </button>
                    <button type="button" className="text-button inline-link-btn" onClick={() => onOpenOutreach(job)}>
                      Draft outreach
                    </button>
                    <a href={job.jobUrl} target="_blank" rel="noreferrer">Apply <ArrowUpRight size={13} /></a>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="jobs-empty-state">
              <Search size={22} />
              <strong>{marketplaceMessage || "Add target roles in Profile to see matched live jobs."}</strong>
              <button className="secondary-button" type="button" onClick={onRefreshMarketplace}>
                Refresh listings
              </button>
            </div>
          )}
        </section>
      )}

      {isSales && (
        <section className="dashboard-section" aria-labelledby="sales-leads-title">
          <div className="section-heading">
            <div>
              <h2 id="sales-leads-title">Recent analyzed leads</h2>
              <p>Jump back into qualification, buyer discovery, or proposal drafts</p>
            </div>
            <button type="button" className="text-button" onClick={() => onNavigateOpportunities("All")}>
              View all leads <ArrowRight size={14} />
            </button>
          </div>
          {runs.length ? (
            <div className="recommended-job-grid">
              {runs.slice(0, 6).map((run) => (
                <article className="recommended-job-card" key={run.id}>
                  <div className="job-card-top">
                    <div className="company-logo"><Building2 size={17} /></div>
                    <span className="match-score">
                      {typeof run.job?.fit_score === "number"
                        ? `${run.job.fit_score}% ICP fit`
                        : run.source_platform}
                    </span>
                  </div>
                  <h3>{run.job?.title || "Pending analysis"}</h3>
                  <p className="company-name">
                    {run.job?.company || "Unknown company"}
                    {run.job?.estimated_budget ? ` · ${run.job.estimated_budget}` : ""}
                  </p>
                  <p className="recommended-location">
                    {run.contacts_count ?? 0} contacts · {run.outreach_count ?? 0} outreach drafts
                  </p>
                  <button
                    type="button"
                    className="job-run-button"
                    onClick={() => onResumeRun(run)}
                  >
                    Open lead workspace <ArrowRight size={13} />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="jobs-empty-state">
              <Building2 size={22} />
              <strong>No project leads analyzed yet</strong>
              <span>Paste a client URL, RFP, or LinkedIn post above to qualify your first lead.</span>
            </div>
          )}
        </section>
      )}

      <section className="dashboard-section next-moves-section" aria-labelledby="next-moves-title">
        <div className="section-heading">
          <div>
            <h2 id="next-moves-title">Your Next Moves</h2>
            <p>Live responses and pending actions from your pipeline</p>
          </div>
        </div>
        <div className="next-moves-grid">
          <article className="move-card positive-move-card">
            <div className="move-card-heading">
              <span className="move-icon positive-icon"><CheckCircle2 size={18} /></span>
              <div>
                <h3>Positive Responses</h3>
                <p>{positiveResponses.length ? "Ready for your reply" : "No positive responses logged yet"}</p>
              </div>
              <strong className="move-count">{positiveResponses.length}</strong>
            </div>
            {positiveResponses.slice(0, 2).map((item) => (
              <div className="response-preview" key={item.id}>
                <span className="response-status">{getStageLabel(item.pipelineStage, mode)}</span>
                <strong>{item.contactName ? `${item.contactName} · ` : ""}{item.company}</strong>
                <p>{item.responseSummary || item.notes || item.jobTitle}</p>
              </div>
            ))}
            <button
              type="button"
              className="move-action-button"
              onClick={() => onNavigateActivity({ tab: "Responses", positiveOnly: true })}
            >
              View responses <ArrowUpRight size={15} />
            </button>
          </article>

          <article className="move-card">
            <div className="move-card-heading">
              <span className="move-icon pending-icon"><Clock3 size={18} /></span>
              <div>
                <h3>Pending Actions</h3>
                <p>Follow-ups and reviews needing attention</p>
              </div>
              <strong className="move-count">{dueFollowUps.length + awaitingReviewRuns}</strong>
            </div>
            {dueFollowUps.slice(0, 3).map((item) => (
              <div className="pending-task" key={item.id}>
                <span className="task-marker" />
                <div>
                  <strong>{item.jobTitle}</strong>
                  <small>{item.company} · {getStageLabel(item.pipelineStage, mode)}{item.nextFollowUpDate ? ` · Due ${item.nextFollowUpDate}` : ""}</small>
                </div>
                <button
                  type="button"
                  className="task-action"
                  onClick={() => onNavigateActivity({ tab: "Upcoming Follow-Ups" })}
                  aria-label={`Open ${item.company} follow-up`}
                >
                  <ArrowUpRight size={16} />
                </button>
              </div>
            ))}
            {runs.filter((r) => r.status === "awaiting_review").slice(0, 2).map((run) => (
              <div className="pending-task" key={run.id}>
                <span className="task-marker" />
                <div>
                  <strong>Review {run.job?.title || "extracted item"}</strong>
                  <small>{run.job?.company || run.source_platform} · Awaiting review</small>
                </div>
                <button
                  type="button"
                  className="task-action"
                  onClick={() => onResumeRun(run)}
                  aria-label="Resume review"
                >
                  <ArrowUpRight size={16} />
                </button>
              </div>
            ))}
            {!dueFollowUps.length && awaitingReviewRuns === 0 && (
              <p className="muted-inline-note">You’re all caught up. Add a follow-up in your pipeline or run the agent on a new URL.</p>
            )}
          </article>
        </div>
      </section>
    </>
  );
}
