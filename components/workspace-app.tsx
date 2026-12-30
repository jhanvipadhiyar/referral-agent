"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import {
  PLATFORMS_BY_MODE,
  getDefaultConfigureSettings,
  initialJobProfile,
  initialSalesProfile,
  type ActivityItem,
  type ActivityRunBy,
  type ActivityStatus,
  type ActivityTab,
  type AgentContact,
  type AgentOutreach,
  type AppMode,
  type ConfigureSettings,
  type Opportunity,
  type OpportunityAnalysis,
  type OpportunityPlatform,
  type PipelineStage,
  type SalesProfile,
  type StoredAgentRun,
  type UserProfile,
} from "@/lib/types";
import { detectPlatformFromUrl } from "@/lib/url-validation";
import { fillTemplate, templateAsText } from "@/lib/template-and-scoring";
import { Sidebar, type NavKey } from "./sidebar";
import { OverviewView } from "./overview-view";
import { OpportunitiesView, type OpportunitiesSection } from "./opportunities-view";
import { ActivityView } from "./activity-view";
import { ProfileView } from "./profile-view";
import { ConfigureView } from "./configure-view";
import { AddOpportunityModal, HelpModal, QuickOutreachModal } from "./modals";

type PendingExtensionRequest = {
  requestId: string;
  timeoutId: number;
  resolve: (description: string) => void;
  reject: (error: Error) => void;
};

function mapDbOpportunity(row: Record<string, unknown>, mode: AppMode): Opportunity {
  const company = String(row.company ?? "Company");
  return {
    id: String(row.id),
    mode,
    title: String(row.title ?? "Untitled"),
    company,
    companyDomain: typeof row.company_domain === "string" ? row.company_domain : undefined,
    location: String(row.location ?? "Remote"),
    experience: String(row.experience ?? "Not specified"),
    employmentType: String(row.employment_type ?? "Full-time"),
    description: String(row.description ?? ""),
    requiredSkills: Array.isArray(row.required_skills) ? row.required_skills.map(String) : [],
    categories: Array.isArray(row.categories) ? row.categories.map(String) : [],
    jobUrl: String(row.opportunity_url ?? ""),
    sourceUrl: typeof row.source_url === "string" ? row.source_url : undefined,
    logoUrl: typeof row.logo_url === "string" ? row.logo_url : undefined,
    postedAt: String(row.posted_at ?? "Today"),
    platform: (String(row.platform ?? "Web") as OpportunityPlatform),
    score: typeof row.score === "number" ? row.score : 0,
    status: String(row.status ?? "Saved"),
    logo: company.charAt(0).toUpperCase() || "O",
    estimatedBudget: typeof row.estimated_budget === "string" ? row.estimated_budget : undefined,
    dealValue: typeof row.deal_value === "number" ? row.deal_value : null,
    timeline: typeof row.timeline === "string" ? row.timeline : undefined,
    isPersisted: true,
  };
}

function mapDbActivity(row: Record<string, unknown>, mode: AppMode): ActivityItem {
  const company = String(row.company ?? "Company");
  return {
    id: String(row.id),
    mode,
    executionId: typeof row.execution_id === "string" ? row.execution_id : null,
    jobTitle: String(row.title ?? "Untitled"),
    company,
    logo: company.charAt(0).toUpperCase() || "O",
    opportunityUrl: typeof row.opportunity_url === "string" ? row.opportunity_url : null,
    contactName: typeof row.contact_name === "string" ? row.contact_name : null,
    contactEmail: typeof row.contact_email === "string" ? row.contact_email : null,
    runBy: (row.run_by === "Referral" || row.run_by === "Manual" ? row.run_by : "Agent") as ActivityRunBy,
    runType: row.run_type === "Auto" ? "Auto" : "Manual",
    status: row.status === "Completed" ? "Completed" : "Pending",
    pipelineStage: String(row.pipeline_stage ?? (mode === "project_sales" ? "new_lead" : "saved")) as PipelineStage,
    reachedOut: Boolean(row.reached_out),
    lastActivityDate: String(row.last_activity_date ?? new Date().toISOString().slice(0, 10)),
    nextFollowUpDate: typeof row.next_follow_up_date === "string" ? row.next_follow_up_date : null,
    referralStatus: String(row.referral_status ?? "Not applicable"),
    upcomingFollowUp: Boolean(row.upcoming_follow_up),
    hasResponse: Boolean(row.has_response),
    responseSentiment:
      row.response_sentiment === "Positive" || row.response_sentiment === "Neutral" || row.response_sentiment === "Other"
        ? row.response_sentiment
        : null,
    responseSummary: typeof row.response_summary === "string" ? row.response_summary : null,
    reminder: Boolean(row.reminder),
    dealValue: typeof row.deal_value === "number" ? row.deal_value : null,
    notes: typeof row.notes === "string" ? row.notes : null,
  };
}

export function WorkspaceApp({ userId }: { userId: string }) {
  const [mode, setMode] = useState<AppMode>("job_search");
  const [activeNav, setActiveNav] = useState<NavKey>("Overview");
  const [oppSection, setOppSection] = useState<OpportunitiesSection>("All");
  const [migrationBanner, setMigrationBanner] = useState("");
  const [toast, setToast] = useState("");

  // Mode-scoped profiles & configure settings
  const [jobProfile, setJobProfile] = useState<UserProfile>(initialJobProfile);
  const [salesProfile, setSalesProfile] = useState<SalesProfile>(initialSalesProfile);
  const [settings, setSettings] = useState<ConfigureSettings>(getDefaultConfigureSettings("job_search"));
  const [profileSaveMessage, setProfileSaveMessage] = useState("");
  const [profileSaveError, setProfileSaveError] = useState("");
  const [configureSaveMessage, setConfigureSaveMessage] = useState("");
  const [configureSaveError, setConfigureSaveError] = useState("");

  // Saved opportunities & activities (from Supabase with local fallback)
  const [savedOpportunities, setSavedOpportunities] = useState<Opportunity[]>([]);
  const [marketplaceJobs, setMarketplaceJobs] = useState<Opportunity[]>([]);
  const [marketplaceLoading, setMarketplaceLoading] = useState(false);
  const [marketplaceError, setMarketplaceError] = useState("");
  const [marketplaceMessage, setMarketplaceMessage] = useState("");
  const [marketplaceRefreshKey, setMarketplaceRefreshKey] = useState(0);
  const [activities, setActivities] = useState<ActivityItem[]>([]);

  // Agent run state
  const [selectedPlatform, setSelectedPlatform] = useState<OpportunityPlatform>("LinkedIn");
  const [agentUrl, setAgentUrl] = useState("");
  const [agentDescription, setAgentDescription] = useState("");
  const [agentPending, setAgentPending] = useState(false);
  const [agentError, setAgentError] = useState("");
  const [agentStatus, setAgentStatus] = useState("");
  const [analysis, setAnalysis] = useState<OpportunityAnalysis | null>(null);
  const [executionId, setExecutionId] = useState<string | null>(null);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [contacts, setContacts] = useState<AgentContact[]>([]);
  const [outreachItems, setOutreachItems] = useState<AgentOutreach[]>([]);
  const [linkedinSearchUrl, setLinkedinSearchUrl] = useState<string | null>(null);
  const [storedRuns, setStoredRuns] = useState<StoredAgentRun[]>([]);
  const [runsLoading, setRunsLoading] = useState(true);
  const [runsError, setRunsError] = useState("");
  const [runsRefreshKey, setRunsRefreshKey] = useState(0);

  // Activity filters
  const [activityTab, setActivityTab] = useState<ActivityTab>("All Activity");
  const [activityRunByFilter, setActivityRunByFilter] = useState<ActivityRunBy | "All">("All");
  const [activityStatusFilter, setActivityStatusFilter] = useState<"All statuses" | ActivityStatus>("All statuses");
  const [activityPositiveOnly, setActivityPositiveOnly] = useState(false);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [quickOutreachOpp, setQuickOutreachOpp] = useState<Opportunity | null>(null);

  const pendingExtRef = useRef<PendingExtensionRequest | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? "" : curr)), 3200);
  };

  // Switch mode cleanly
  const handleModeChange = (nextMode: AppMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setSelectedPlatform(PLATFORMS_BY_MODE[nextMode][0]);
    setAgentUrl("");
    setAgentDescription("");
    setAgentError("");
    setAgentStatus("");
    setAnalysis(null);
    setExecutionId(null);
    setReviewConfirmed(false);
    setContacts([]);
    setOutreachItems([]);
    setLinkedinSearchUrl(null);
    setMarketplaceJobs([]);
    setProfileSaveMessage("");
    setProfileSaveError("");
    setConfigureSaveMessage("");
    setConfigureSaveError("");
    setOppSection("All");
  };

  // Load workspace data from Supabase (or localStorage seed when in local-preview mode)
  useEffect(() => {
    let cancelled = false;
    const localProfileKey = `happpy-profile:${mode}:${userId}`;
    const localSettingsKey = `happpy-settings:${mode}:${userId}`;

    const applyPreviewData = () => {
      const lp = window.localStorage.getItem(localProfileKey);
      const ls = window.localStorage.getItem(localSettingsKey);
      if (mode === "project_sales") {
        setSalesProfile(
          lp
            ? { ...initialSalesProfile, ...JSON.parse(lp) }
            : {
                ...initialSalesProfile,
                fullName: "Alex Rivera",
                agencyName: "Northstar Studio",
                tagline: "AI & product engineering sprints for fast-growing B2B teams",
                services: ["AI & Automation Agents", "Web App Development", "UI/UX & Product Design"],
                techStack: ["Next.js", "TypeScript", "Python"],
                targetIndustries: ["SaaS / B2B Software", "Fintech"],
                minBudget: "$15k+",
                currency: "USD",
              },
        );
        setSavedOpportunities([
          {
            id: "preview-lead-1",
            mode: "project_sales",
            title: "AI Onboarding Copilot Build",
            company: "MetricFlow",
            companyDomain: "metricflow.io",
            location: "Remote · US",
            experience: "Fixed-price",
            employmentType: "Fixed-price",
            description: "Looking for an experienced Next.js + LLM team to ship an in-app onboarding assistant connected to Postgres and Slack.",
            requiredSkills: ["Next.js", "TypeScript", "AI / LLM"],
            jobUrl: "https://example.com/metricflow-rfp",
            postedAt: "Today",
            platform: "RFP",
            score: 91,
            status: "Qualified",
            logo: "M",
            estimatedBudget: "$25k–$40k",
            dealValue: 32000,
            timeline: "8 weeks",
            isPersisted: true,
          },
          {
            id: "preview-lead-2",
            mode: "project_sales",
            title: "B2B Analytics Dashboard Redesign",
            company: "PayLedger",
            companyDomain: "payledger.com",
            location: "Remote · UK",
            experience: "Retainer",
            employmentType: "Retainer",
            description: "Series A fintech seeking product design & frontend partner to rebuild reporting UX and cut customer churn.",
            requiredSkills: ["Figma", "React", "UI/UX & Product Design"],
            jobUrl: "https://example.com/payledger-brief",
            postedAt: "Yesterday",
            platform: "LinkedIn",
            score: 84,
            status: "Saved",
            logo: "P",
            estimatedBudget: "$18k/mo",
            dealValue: 18000,
            timeline: "3 months",
            isPersisted: true,
          },
        ]);
        setActivities([
          {
            id: "preview-act-s1",
            mode: "project_sales",
            jobTitle: "AI Onboarding Copilot Build",
            company: "MetricFlow",
            logo: "M",
            contactName: "Maya Lin · VP Product",
            runBy: "Agent",
            runType: "Manual",
            status: "Pending",
            pipelineStage: "discovery_call",
            reachedOut: true,
            lastActivityDate: new Date().toISOString().slice(0, 10),
            referralStatus: "Pitched",
            upcomingFollowUp: true,
            hasResponse: true,
            responseSentiment: "Positive",
            responseSummary: "Loved the fintech case study — asked to schedule a scoping call Thursday.",
            reminder: true,
            dealValue: 32000,
          },
          {
            id: "preview-act-s2",
            mode: "project_sales",
            jobTitle: "B2B Analytics Dashboard Redesign",
            company: "PayLedger",
            logo: "P",
            contactName: "Jordan Patel · CTO",
            runBy: "Manual",
            runType: "Manual",
            status: "Pending",
            pipelineStage: "contacted",
            reachedOut: true,
            lastActivityDate: new Date().toISOString().slice(0, 10),
            referralStatus: "Pitched",
            upcomingFollowUp: true,
            hasResponse: false,
            responseSentiment: null,
            reminder: false,
            dealValue: 18000,
          },
          {
            id: "preview-act-s3",
            mode: "project_sales",
            jobTitle: "Growth Site & Funnel Overhaul",
            company: "CloudKite",
            logo: "C",
            contactName: "Samira Rao · Head of Growth",
            runBy: "Agent",
            runType: "Manual",
            status: "Pending",
            pipelineStage: "proposal_sent",
            reachedOut: true,
            lastActivityDate: new Date().toISOString().slice(0, 10),
            referralStatus: "Pitched",
            upcomingFollowUp: false,
            hasResponse: true,
            responseSentiment: "Positive",
            responseSummary: "Reviewing proposal with finance this week.",
            reminder: false,
            dealValue: 24000,
          },
          {
            id: "preview-act-s4",
            mode: "project_sales",
            jobTitle: "Internal Ops Automation Suite",
            company: "BrightShip",
            logo: "B",
            contactName: "Daniel Kim · COO",
            runBy: "Referral",
            runType: "Manual",
            status: "Completed",
            pipelineStage: "won",
            reachedOut: true,
            lastActivityDate: new Date().toISOString().slice(0, 10),
            referralStatus: "Won",
            upcomingFollowUp: false,
            hasResponse: true,
            responseSentiment: "Positive",
            reminder: false,
            dealValue: 28000,
          },
        ]);
      } else {
        setJobProfile(
          lp
            ? { ...initialJobProfile, ...JSON.parse(lp) }
            : {
                ...initialJobProfile,
                fullName: "Alex Rivera",
                currentRole: "Senior Full Stack Engineer",
                experienceYears: "6",
                skills: ["TypeScript", "React", "Next.js", "Node.js", "AI / LLM"],
                jobTitles: "Senior Full Stack Engineer, Staff Frontend Engineer",
                preferredLocations: ["Remote", "Bengaluru, India"],
                openTo: "Both",
              },
        );
        setSavedOpportunities([
          {
            id: "preview-job-1",
            mode: "job_search",
            title: "Senior Full Stack Engineer",
            company: "Linear",
            companyDomain: "linear.app",
            location: "Remote · Global",
            experience: "5+ years",
            employmentType: "Full-time",
            description: "Build fast, craft-driven collaborative software with TypeScript, React, and real-time sync engines.",
            requiredSkills: ["TypeScript", "React", "Next.js", "SQL"],
            jobUrl: "https://linear.app/careers",
            postedAt: "Today",
            platform: "Company Site",
            score: 92,
            status: "Saved",
            logo: "L",
            isPersisted: true,
          },
          {
            id: "preview-job-2",
            mode: "job_search",
            title: "Staff Frontend Engineer",
            company: "Stripe",
            companyDomain: "stripe.com",
            location: "Remote · Bengaluru / Global",
            experience: "6+ years",
            employmentType: "Full-time",
            description: "Lead frontend architecture for developer dashboards, checkout reliability, and design systems.",
            requiredSkills: ["TypeScript", "React", "Performance", "Design Systems"],
            jobUrl: "https://stripe.com/jobs",
            postedAt: "2 days ago",
            platform: "LinkedIn",
            score: 88,
            status: "Saved",
            logo: "S",
            isPersisted: true,
          },
        ]);
        setActivities([
          {
            id: "preview-act-j1",
            mode: "job_search",
            jobTitle: "Senior Full Stack Engineer",
            company: "Linear",
            logo: "L",
            contactName: "Hannah Brooks · Talent",
            runBy: "Referral",
            runType: "Manual",
            status: "Pending",
            pipelineStage: "interview",
            reachedOut: true,
            lastActivityDate: new Date().toISOString().slice(0, 10),
            referralStatus: "Referred",
            upcomingFollowUp: true,
            hasResponse: true,
            responseSentiment: "Positive",
            responseSummary: "Invited for a 30-min technical intro call next Tuesday.",
            reminder: true,
          },
          {
            id: "preview-act-j2",
            mode: "job_search",
            jobTitle: "Staff Frontend Engineer",
            company: "Stripe",
            logo: "S",
            contactName: "Rohan Mehta · EM",
            runBy: "Agent",
            runType: "Manual",
            status: "Pending",
            pipelineStage: "referred",
            reachedOut: true,
            lastActivityDate: new Date().toISOString().slice(0, 10),
            referralStatus: "Requested",
            upcomingFollowUp: true,
            hasResponse: false,
            responseSentiment: null,
            reminder: false,
          },
          {
            id: "preview-act-j3",
            mode: "job_search",
            jobTitle: "Product Engineer — AI",
            company: "Vercel",
            logo: "V",
            runBy: "Agent",
            runType: "Manual",
            status: "Pending",
            pipelineStage: "applied",
            reachedOut: false,
            lastActivityDate: new Date().toISOString().slice(0, 10),
            referralStatus: "Pending",
            upcomingFollowUp: false,
            hasResponse: false,
            responseSentiment: null,
            reminder: false,
          },
        ]);
      }
      setSettings(ls ? { ...getDefaultConfigureSettings(mode), ...JSON.parse(ls) } : getDefaultConfigureSettings(mode));
      setMigrationBanner("");
    };

    if (userId === "local-preview") {
      applyPreviewData();
      return;
    }

    const loadWorkspace = async () => {
      try {
        const res = await fetch(`/api/workspace?mode=${mode}`, { cache: "no-store" });
        const data = (await res.json()) as {
          profile?: Record<string, unknown> | null;
          settings?: Record<string, unknown> | null;
          opportunities?: Array<Record<string, unknown>>;
          activities?: Array<Record<string, unknown>>;
          error?: string;
          code?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          if (data.code === "MIGRATION_REQUIRED") {
            setMigrationBanner(data.error || "Run the latest SQL migration to enable full cloud sync.");
          }
          const lp = window.localStorage.getItem(localProfileKey);
          const ls = window.localStorage.getItem(localSettingsKey);
          if (mode === "project_sales") {
            setSalesProfile(lp ? { ...initialSalesProfile, ...JSON.parse(lp) } : initialSalesProfile);
          } else {
            setJobProfile(lp ? { ...initialJobProfile, ...JSON.parse(lp) } : initialJobProfile);
          }
          setSettings(ls ? { ...getDefaultConfigureSettings(mode), ...JSON.parse(ls) } : getDefaultConfigureSettings(mode));
          return;
        }
        setMigrationBanner("");
        if (mode === "project_sales") {
          setSalesProfile(data.profile ? { ...initialSalesProfile, ...(data.profile as Partial<SalesProfile>) } : initialSalesProfile);
        } else {
          setJobProfile(data.profile ? { ...initialJobProfile, ...(data.profile as Partial<UserProfile>) } : initialJobProfile);
        }
        setSettings(
          data.settings
            ? { ...getDefaultConfigureSettings(mode), ...(data.settings as Partial<ConfigureSettings>) }
            : getDefaultConfigureSettings(mode),
        );
        setSavedOpportunities((data.opportunities ?? []).map((row) => mapDbOpportunity(row, mode)));
        setActivities((data.activities ?? []).map((row) => mapDbActivity(row, mode)));
      } catch {
        // Silent fallback
      }
    };
    void loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [mode, userId]);

  // Load agent run history
  useEffect(() => {
    let cancelled = false;
    const loadRuns = async () => {
      if (userId === "local-preview") {
        await Promise.resolve();
        if (cancelled) return;
        setRunsLoading(false);
        setRunsError("");
        setStoredRuns([
          {
            id: `preview-run-${mode}-1`,
            mode,
            submitted_url: mode === "project_sales" ? "https://example.com/metricflow-rfp" : "https://linear.app/careers",
            source_platform: mode === "project_sales" ? "RFP" : "Company Site",
            status: "reviewed",
            started_at: new Date().toISOString(),
            completed_at: new Date().toISOString(),
            error_message: null,
            contacts_count: mode === "project_sales" ? 3 : 4,
            outreach_count: mode === "project_sales" ? 2 : 1,
            job: {
              title: mode === "project_sales" ? "AI Onboarding Copilot Build" : "Senior Full Stack Engineer",
              company: mode === "project_sales" ? "MetricFlow" : "Linear",
              company_domain: mode === "project_sales" ? "metricflow.io" : "linear.app",
              location: "Remote",
              employment_type: mode === "project_sales" ? "Fixed-price" : "Full-time",
              experience: "5+ years",
              description: mode === "project_sales"
                ? "Ship an AI onboarding assistant connected to Postgres and Slack."
                : "Build fast collaborative software with TypeScript and React.",
              summary: mode === "project_sales"
                ? "High-intent Series A team looking to ship an AI copilot within 8 weeks."
                : "Strong technical alignment with React, TypeScript, and product engineering craft.",
              required_skills: ["TypeScript", "React", "Next.js", "AI / LLM"],
              fit_score: mode === "project_sales" ? 91 : 92,
              fit_notes: mode === "project_sales"
                ? "Strong overlap with your AI & Automation Agents service line and $15k+ minimum budget."
                : "Matches 5/5 core skills and remote preference.",
              estimated_budget: mode === "project_sales" ? "$25k–$40k" : null,
              deal_value: mode === "project_sales" ? 32000 : null,
              timeline: mode === "project_sales" ? "8 weeks" : null,
              pain_points: mode === "project_sales" ? ["High onboarding drop-off", "Manual support triage"] : [],
              buying_signals: mode === "project_sales" ? ["Dedicated Q1 budget", "Hiring partner immediately"] : [],
            },
            stages: [
              { stage_key: "job_url_submitted", status: "completed", started_at: new Date().toISOString(), completed_at: new Date().toISOString(), error_message: null },
              { stage_key: "job_details_extracted", status: "completed", started_at: new Date().toISOString(), completed_at: new Date().toISOString(), error_message: null },
              { stage_key: "contacts_discovered", status: "completed", started_at: new Date().toISOString(), completed_at: new Date().toISOString(), error_message: null },
            ],
          },
        ]);
        return;
      }

      setRunsLoading(true);
      setRunsError("");
      try {
        const res = await fetch(`/api/agent/runs?mode=${mode}`, { cache: "no-store" });
        const data = (await res.json()) as { runs?: StoredAgentRun[]; error?: string };
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || "Agent history unavailable.");
        setStoredRuns(Array.isArray(data.runs) ? data.runs : []);
      } catch (err) {
        if (!cancelled) {
          setStoredRuns([]);
          setRunsError(err instanceof Error ? err.message : "Could not load runs.");
        }
      } finally {
        if (!cancelled) setRunsLoading(false);
      }
    };
    void loadRuns();
    return () => {
      cancelled = true;
    };
  }, [mode, userId, runsRefreshKey]);

  // Load multi-source marketplace jobs in Job Search mode
  const roleTitles = Array.from(
    new Set(
      [jobProfile.currentRole, ...jobProfile.jobTitles.split(/[,\n;]+/)]
        .map((r) => r.trim())
        .filter(Boolean),
    ),
  );
  const marketplaceKey = JSON.stringify({
    roles: roleTitles.slice(0, 3),
    locations: jobProfile.preferredLocations,
    openTo: jobProfile.openTo,
    skills: jobProfile.skills.slice(0, 10),
  });

  useEffect(() => {
    if (mode !== "job_search") {
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const prefs = JSON.parse(marketplaceKey) as {
      roles: string[];
      locations: string[];
      openTo: string;
      skills: string[];
    };

    const load = async () => {
      if (!prefs.roles.length) {
        setMarketplaceJobs([]);
        setMarketplaceMessage("Add target job titles in Profile to see matched live listings.");
        setMarketplaceLoading(false);
        return;
      }
      setMarketplaceLoading(true);
      setMarketplaceError("");
      try {
        const res = await fetch("/api/jobs/marketplace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(prefs),
          signal: controller.signal,
        });
        const data = (await res.json()) as { jobs?: Opportunity[]; message?: string; error?: string };
        if (!res.ok) throw new Error(data.error || "Live feeds unavailable.");
        if (!cancelled) {
          setMarketplaceJobs(Array.isArray(data.jobs) ? data.jobs : []);
          setMarketplaceMessage(data.message || "Live job listings loaded.");
        }
      } catch (err) {
        if (!cancelled && !(err instanceof DOMException && err.name === "AbortError")) {
          setMarketplaceError(err instanceof Error ? err.message : "Could not load job feeds.");
        }
      } finally {
        if (!cancelled) setMarketplaceLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [mode, marketplaceKey, marketplaceRefreshKey]);

  const buildProfileContext = useCallback(() => {
    if (mode === "project_sales") {
      return [
        salesProfile.agencyName ? `Agency: ${salesProfile.agencyName}` : "",
        salesProfile.services.length ? `Services: ${salesProfile.services.join(", ")}` : "",
        salesProfile.techStack.length ? `Tech stack: ${salesProfile.techStack.join(", ")}` : "",
        salesProfile.targetIndustries.length ? `Target industries: ${salesProfile.targetIndustries.join(", ")}` : "",
        salesProfile.minBudget ? `Minimum budget: ${salesProfile.minBudget}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    }
    return [
      jobProfile.currentRole ? `Current role: ${jobProfile.currentRole}` : "",
      jobProfile.experienceYears ? `Experience: ${jobProfile.experienceYears} years` : "",
      jobProfile.skills.length ? `Skills: ${jobProfile.skills.join(", ")}` : "",
      jobProfile.jobTitles ? `Target roles: ${jobProfile.jobTitles}` : "",
      jobProfile.achievements ? `Achievements: ${jobProfile.achievements}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }, [mode, jobProfile, salesProfile]);

  const analyzeUrl = useCallback(
    async (targetUrl: string, platform: OpportunityPlatform, desc: string) => {
      setSelectedPlatform(platform);
      setAgentUrl(targetUrl);
      setAgentDescription(desc);
      setAgentError("");
      setAgentStatus("Extracting details & computing AI fit score…");
      setAnalysis(null);
      setExecutionId(null);
      setReviewConfirmed(false);
      setContacts([]);
      setOutreachItems([]);
      setLinkedinSearchUrl(null);
      setAgentPending(true);

      try {
        const res = await fetch("/api/jobs/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            url: targetUrl,
            platform,
            description: desc,
            profileContext: buildProfileContext(),
          }),
        });
        const data = (await res.json()) as {
          executionId?: string;
          analysis?: OpportunityAnalysis;
          error?: string;
        };
        if (data.executionId) setExecutionId(data.executionId);
        if (!res.ok || !data.analysis) {
          throw new Error(data.error || "Analysis failed.");
        }
        setAnalysis(data.analysis);
        setAgentStatus("Extracted and saved. Review fields below, then confirm to discover contacts.");
      } catch (err) {
        setAgentError(err instanceof Error ? err.message : "Could not analyze URL.");
        setAgentStatus("");
      } finally {
        setAgentPending(false);
        setRunsRefreshKey((k) => k + 1);
      }
    },
    [mode, buildProfileContext],
  );

  // Chrome extension bridge (supports both request/response LinkedIn job read AND popup-initiated page capture)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (typeof event.data !== "object" || event.data === null || Array.isArray(event.data)) return;
      const message = event.data as Record<string, unknown>;
      if (message.source !== "happy-agent-extension") return;

      if (message.type === "linkedin-job-result") {
        const pending = pendingExtRef.current;
        if (!pending || message.requestId !== pending.requestId) return;
        window.clearTimeout(pending.timeoutId);
        pendingExtRef.current = null;
        if (typeof message.error === "string") pending.reject(new Error(message.error));
        else if (typeof message.description === "string" && message.description.trim()) {
          pending.resolve(message.description.trim().slice(0, 12_000));
        } else pending.reject(new Error("Extension did not return readable page details."));
      } else if (message.type === "page-captured" && typeof message.url === "string") {
        const detected = detectPlatformFromUrl(message.url) ?? "Web";
        const capturedDesc = typeof message.description === "string" ? message.description : "";
        setActiveNav("Opportunities");
        setOppSection("Run Agent");
        void analyzeUrl(message.url, detected, capturedDesc);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [analyzeUrl]);

  const requestExtensionRead = (targetUrl: string) =>
    new Promise<string>((resolve, reject) => {
      const requestId = window.crypto.randomUUID();
      const timeoutId = window.setTimeout(() => {
        if (pendingExtRef.current?.requestId !== requestId) return;
        pendingExtRef.current = null;
        window.postMessage(
          { source: "happy-agent-app", type: "cancel-linkedin-job", requestId },
          window.location.origin,
        );
        reject(new Error("Chrome extension did not respond. Reload the extension or paste the text below."));
      }, 30_000);
      pendingExtRef.current = { requestId, timeoutId, resolve, reject };
      window.postMessage(
        { source: "happy-agent-app", type: "fetch-linkedin-job", requestId, url: targetUrl },
        window.location.origin,
      );
    });

  const startAgent = async (targetUrl: string, platform: OpportunityPlatform, desc: string) => {
    setActiveNav("Opportunities");
    setOppSection("Run Agent");
    if (platform === "LinkedIn" && targetUrl.includes("/jobs/") && !desc.trim()) {
      setSelectedPlatform(platform);
      setAgentUrl(targetUrl);
      setAgentError("");
      setAgentStatus("Reading LinkedIn posting from your browser session…");
      setAgentPending(true);
      try {
        const text = await requestExtensionRead(targetUrl);
        await analyzeUrl(targetUrl, platform, text);
        return;
      } catch {
        // Fall through to server-side analysis attempt / clear error
        await analyzeUrl(targetUrl, platform, "");
        return;
      }
    }
    await analyzeUrl(targetUrl, platform, desc);
  };

  const handleConfirmAndDiscover = async (domainOverride?: string) => {
    if (!executionId || !analysis) return;
    if (!analysis.title?.trim() || !analysis.company?.trim() || !analysis.description.trim()) {
      setAgentError("Title, company, and description are required before confirming.");
      return;
    }
    setAgentPending(true);
    setAgentError("");
    try {
      setAgentStatus("Saving confirmed details…");
      const reviewRes = await fetch(`/api/agent/runs/${encodeURIComponent(executionId)}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(analysis),
      });
      const reviewData = (await reviewRes.json()) as { error?: string };
      if (!reviewRes.ok) throw new Error(reviewData.error || "Could not save review.");
      setReviewConfirmed(true);

      setAgentStatus("Discovering relevant contacts via Hunter…");
      const contactsRes = await fetch(`/api/agent/runs/${encodeURIComponent(executionId)}/contacts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domainOverride || analysis.companyDomain || undefined }),
      });
      const contactsData = (await contactsRes.json()) as {
        contacts?: AgentContact[];
        linkedinSearchUrl?: string | null;
        message?: string;
        error?: string;
      };
      if (contactsData.linkedinSearchUrl) setLinkedinSearchUrl(contactsData.linkedinSearchUrl);
      if (!contactsRes.ok) throw new Error(contactsData.error || "Contact discovery failed.");
      setContacts(contactsData.contacts ?? []);
      setAgentStatus(contactsData.message || `Found ${(contactsData.contacts ?? []).length} contacts.`);
      setRunsRefreshKey((k) => k + 1);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : "Could not complete review.");
    } finally {
      setAgentPending(false);
    }
  };

  const handleRefreshContacts = async (domainOverride?: string) => {
    if (!executionId) return;
    setAgentPending(true);
    setAgentError("");
    try {
      const res = await fetch(`/api/agent/runs/${encodeURIComponent(executionId)}/contacts?force=true`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domainOverride || analysis?.companyDomain || undefined }),
      });
      const data = (await res.json()) as {
        contacts?: AgentContact[];
        linkedinSearchUrl?: string | null;
        message?: string;
        error?: string;
      };
      if (data.linkedinSearchUrl) setLinkedinSearchUrl(data.linkedinSearchUrl);
      if (!res.ok) throw new Error(data.error || "Hunter refresh failed.");
      setContacts(data.contacts ?? []);
      setAgentStatus(data.message || "Contacts refreshed.");
      setRunsRefreshKey((k) => k + 1);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : "Could not refresh contacts.");
    } finally {
      setAgentPending(false);
    }
  };

  // Resume a saved run AND automatically load its existing contacts & outreach drafts
  const handleResumeRun = async (run: StoredAgentRun) => {
    if (!run.job) return;
    setActiveNav("Opportunities");
    setOppSection("Run Agent");
    setExecutionId(run.id);
    setSelectedPlatform(run.source_platform);
    setAgentUrl(run.submitted_url);
    setReviewConfirmed(run.status === "reviewed");
    setAgentError("");
    setAnalysis({
      mode: run.mode ?? mode,
      title: run.job.title,
      company: run.job.company,
      companyDomain: run.job.company_domain ?? null,
      location: run.job.location,
      employmentType: run.job.employment_type,
      experience: run.job.experience,
      description: run.job.description,
      requiredSkills: run.job.required_skills ?? [],
      summary: run.job.summary,
      fitScore: run.job.fit_score ?? null,
      fitNotes: run.job.fit_notes ?? null,
      projectScope: run.job.project_scope ?? null,
      estimatedBudget: run.job.estimated_budget ?? null,
      dealValue: run.job.deal_value ?? null,
      timeline: run.job.timeline ?? null,
      painPoints: run.job.pain_points ?? [],
      buyingSignals: run.job.buying_signals ?? [],
    });
    setAgentStatus("Loaded saved run. Fetching contacts & outreach history…");

    try {
      const [cRes, oRes] = await Promise.all([
        fetch(`/api/agent/runs/${encodeURIComponent(run.id)}/contacts`, { cache: "no-store" }),
        fetch(`/api/agent/runs/${encodeURIComponent(run.id)}/outreach`, { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const cData = (await cRes.json()) as { contacts?: AgentContact[]; linkedinSearchUrl?: string | null };
        setContacts(cData.contacts ?? []);
        setLinkedinSearchUrl(cData.linkedinSearchUrl ?? null);
      }
      if (oRes.ok) {
        const oData = (await oRes.json()) as { outreach?: AgentOutreach[] };
        setOutreachItems(oData.outreach ?? []);
      }
      setAgentStatus(
        run.status === "reviewed"
          ? "Loaded saved contacts and outreach drafts."
          : "Review the saved details and confirm to discover contacts.",
      );
    } catch {
      setAgentStatus("Loaded saved details.");
    }
  };

  // Profile & settings persistence helpers
  const saveProfileToWorkspace = async (next: UserProfile | SalesProfile) => {
    setProfileSaveMessage("");
    setProfileSaveError("");
    if (mode === "project_sales") setSalesProfile(next as SalesProfile);
    else setJobProfile(next as UserProfile);

    window.localStorage.setItem(`happpy-profile:${mode}:${userId}`, JSON.stringify(next));
    try {
      const res = await fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resource: "profile", mode, data: next }),
      });
      if (!res.ok) {
        setProfileSaveMessage("Saved locally (run SQL migration for cloud sync).");
        return;
      }
      setProfileSaveMessage("Profile saved to your account.");
    } catch {
      setProfileSaveMessage("Saved locally in this browser.");
    }
  };

  const saveSettingsToWorkspace = async (msg: string) => {
    setConfigureSaveMessage("");
    setConfigureSaveError("");
    window.localStorage.setItem(`happpy-settings:${mode}:${userId}`, JSON.stringify(settings));
    try {
      const res = await fetch("/api/workspace", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resource: "settings", mode, data: settings }),
      });
      if (!res.ok) {
        setConfigureSaveMessage(`${msg} (Saved locally — apply SQL migration for cloud sync.)`);
        return;
      }
      setConfigureSaveMessage(msg);
    } catch {
      setConfigureSaveError("Could not reach server; saved locally in this browser.");
    }
  };

  // Save opportunity to DB
  const handleSaveOpportunity = async (
    item: Omit<Opportunity, "id" | "logo" | "postedAt" | "status" | "score"> | Opportunity,
  ) => {
    const tempOpp: Opportunity = {
      id: "id" in item ? item.id : crypto.randomUUID(),
      logo: item.company.charAt(0).toUpperCase() || "O",
      postedAt: "postedAt" in item ? item.postedAt : "Today",
      status: "Saved",
      score: "score" in item ? item.score : 0,
      ...item,
      isPersisted: true,
    };
    setSavedOpportunities((prev) => [tempOpp, ...prev]);
    setShowAddModal(false);
    showToast(`Saved "${item.title}" to workspace.`);

    try {
      const res = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resource: "opportunity", mode, item: tempOpp }),
      });
      const data = (await res.json()) as { item?: Record<string, unknown> };
      if (res.ok && data.item) {
        const persisted = mapDbOpportunity(data.item, mode);
        setSavedOpportunities((prev) => prev.map((o) => (o.id === tempOpp.id ? persisted : o)));
      }
    } catch {
      // Kept in memory
    }
  };

  // Activity tracking CRUD
  const addActivityItem = async (partial: Omit<ActivityItem, "id" | "logo">) => {
    const temp: ActivityItem = {
      ...partial,
      id: crypto.randomUUID(),
      logo: partial.company.charAt(0).toUpperCase() || "O",
    };
    setActivities((prev) => [temp, ...prev]);
    showToast(`Added ${partial.company} to ${mode === "project_sales" ? "Sales Pipeline" : "My Activity"}.`);
    try {
      const res = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resource: "activity", mode, item: temp }),
      });
      const data = (await res.json()) as { item?: Record<string, unknown> };
      if (res.ok && data.item) {
        const persisted = mapDbActivity(data.item, mode);
        setActivities((prev) => prev.map((a) => (a.id === temp.id ? persisted : a)));
      }
    } catch {
      // Kept locally
    }
  };

  const handleUpdateActivity = async (id: string, updates: Partial<ActivityItem>) => {
    setActivities((prev) => prev.map((item) => (item.id === id ? { ...item, ...updates } : item)));
    try {
      await fetch("/api/workspace", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resource: "activity", id, updates }),
      });
    } catch {
      // Optimistic state kept
    }
  };

  const handleDeleteActivity = async (id: string) => {
    setActivities((prev) => prev.filter((item) => item.id !== id));
    try {
      await fetch(`/api/workspace?resource=activity&id=${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch {
      // Ignore
    }
  };

  const combinedOpportunities = [...savedOpportunities, ...marketplaceJobs];
  const queuedActivities = activities.filter((a) => a.status === "Pending" && a.upcomingFollowUp);
  const displayName = mode === "project_sales" ? salesProfile.agencyName || salesProfile.fullName : jobProfile.fullName;
  const formattedToday = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const navHeadingMap: Record<NavKey, string> = {
    Overview: "Overview",
    Opportunities: mode === "project_sales" ? "Leads & Projects" : "Jobs",
    Activity: mode === "project_sales" ? "Sales Pipeline" : "My Activity",
    Profile: mode === "project_sales" ? "Services & ICP" : "Profile",
    Configure: "Configure",
  };

  return (
    <main className="app-shell" data-mode={mode}>
      <Sidebar
        mode={mode}
        onModeChange={handleModeChange}
        activeNav={activeNav}
        onNavChange={setActiveNav}
        displayName={displayName}
        onOpenHelp={() => setShowHelpModal(true)}
      />

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">{formattedToday}</p>
            <h1>{navHeadingMap[activeNav]}</h1>
          </div>
          <div className="top-actions">
            <span className="mode-pill">
              {mode === "project_sales" ? "Project Sales" : "Job Search"}
            </span>
            <button
              type="button"
              className="icon-button"
              aria-label="Follow-up reminders"
              onClick={() => {
                setActiveNav("Activity");
                setActivityTab("Upcoming Follow-Ups");
              }}
            >
              <Bell size={19} />
            </button>
          </div>
        </header>

        {migrationBanner && (
          <div className="migration-banner" role="note">
            <strong>Database update available:</strong> {migrationBanner}
          </div>
        )}
        {toast && (
          <div className="workspace-toast" role="status">{toast}</div>
        )}

        <div className="content">
          {activeNav === "Overview" ? (
            <OverviewView
              mode={mode}
              jobProfile={jobProfile}
              salesProfile={salesProfile}
              runs={storedRuns}
              activities={activities}
              opportunities={combinedOpportunities}
              marketplaceLoading={marketplaceLoading}
              marketplaceError={marketplaceError}
              marketplaceMessage={marketplaceMessage}
              onRefreshMarketplace={() => setMarketplaceRefreshKey((k) => k + 1)}
              onQuickLaunch={async (targetUrl) => {
                const detected = detectPlatformFromUrl(targetUrl) ?? "Web";
                await startAgent(targetUrl, detected, "");
              }}
              onNavigateOpportunities={(sec) => {
                setActiveNav("Opportunities");
                setOppSection(sec);
              }}
              onNavigateActivity={(opts) => {
                setActiveNav("Activity");
                setActivityTab(opts?.tab ?? "All Activity");
                setActivityRunByFilter(opts?.runBy ?? "All");
                setActivityStatusFilter(opts?.status ?? "All statuses");
                setActivityPositiveOnly(opts?.positiveOnly ?? false);
              }}
              onSaveOpportunity={handleSaveOpportunity}
              onOpenOutreach={(opp) => setQuickOutreachOpp(opp)}
              onResumeRun={handleResumeRun}
            />
          ) : activeNav === "Opportunities" ? (
            <OpportunitiesView
              mode={mode}
              section={oppSection}
              onSectionChange={setOppSection}
              opportunities={combinedOpportunities}
              marketplaceLoading={marketplaceLoading}
              marketplaceError={marketplaceError}
              marketplaceMessage={marketplaceMessage}
              onRefreshMarketplace={() => setMarketplaceRefreshKey((k) => k + 1)}
              onOpenAddModal={() => setShowAddModal(true)}
              onSaveOpportunity={handleSaveOpportunity}
              onOpenOutreach={(opp) => setQuickOutreachOpp(opp)}
              onAnalyzeFromCard={(opp) => {
                const detected = detectPlatformFromUrl(opp.jobUrl) ?? "Web";
                void startAgent(opp.jobUrl, detected, opp.description);
              }}
              queuedActivities={queuedActivities}
              runAgentProps={{
                selectedPlatform,
                onSelectPlatform: setSelectedPlatform,
                url: agentUrl,
                onUrlChange: setAgentUrl,
                description: agentDescription,
                onDescriptionChange: setAgentDescription,
                pending: agentPending,
                error: agentError,
                status: agentStatus,
                analysis,
                onAnalysisChange: setAnalysis,
                executionId,
                reviewConfirmed,
                contacts,
                onContactsChange: setContacts,
                outreachItems,
                onOutreachChange: setOutreachItems,
                linkedinSearchUrl,
                storedRuns,
                runsLoading,
                runsError,
                jobProfile,
                salesProfile,
                settings,
                onRunSubmit: (e) => {
                  e.preventDefault();
                  void startAgent(agentUrl.trim(), selectedPlatform, agentDescription);
                },
                onConfirmAndDiscover: handleConfirmAndDiscover,
                onRefreshContacts: handleRefreshContacts,
                onResumeRun: handleResumeRun,
                onTrackInPipeline: (a, execId, sourceUrl) => {
                  void addActivityItem({
                    mode,
                    executionId: execId,
                    jobTitle: a.title || "Untitled",
                    company: a.company || "Company",
                    opportunityUrl: sourceUrl,
                    runBy: "Agent",
                    runType: "Manual",
                    status: "Pending",
                    pipelineStage: mode === "project_sales" ? "new_lead" : "saved",
                    reachedOut: false,
                    lastActivityDate: new Date().toISOString().slice(0, 10),
                    referralStatus: mode === "project_sales" ? "Not pitched" : "Pending",
                    upcomingFollowUp: true,
                    hasResponse: false,
                    responseSentiment: null,
                    reminder: false,
                    dealValue: a.dealValue,
                    notes: a.fitNotes || a.summary || null,
                  });
                },
              }}
            />
          ) : activeNav === "Activity" ? (
            <ActivityView
              mode={mode}
              activities={activities}
              tab={activityTab}
              onTabChange={setActivityTab}
              runByFilter={activityRunByFilter}
              onRunByFilterChange={setActivityRunByFilter}
              statusFilter={activityStatusFilter}
              onStatusFilterChange={setActivityStatusFilter}
              positiveOnly={activityPositiveOnly}
              onPositiveOnlyChange={setActivityPositiveOnly}
              onUpdateActivity={handleUpdateActivity}
              onDeleteActivity={handleDeleteActivity}
              onPasteLinkRun={async (targetUrl) => {
                const detected = detectPlatformFromUrl(targetUrl) ?? "Web";
                await startAgent(targetUrl, detected, "");
              }}
              currency={salesProfile.currency}
            />
          ) : activeNav === "Profile" ? (
            <ProfileView
              mode={mode}
              jobProfile={jobProfile}
              salesProfile={salesProfile}
              onSaveJobProfile={saveProfileToWorkspace}
              onSaveSalesProfile={saveProfileToWorkspace}
              saveMessage={profileSaveMessage}
              saveError={profileSaveError}
            />
          ) : (
            <ConfigureView
              mode={mode}
              settings={settings}
              onUpdateSettings={(updates) => {
                setSettings((curr) => ({ ...curr, ...updates }));
                setConfigureSaveMessage("");
                setConfigureSaveError("");
              }}
              onSaveSettings={saveSettingsToWorkspace}
              saveMessage={configureSaveMessage}
              saveError={configureSaveError}
            />
          )}
        </div>
      </section>

      {showAddModal && (
        <AddOpportunityModal
          mode={mode}
          onClose={() => setShowAddModal(false)}
          onSubmit={handleSaveOpportunity}
        />
      )}

      {showHelpModal && <HelpModal onClose={() => setShowHelpModal(false)} />}

      {quickOutreachOpp && (
        <QuickOutreachModal
          mode={mode}
          opportunity={quickOutreachOpp}
          initialSubject={fillTemplate(settings.gmailTemplateSubject, {
            mode,
            opportunity: quickOutreachOpp,
            jobProfile,
            salesProfile,
          })}
          initialBody={templateAsText(
            fillTemplate(settings.gmailTemplateMessage, {
              mode,
              opportunity: quickOutreachOpp,
              jobProfile,
              salesProfile,
            }),
          )}
          onClose={() => setQuickOutreachOpp(null)}
          onSent={(recipient, _subject, _body, markSent) => {
            if (!markSent) return;
            void addActivityItem({
              mode,
              jobTitle: quickOutreachOpp.title,
              company: quickOutreachOpp.company,
              opportunityUrl: quickOutreachOpp.jobUrl || null,
              contactEmail: recipient,
              runBy: mode === "project_sales" ? "Manual" : "Referral",
              runType: "Manual",
              status: "Pending",
              pipelineStage: mode === "project_sales" ? "contacted" : "referred",
              reachedOut: true,
              lastActivityDate: new Date().toISOString().slice(0, 10),
              referralStatus: mode === "project_sales" ? "Pitched" : "Requested",
              upcomingFollowUp: true,
              hasResponse: false,
              responseSentiment: null,
              reminder: false,
              dealValue: quickOutreachOpp.dealValue ?? null,
            });
          }}
        />
      )}
    </main>
  );
}
