"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AuthGate } from "@/components/auth-gate";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileText,
  FolderSearch,
  LayoutDashboard,
  Mail,
  MapPin,
  Plus,
  Search,
  Save,
  Send,
  Settings,
  Sparkles,
  TrendingUp,
  Upload,
  Users,
  UserRound,
  X,
} from "lucide-react";

type JobPlatform = "LinkedIn" | "Naukri" | "Indeed" | "Himalayas";
type JobSource = JobPlatform;

type JobAnalysis = {
  title: string | null;
  company: string | null;
  location: string | null;
  employmentType: string | null;
  experience: string | null;
  description: string;
  requiredSkills: string[];
  summary: string;
};

type AgentContact = {
  id: string;
  full_name: string;
  email: string;
  job_title: string | null;
  department: string | null;
  seniority: string | null;
  linkedin_url: string | null;
  email_status: string;
  email_confidence: number;
  relevance_score: number;
  provider: string;
};

type OutreachTemplateContext = {
  executionId: string;
  contact: AgentContact;
  job: {
    title: string;
    company: string;
    location: string;
  };
};

type PendingLinkedInJobRequest = {
  requestId: string;
  timeoutId: number;
  resolve: (description: string) => void;
  reject: (error: Error) => void;
};

type StoredAgentRun = {
  id: string;
  submitted_url: string;
  source_platform: JobPlatform;
  status: string;
  started_at: string;
  completed_at: string | null;
  error_message: string | null;
  job: {
    title: string | null;
    company: string | null;
    location: string | null;
    employment_type: string | null;
    experience: string | null;
    description: string;
    summary: string;
    required_skills: string[];
  } | null;
  stages: Array<{
    stage_key: string;
    status: string;
    started_at: string;
    completed_at: string | null;
    error_message: string | null;
  }>;
};

type Job = {
  id: number | string;
  title: string;
  company: string;
  location: string;
  experience: string;
  employmentType: string;
  description: string;
  requiredSkills: string[];
  categories?: string[];
  jobUrl: string;
  sourceUrl?: string;
  logoUrl?: string;
  postedAt: string;
  platform: JobSource;
  score: number;
  status: string;
  logo: string;
  publishedAt?: number;
};

type ActivityRunBy = "Referral" | "Agent";
type ActivityRunType = "Auto" | "Manual";
type ActivityStatus = "Completed" | "Pending";
type AgentProgressStatus = "pending" | "in_progress" | "completed" | "failed";

type JobActivity = {
  id: number;
  jobTitle: string;
  company: string;
  logo: string;
  runBy: ActivityRunBy;
  runType: ActivityRunType;
  status: ActivityStatus;
  reachedOut: boolean;
  lastActivityDate: string;
  referralStatus: string;
  upcomingFollowUp: boolean;
  hasResponse: boolean;
  responseSentiment: "Positive" | "Other" | null;
  reminder: boolean;
};

type ActivityTab = "All Activity" | "Upcoming Follow-Ups" | "Responses" | "Reminder Alerts";
type ConfigureTab = "Auto Reply" | "Message Templates" | "Connected Accounts" | "Auto Run";
type AgentWorkflowStep = { key: string; label: string; status: AgentProgressStatus };
type TemplateMode = "Template 1" | "Write Your Own";
type OutreachMode = "Auto" | "Manual";

type ConfigureSettings = {
  autoReplyEnabled: boolean;
  autoReplyDelayHours: number;
  autoReplyTopics: string[];
  gmailTemplateMode: TemplateMode;
  gmailTemplateSubject: string;
  gmailTemplateMessage: string;
  linkedinTemplateMode: TemplateMode;
  linkedinTemplateMessage: string;
  gmailOutreachEnabled: boolean;
  linkedinOutreachEnabled: boolean;
  gmailFollowUpsEnabled: boolean;
  linkedinFollowUpsEnabled: boolean;
  autoRunEnabled: boolean;
  outreachMode: OutreachMode;
};

const autoReplyTopics = [
  "Talent Details",
  "Email Source",
  "Application Next Step",
  "Resume / CV",
  "Job Details",
  "Connect Further",
  "Confirmations",
  "Assessments",
];

const configureStorageKey = "happpy-agent-configuration";
const configureStorageKeyForUser = (userId: string) => `${configureStorageKey}:${userId}`;

const defaultConfigureSettings: ConfigureSettings = {
  autoReplyEnabled: false,
  autoReplyDelayHours: 1,
  autoReplyTopics: [],
  gmailTemplateMode: "Template 1",
  gmailTemplateSubject: "Interest in {{job_title}} at {{company}}",
  gmailTemplateMessage:
    "<p>Hi {{first_name}},</p><p>I’m interested in the {{job_title}} opportunity at {{company}}. My experience and skills look like a strong match, and I’d love to connect.</p><p>Best,<br>{{name}}</p>",
  linkedinTemplateMode: "Template 1",
  linkedinTemplateMessage:
    "<p>Hi, I’m interested in the {{job_title}} role at {{company}}. I’d love to connect and learn more about the opportunity.</p>",
  gmailOutreachEnabled: false,
  linkedinOutreachEnabled: false,
  gmailFollowUpsEnabled: false,
  linkedinFollowUpsEnabled: false,
  autoRunEnabled: false,
  outreachMode: "Auto",
};

function isConfigureSettings(value: unknown): value is ConfigureSettings {
  if (!value || typeof value !== "object") return false;
  const settings = value as Record<keyof ConfigureSettings, unknown>;
  return (
    typeof settings.autoReplyEnabled === "boolean" &&
    typeof settings.autoReplyDelayHours === "number" &&
    Number.isInteger(settings.autoReplyDelayHours) &&
    settings.autoReplyDelayHours >= 1 &&
    settings.autoReplyDelayHours <= 24 &&
    Array.isArray(settings.autoReplyTopics) &&
    settings.autoReplyTopics.every(
      (topic) => typeof topic === "string" && autoReplyTopics.includes(topic),
    ) &&
    (settings.gmailTemplateMode === "Template 1" || settings.gmailTemplateMode === "Write Your Own") &&
    typeof settings.gmailTemplateSubject === "string" &&
    typeof settings.gmailTemplateMessage === "string" &&
    (settings.linkedinTemplateMode === "Template 1" || settings.linkedinTemplateMode === "Write Your Own") &&
    typeof settings.linkedinTemplateMessage === "string" &&
    typeof settings.gmailOutreachEnabled === "boolean" &&
    typeof settings.linkedinOutreachEnabled === "boolean" &&
    typeof settings.gmailFollowUpsEnabled === "boolean" &&
    typeof settings.linkedinFollowUpsEnabled === "boolean" &&
    typeof settings.autoRunEnabled === "boolean" &&
    (settings.outreachMode === "Auto" || settings.outreachMode === "Manual")
  );
}

const safeTemplateTags = new Set(["P", "DIV", "BR", "STRONG", "B", "EM", "I", "U", "UL", "OL", "LI"]);

function sanitizeTemplateMarkup(markup: string) {
  const parsed = new DOMParser().parseFromString(markup, "text/html");
  const sanitizeChildren = (parent: ParentNode) => {
    Array.from(parent.childNodes).forEach((node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const element = node as HTMLElement;
      if (!safeTemplateTags.has(element.tagName)) {
        element.replaceWith(parsed.createTextNode(element.textContent ?? ""));
        return;
      }
      Array.from(element.attributes).forEach((attribute) => element.removeAttribute(attribute.name));
      sanitizeChildren(element);
    });
  };
  sanitizeChildren(parsed.body);
  return parsed.body.innerHTML;
}

function templateAsText(markup: string) {
  return markup
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/div>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .trim();
}

function fillTemplate(
  template: string,
  job: Pick<Job, "title" | "company" | "location">,
  profile: UserProfile,
  recipientName?: string,
) {
  const firstName = recipientName?.trim().split(/\s+/)[0]
    || profile.fullName.trim().split(/\s+/)[0]
    || "there";
  return template.replace(/\{\{\s*(job_title|company|location|first_name|name)\s*\}\}/gi, (_match, field: string) => {
    const values: Record<string, string> = {
      job_title: job.title,
      company: job.company,
      location: job.location,
      first_name: firstName,
      name: profile.fullName,
    };
    return values[field.toLowerCase()] ?? "";
  });
}

function RichTextEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastEmittedValue = useRef<string | null>(null);

  useEffect(() => {
    const sanitizedValue = sanitizeTemplateMarkup(value);
    if (lastEmittedValue.current === sanitizedValue) {
      lastEmittedValue.current = null;
      return;
    }
    if (editorRef.current && editorRef.current.innerHTML !== sanitizedValue) {
      editorRef.current.innerHTML = sanitizedValue;
    }
  }, [value]);

  return (
    <div
      ref={editorRef}
      className="configure-rich-editor"
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label="Template message rich text editor"
      onInput={(event) => {
        const sanitizedValue = sanitizeTemplateMarkup(event.currentTarget.innerHTML);
        lastEmittedValue.current = sanitizedValue;
        onChange(sanitizedValue);
      }}
    />
  );
}

function AgentWorkflowSteps({ steps }: { steps: AgentWorkflowStep[] }) {
  return (
    <ol className="agent-workflow-progress" aria-label="Agent workflow progress">
      {steps.map((step) => (
        <li className={`agent-workflow-step state-${step.status}`} key={step.key}>
          <span className="agent-step-indicator" aria-hidden="true">
            {step.status === "completed"
              ? <Check size={14} />
              : step.status === "failed"
                ? <X size={12} />
                : step.status === "in_progress"
                  ? <span className="agent-step-spinner" />
                  : <span className="agent-step-pending-dot" />}
          </span>
          <strong>{step.label}</strong>
          <span className="agent-step-status">
            {step.status === "in_progress"
              ? "In Progress"
              : step.status === "completed"
                ? "Completed"
                : step.status === "failed"
                  ? "Failed"
                  : "Pending"}
          </span>
        </li>
      ))}
    </ol>
  );
}

const jobPlatformDomains: Record<JobPlatform, string> = {
  LinkedIn: "linkedin.com",
  Naukri: "naukri.com",
  Indeed: "indeed.com",
  Himalayas: "himalayas.app",
};

function isJobPlatformUrl(rawUrl: string, platform: JobPlatform) {
  try {
    const url = new URL(rawUrl);
    const domain = jobPlatformDomains[platform];
    const path = url.pathname.toLowerCase();
    const validPath = platform === "LinkedIn" || platform === "Himalayas"
      ? path.includes("/jobs/")
      : path.includes("job");
    return (
      url.protocol === "https:" &&
      (url.hostname === domain || url.hostname.endsWith(`.${domain}`)) &&
      validPath
    );
  } catch {
    return false;
  }
}

function normalizeRoleText(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function isJobAnalysis(value: unknown): value is JobAnalysis {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const optionalTextFields = ["title", "company", "location", "employmentType", "experience"];
  return (
    optionalTextFields.every((field) => record[field] === null || typeof record[field] === "string") &&
    typeof record.description === "string" &&
    Array.isArray(record.requiredSkills) &&
    record.requiredSkills.every((skill) => typeof skill === "string") &&
    typeof record.summary === "string"
  );
}

function isAgentContact(value: unknown): value is AgentContact {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.full_name === "string" &&
    typeof record.email === "string" &&
    (record.job_title === null || typeof record.job_title === "string") &&
    (record.department === null || typeof record.department === "string") &&
    (record.seniority === null || typeof record.seniority === "string") &&
    (record.linkedin_url === null || typeof record.linkedin_url === "string") &&
    typeof record.email_status === "string" &&
    typeof record.email_confidence === "number" &&
    typeof record.relevance_score === "number" &&
    typeof record.provider === "string"
  );
}

function buildPlatformSearchLinks(query: string, location: string) {
  const cleanQuery = query.trim() || "Software Engineer";
  const cleanLocation = location.trim();
  const naukriSlug = cleanQuery
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const isIndia = /india|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|noida|gurgaon/i.test(cleanLocation);
  const indeedHost = isIndia ? "https://in.indeed.com" : "https://www.indeed.com";

  const linkedInUrl = new URL("https://www.linkedin.com/jobs/search/");
  linkedInUrl.searchParams.set("keywords", cleanQuery);
  if (cleanLocation) linkedInUrl.searchParams.set("location", cleanLocation);

  const naukriUrl = new URL(`https://www.naukri.com/${naukriSlug || "jobs"}-jobs`);
  naukriUrl.searchParams.set("k", cleanQuery);
  if (cleanLocation) naukriUrl.searchParams.set("l", cleanLocation);

  const indeedUrl = new URL(`${indeedHost}/jobs`);
  indeedUrl.searchParams.set("q", cleanQuery);
  if (cleanLocation) indeedUrl.searchParams.set("l", cleanLocation);

  return [
    { platform: "LinkedIn" as const, url: linkedInUrl.toString() },
    { platform: "Naukri" as const, url: naukriUrl.toString() },
    { platform: "Indeed" as const, url: indeedUrl.toString() },
  ];
}

function isMarketplaceJob(value: unknown): value is Job {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.title === "string" &&
    typeof record.company === "string" &&
    typeof record.location === "string" &&
    typeof record.experience === "string" &&
    typeof record.employmentType === "string" &&
    typeof record.description === "string" &&
    Array.isArray(record.requiredSkills) &&
    record.requiredSkills.every((skill) => typeof skill === "string") &&
    Array.isArray(record.categories) &&
    record.categories.every((category) => typeof category === "string") &&
    typeof record.jobUrl === "string" &&
    typeof record.sourceUrl === "string" &&
    (record.logoUrl === undefined || typeof record.logoUrl === "string") &&
    typeof record.postedAt === "string" &&
    (record.platform === "Himalayas" ||
      record.platform === "LinkedIn" ||
      record.platform === "Indeed" ||
      record.platform === "Naukri") &&
    typeof record.score === "number" &&
    typeof record.status === "string" &&
    typeof record.logo === "string"
  );
}

function isStoredAgentRun(value: unknown): value is StoredAgentRun {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const job = record.job;
  const isValidJob =
    job === null ||
    (typeof job === "object" &&
      !Array.isArray(job) &&
      ["title", "company", "location", "employment_type", "experience"].every(
        (field) => (job as Record<string, unknown>)[field] === null || typeof (job as Record<string, unknown>)[field] === "string",
      ) &&
      typeof (job as Record<string, unknown>).description === "string" &&
      typeof (job as Record<string, unknown>).summary === "string" &&
      Array.isArray((job as Record<string, unknown>).required_skills) &&
      ((job as Record<string, unknown>).required_skills as unknown[]).every((skill) => typeof skill === "string"));
  return (
    typeof record.id === "string" &&
    typeof record.submitted_url === "string" &&
    (record.source_platform === "LinkedIn" || record.source_platform === "Naukri" || record.source_platform === "Indeed" || record.source_platform === "Himalayas") &&
    typeof record.status === "string" &&
    typeof record.started_at === "string" &&
    (record.completed_at === null || typeof record.completed_at === "string") &&
    (record.error_message === null || typeof record.error_message === "string") &&
    isValidJob &&
    Array.isArray(record.stages) &&
    record.stages.every((stage) =>
      typeof stage === "object" &&
      stage !== null &&
      !Array.isArray(stage) &&
      typeof (stage as Record<string, unknown>).stage_key === "string" &&
      typeof (stage as Record<string, unknown>).status === "string" &&
      typeof (stage as Record<string, unknown>).started_at === "string" &&
      ((stage as Record<string, unknown>).completed_at === null || typeof (stage as Record<string, unknown>).completed_at === "string") &&
      ((stage as Record<string, unknown>).error_message === null || typeof (stage as Record<string, unknown>).error_message === "string"),
    )
  );
}

function isStoredAgentStage(value: unknown): value is StoredAgentRun["stages"][number] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const stage = value as Record<string, unknown>;
  return (
    typeof stage.stage_key === "string" &&
    typeof stage.status === "string" &&
    typeof stage.started_at === "string" &&
    (stage.completed_at === null || typeof stage.completed_at === "string") &&
    (stage.error_message === null || typeof stage.error_message === "string")
  );
}

function formatActivityDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

type UserProfile = {
  resumeLink: string;
  fullName: string;
  linkedinProfile: string;
  phoneNumber: string;
  currentRole: string;
  experienceYears: string;
  experienceMonths: string;
  noticePeriod: string;
  currentCtc: string;
  expectedCtc: string;
  preferredLocations: string[];
  openTo: string;
  skills: string[];
  jobTitles: string;
  companyTypes: string[];
  anyCompanyType: boolean;
};

const profileStorageKey = "happpy-user-profile";
const profileStorageKeyForUser = (userId: string) => `${profileStorageKey}:${userId}`;
const profileChangeEvent = "happpy-profile-change";
const storageReadError = "__happpy_profile_storage_error__";

const initialProfile: UserProfile = {
  resumeLink: "",
  fullName: "",
  linkedinProfile: "",
  phoneNumber: "",
  currentRole: "",
  experienceYears: "",
  experienceMonths: "",
  noticePeriod: "",
  currentCtc: "",
  expectedCtc: "",
  preferredLocations: [],
  openTo: "Both",
  skills: [],
  jobTitles: "",
  companyTypes: [],
  anyCompanyType: true,
};

function deriveNameFromEmail(email: string) {
  const local = email.split("@")[0]?.trim() ?? "";
  if (!local) return "Your Profile";
  return local
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

function buildDefaultProfile(userEmail: string): UserProfile {
  return {
    ...initialProfile,
    fullName: deriveNameFromEmail(userEmail),
  };
}

type SalesProject = {
  id: string;
  title: string;
  company: string;
  category: string;
  engagementType: string;
  location: string;
  compensation: string;
  description: string;
  skills: string[];
  sourceUrl: string;
  sourcePlatform: "Himalayas" | "Remotive" | "Custom";
  postedAt: string;
  pitchAngle: string;
  relevanceScore: number;
};

type SalesLeadStage = "New Lead" | "Contacted" | "Proposal Sent" | "Won" | "Archived";

type SavedSalesLead = SalesProject & {
  stage: SalesLeadStage;
  notes: string;
  contactEmail: string;
  savedAt: string;
};

const salesPipelineStorageKeyForUser = (userId: string) => `happpy-sales-pipeline:${userId}`;

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isUserProfile(value: unknown): value is UserProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as Record<keyof UserProfile, unknown>;
  return (
    typeof profile.resumeLink === "string" &&
    typeof profile.fullName === "string" &&
    typeof profile.linkedinProfile === "string" &&
    typeof profile.phoneNumber === "string" &&
    typeof profile.currentRole === "string" &&
    typeof profile.experienceYears === "string" &&
    typeof profile.experienceMonths === "string" &&
    typeof profile.noticePeriod === "string" &&
    typeof profile.currentCtc === "string" &&
    typeof profile.expectedCtc === "string" &&
    isStringArray(profile.preferredLocations) &&
    typeof profile.openTo === "string" &&
    isStringArray(profile.skills) &&
    typeof profile.jobTitles === "string" &&
    isStringArray(profile.companyTypes) &&
    typeof profile.anyCompanyType === "boolean"
  );
}

function subscribeToProfile(onChange: () => void, storageKey: string) {
  window.addEventListener(profileChangeEvent, onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(profileChangeEvent, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function getProfileSnapshot(storageKey: string) {
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    return storageReadError;
  }
}

function parseProfileSnapshot(snapshot: string | null): UserProfile | null {
  if (!snapshot || snapshot === storageReadError) return null;
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (isUserProfile(parsed)) return parsed;
    if (!parsed || typeof parsed !== "object") return null;

    const previousProfile = parsed as Record<string, unknown>;
    if (
      typeof previousProfile.fullName !== "string" ||
      typeof previousProfile.preferredRoles !== "string" ||
      typeof previousProfile.preferredLocations !== "string"
    ) {
      return null;
    }

    return {
      ...initialProfile,
      fullName: previousProfile.fullName,
      currentRole:
        typeof previousProfile.headline === "string"
          ? previousProfile.headline
          : initialProfile.currentRole,
      preferredLocations:
        previousProfile.preferredLocations === "Bengaluru, India, Remote"
          ? ["Bengaluru, India", "Remote"]
          : previousProfile.preferredLocations
              .split(",")
              .map((location) => location.trim())
              .filter(Boolean),
      jobTitles: previousProfile.preferredRoles,
      anyCompanyType: true,
      openTo:
        previousProfile.workMode === "Remote"
          ? "Remote"
          : previousProfile.workMode === "On-site"
            ? "On-site"
            : "Both",
    };
  } catch {
    return null;
  }
}

const jobTitleOptions = [
  "Software Engineer",
  "Frontend Developer",
  "Backend Developer",
  "Full Stack Developer",
  "Mobile App Developer",
  "DevOps Engineer",
  "Cloud Engineer",
  "Data Analyst",
  "Data Scientist",
  "Machine Learning Engineer",
  "Product Manager",
  "Project Manager",
  "Business Analyst",
  "Product Designer",
  "UX Designer",
  "UI Designer",
  "UX Researcher",
  "QA Engineer",
  "Cybersecurity Analyst",
  "IT Support Specialist",
  "Sales Executive",
  "Account Manager",
  "Business Development Manager",
  "Marketing Manager",
  "Digital Marketing Specialist",
  "Content Writer",
  "Customer Success Manager",
  "Human Resources Manager",
  "Recruiter",
  "Finance Analyst",
  "Accountant",
  "Operations Manager",
  "Graphic Designer",
  "Teacher",
  "Consultant",
  "Other",
];

const locationOptions = [
  "Bengaluru, India",
  "Hyderabad, India",
  "Mumbai, India",
  "Delhi NCR, India",
  "Chennai, India",
  "Pune, India",
  "Kolkata, India",
  "Ahmedabad, India",
  "Gurugram, India",
  "Noida, India",
  "Remote",
  "Anywhere in India",
];

const skillOptions = [
  "Communication",
  "Leadership",
  "Problem solving",
  "Project management",
  "Agile",
  "Product management",
  "Product strategy",
  "Figma",
  "UX design",
  "UI design",
  "User research",
  "Prototyping",
  "Data analysis",
  "SQL",
  "Python",
  "JavaScript",
  "React",
  "Cloud computing",
  "Sales",
  "Marketing",
  "Customer success",
];

function SearchableInput({
  label,
  name,
  value,
  options,
  placeholder,
}: {
  label: string;
  name: string;
  value: string;
  options: string[];
  placeholder: string;
}) {
  const [query, setQuery] = useState(value);
  const [isOpen, setIsOpen] = useState(false);
  const matches = options
    .filter((option) => option.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 10);

  return (
    <div className="searchable-field">
      <label htmlFor={name}>{label}</label>
      <div className="searchable-control">
        <Search size={16} aria-hidden="true" />
        <input
          id={name}
          name={name}
          required
          value={query}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setIsOpen(false)}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setIsOpen(false);
          }}
          placeholder={placeholder}
          autoComplete="off"
        />
        {isOpen && matches.length > 0 && (
          <div className="search-options" role="listbox" aria-label={`${label} suggestions`}>
            {matches.map((option) => (
              <button
                type="button"
                role="option"
                aria-selected={query === option}
                key={option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setQuery(option);
                  setIsOpen(false);
                }}
              >
                {option}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SearchableMultiSelect({
  name,
  label,
  initialValues,
  options,
  placeholder,
}: {
  name: string;
  label: string;
  initialValues: string[];
  options: string[];
  placeholder: string;
}) {
  const [selectedValues, setSelectedValues] = useState(initialValues);
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const matches = options
    .filter(
      (option) =>
        option.toLowerCase().includes(normalizedQuery) &&
        !selectedValues.some((selected) => selected.toLowerCase() === option.toLowerCase()),
    )
    .slice(0, 8);

  const addValue = (value: string) => {
    const trimmedValue =
      options.find((option) => option.toLowerCase() === value.trim().toLowerCase()) ?? value.trim();
    if (
      trimmedValue &&
      !selectedValues.some((selected) => selected.toLowerCase() === trimmedValue.toLowerCase())
    ) {
      setSelectedValues((current) => [...current, trimmedValue]);
    }
    setQuery("");
    setIsOpen(false);
  };

  return (
    <div className="multi-select-field">
      <label htmlFor={`${name}-search`}>{label}</label>
      <div className="multi-select-control">
        <div className="multi-select-search">
          <Search size={16} aria-hidden="true" />
          <input
            id={`${name}-search`}
            value={query}
            onFocus={() => setIsOpen(true)}
            onBlur={() => setIsOpen(false)}
            onChange={(event) => {
              setQuery(event.target.value);
              setIsOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && query.trim()) {
                event.preventDefault();
                addValue(query);
              }
            }}
            placeholder={placeholder}
            autoComplete="off"
          />
        </div>
        {normalizedQuery && isOpen && (
          <div className="search-options" role="listbox" aria-label={`${label} suggestions`}>
            {matches.map((option) => (
              <button
                type="button"
                role="option"
                aria-selected={selectedValues.includes(option)}
                key={option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => addValue(option)}
              >
                {option}
              </button>
            ))}
            {!matches.some((option) => option.toLowerCase() === normalizedQuery) &&
              !selectedValues.some((selected) => selected.toLowerCase() === normalizedQuery) && (
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => addValue(query)}
                >
                  Add “{query.trim()}”
                </button>
              )}
          </div>
        )}
        {selectedValues.length > 0 && (
          <div className="selected-values">
            {selectedValues.map((value) => (
              <span className="selection-chip" key={value}>
                {value}
                <button
                  type="button"
                  aria-label={`Remove ${value}`}
                  onClick={() =>
                    setSelectedValues((current) => current.filter((selected) => selected !== value))
                  }
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
        )}
        {selectedValues.map((value) => (
          <input type="hidden" name={name} value={value} key={`${name}-${value}`} />
        ))}
      </div>
    </div>
  );
}

function CompanyTypeSelection({
  initialTypes,
  initiallyOpenToAny,
}: {
  initialTypes: string[];
  initiallyOpenToAny: boolean;
}) {
  const [selectedTypes, setSelectedTypes] = useState(initialTypes);
  const [openToAny, setOpenToAny] = useState(initiallyOpenToAny);
  const companyTypes = ["MAANG", "Product", "StartUp", "Service", "Enterprise"];

  const toggleCompanyType = (companyType: string) => {
    setOpenToAny(false);
    setSelectedTypes((current) =>
      current.includes(companyType)
        ? current.filter((type) => type !== companyType)
        : [...current, companyType],
    );
  };

  return (
    <div className="company-targets">
      <label className="any-company-option">
        <input
          type="checkbox"
          checked={openToAny}
          onChange={(event) => {
            setOpenToAny(event.target.checked);
            if (event.target.checked) setSelectedTypes([]);
          }}
        />
        <span>
          <strong>Any company type</strong>
          <small>I’m focused on finding a job; company type doesn’t matter.</small>
        </span>
      </label>
      <div className="company-type-options">
        {companyTypes.map((companyType) => (
          <label key={companyType}>
            <input
              type="checkbox"
              checked={selectedTypes.includes(companyType)}
              onChange={() => toggleCompanyType(companyType)}
            />
            {companyType}
          </label>
        ))}
      </div>
      {selectedTypes.map((companyType) => (
        <input type="hidden" name="companyTypes" value={companyType} key={companyType} />
      ))}
      <input type="hidden" name="anyCompanyType" value={String(openToAny)} />
    </div>
  );
}

const initialActivities: JobActivity[] = [
  { id: 1, jobTitle: "Senior Product Designer", company: "Stripe", logo: "S", runBy: "Agent", runType: "Auto", status: "Completed", reachedOut: true, lastActivityDate: "2026-12-04", referralStatus: "Not applicable", upcomingFollowUp: false, hasResponse: true, responseSentiment: "Positive", reminder: false },
  { id: 2, jobTitle: "Lead UX Designer", company: "Airbnb", logo: "A", runBy: "Referral", runType: "Manual", status: "Pending", reachedOut: true, lastActivityDate: "2026-12-03", referralStatus: "Requested", upcomingFollowUp: true, hasResponse: false, responseSentiment: null, reminder: false },
  { id: 3, jobTitle: "Product Designer", company: "Linear", logo: "L", runBy: "Agent", runType: "Auto", status: "Pending", reachedOut: false, lastActivityDate: "2026-12-02", referralStatus: "Not applicable", upcomingFollowUp: true, hasResponse: false, responseSentiment: null, reminder: true },
  { id: 4, jobTitle: "Staff Product Designer", company: "Figma", logo: "F", runBy: "Referral", runType: "Manual", status: "Completed", reachedOut: true, lastActivityDate: "2026-12-01", referralStatus: "Referred", upcomingFollowUp: false, hasResponse: true, responseSentiment: "Positive", reminder: false },
  { id: 5, jobTitle: "Product Design Manager", company: "Atlassian", logo: "A", runBy: "Agent", runType: "Auto", status: "Pending", reachedOut: false, lastActivityDate: "2026-11-30", referralStatus: "Not applicable", upcomingFollowUp: false, hasResponse: false, responseSentiment: null, reminder: true },
];

function Dashboard({ userId, userEmail }: { userId: string; userEmail: string }) {
  const [marketplaceJobs, setMarketplaceJobs] = useState<Job[]>([]);
  const [userAddedJobs, setUserAddedJobs] = useState<Job[]>([]);
  const [jobMarketplaceLoading, setJobMarketplaceLoading] = useState(true);
  const [jobMarketplaceError, setJobMarketplaceError] = useState("");
  const [jobMarketplaceMessage, setJobMarketplaceMessage] = useState("");
  const [marketplaceRefreshKey, setMarketplaceRefreshKey] = useState(0);
  const [activities, setActivities] = useState(initialActivities);
  const [activeNav, setActiveNav] = useState("Overview");
  const [showAdd, setShowAdd] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [configureSettings, setConfigureSettings] = useState(defaultConfigureSettings);
  const [configureTab, setConfigureTab] = useState<ConfigureTab>("Auto Reply");
  const [templateChannel, setTemplateChannel] = useState<"Gmail" | "LinkedIn">("Gmail");
  const [outreachTemplateContext, setOutreachTemplateContext] = useState<OutreachTemplateContext | null>(null);
  const [outreachTemplateMessage, setOutreachTemplateMessage] = useState("");
  const [templateView, setTemplateView] = useState<"Rich Text" | "View HTML">("Rich Text");
  const [configureMessage, setConfigureMessage] = useState("");
  const [configureError, setConfigureError] = useState("");
  const [templateRewriteNotice, setTemplateRewriteNotice] = useState("");
  const [configureSettingsLoaded, setConfigureSettingsLoaded] = useState(false);
  const [geminiTestPending, setGeminiTestPending] = useState(false);
  const [geminiTestMessage, setGeminiTestMessage] = useState("");
  const [geminiTestError, setGeminiTestError] = useState("");
  const [draft, setDraft] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [resumeUploadPending, setResumeUploadPending] = useState(false);
  const [resumeUploadMessage, setResumeUploadMessage] = useState("");
  const [resumeUploadError, setResumeUploadError] = useState("");
  const [uploadedResumeName, setUploadedResumeName] = useState("");
  const [salesQuery, setSalesQuery] = useState("");
  const [salesCategory, setSalesCategory] = useState("All");
  const [salesEngagementType, setSalesEngagementType] = useState("All");
  const [salesRegion, setSalesRegion] = useState("");
  const [salesProjects, setSalesProjects] = useState<SalesProject[]>([]);
  const [salesSearchLoading, setSalesSearchLoading] = useState(false);
  const [salesSearchError, setSalesSearchError] = useState("");
  const [salesSearchMessage, setSalesSearchMessage] = useState("");
  const [salesPipeline, setSalesPipeline] = useState<SavedSalesLead[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(salesPipelineStorageKeyForUser(userId));
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as SavedSalesLead[]) : [];
    } catch {
      return [];
    }
  });
  const [salesShowCustomForm, setSalesShowCustomForm] = useState(false);
  const [salesSelectedLeadId, setSalesSelectedLeadId] = useState<string | null>(null);
  const [salesPitchFeedback, setSalesPitchFeedback] = useState("");
  const [dailyRuns] = useState(4);
  const [agentUrl, setAgentUrl] = useState("");
  const [agentError, setAgentError] = useState("");
  const [showPositiveResponse, setShowPositiveResponse] = useState(false);
  const [jobsSection, setJobsSection] = useState<"All Jobs" | "HAPPY" | "Run Agent" | "Queue">("All Jobs");
  const [jobsSearch, setJobsSearch] = useState("");
  const [jobsStatusFilter, setJobsStatusFilter] = useState("All statuses");
  const [jobsPlatformFilter, setJobsPlatformFilter] = useState("All platforms");
  const [jobsEmploymentFilter, setJobsEmploymentFilter] = useState("All types");
  const [selectedReferralJob, setSelectedReferralJob] = useState<Job | null>(null);
  const [referralEmail, setReferralEmail] = useState("");
  const [referralSubject, setReferralSubject] = useState("");
  const [referralBody, setReferralBody] = useState("");
  const [referralFeedback, setReferralFeedback] = useState("");
  const [selectedPlatform, setSelectedPlatform] = useState<JobPlatform>("LinkedIn");
  const [externalJobUrl, setExternalJobUrl] = useState("");
  const [externalJobDescription, setExternalJobDescription] = useState("");
  const pendingLinkedInJobRequest = useRef<PendingLinkedInJobRequest | null>(null);
  const [externalAgentError, setExternalAgentError] = useState("");
  const [externalAgentStatus, setExternalAgentStatus] = useState("");
  const [externalAgentPending, setExternalAgentPending] = useState(false);
  const [externalProgressStages, setExternalProgressStages] = useState<Record<string, string>>({});
  const [externalProgressError, setExternalProgressError] = useState("");
  const [outreachHandoffPrepared, setOutreachHandoffPrepared] = useState(false);
  const [externalJobAnalysis, setExternalJobAnalysis] = useState<JobAnalysis | null>(null);
  const [externalExecutionId, setExternalExecutionId] = useState<string | null>(null);
  const [externalJobReviewConfirmed, setExternalJobReviewConfirmed] = useState(false);
  const [externalContacts, setExternalContacts] = useState<AgentContact[]>([]);
  const [externalReviewActionMessage, setExternalReviewActionMessage] = useState("");
  const [externalReviewActionError, setExternalReviewActionError] = useState("");
  const [storedAgentRuns, setStoredAgentRuns] = useState<StoredAgentRun[]>([]);
  const [agentRunsRefreshKey, setAgentRunsRefreshKey] = useState(0);
  const [agentRunsLoading, setAgentRunsLoading] = useState(true);
  const [agentRunsError, setAgentRunsError] = useState("");
  const [activityTab, setActivityTab] = useState<ActivityTab>("All Activity");
  const [activitySearch, setActivitySearch] = useState("");
  const [activityRunByFilter, setActivityRunByFilter] = useState("All");
  const [activityReferralStatusFilter, setActivityReferralStatusFilter] = useState("All statuses");
  const [activityStatusFilter, setActivityStatusFilter] = useState<"All statuses" | ActivityStatus>("All statuses");
  const [activityPositiveOnly, setActivityPositiveOnly] = useState(false);
  const [activityFromDate, setActivityFromDate] = useState("");
  const [activityToDate, setActivityToDate] = useState("");
  const [activityPasteOpen, setActivityPasteOpen] = useState(false);
  const [activityJobUrl, setActivityJobUrl] = useState("");
  const [activityJobUrlError, setActivityJobUrlError] = useState("");
  const [activityJobRunStatus, setActivityJobRunStatus] = useState("");
  const [referralActivityId, setReferralActivityId] = useState<number | null>(null);
  const jobs = [...userAddedJobs, ...marketplaceJobs];

  useEffect(() => {
    const handleLinkedInJobMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (typeof event.data !== "object" || event.data === null || Array.isArray(event.data)) return;

      const message = event.data as Record<string, unknown>;
      if (message.source !== "happy-agent-extension" || message.type !== "linkedin-job-result") return;

      const pending = pendingLinkedInJobRequest.current;
      if (!pending || message.requestId !== pending.requestId) return;

      window.clearTimeout(pending.timeoutId);
      pendingLinkedInJobRequest.current = null;
      if (typeof message.error === "string") {
        pending.reject(new Error(message.error));
      } else if (typeof message.description === "string" && message.description.trim()) {
        pending.resolve(message.description.trim().slice(0, 12_000));
      } else {
        pending.reject(new Error("The browser extension did not return readable job details."));
      }
    };

    window.addEventListener("message", handleLinkedInJobMessage);
    return () => window.removeEventListener("message", handleLinkedInJobMessage);
  }, []);

  const requestLinkedInJobDescription = useCallback(
    (url: string) =>
      new Promise<string>((resolve, reject) => {
        const requestId = window.crypto.randomUUID();
        const timeoutId = window.setTimeout(() => {
          const pending = pendingLinkedInJobRequest.current;
          if (!pending || pending.requestId !== requestId) return;

          pendingLinkedInJobRequest.current = null;
          window.postMessage(
            { source: "happy-agent-app", type: "cancel-linkedin-job", requestId },
            window.location.origin,
          );
          reject(
            new Error(
              "The HAPPY Agent Chrome extension did not respond. Install or enable it, refresh this page, and try again.",
            ),
          );
        }, 30_000);

        pendingLinkedInJobRequest.current = { requestId, timeoutId, resolve, reject };
        window.postMessage(
          { source: "happy-agent-app", type: "fetch-linkedin-job", requestId, url },
          window.location.origin,
        );
      }),
    [],
  );
  useEffect(() => {
    let cancelled = false;
    const loadConfigureSettings = async () => {
      await Promise.resolve();
      if (cancelled) return;
      try {
        const savedSettings = window.localStorage.getItem(configureStorageKeyForUser(userId));
        if (savedSettings) {
          const parsed: unknown = JSON.parse(savedSettings);
          if (!isConfigureSettings(parsed)) {
            setConfigureError("Saved Configure settings are invalid. Update and save your preferences to replace them.");
          } else {
            setConfigureSettings({
              ...parsed,
              gmailTemplateMessage: sanitizeTemplateMarkup(parsed.gmailTemplateMessage),
              linkedinTemplateMessage: sanitizeTemplateMarkup(parsed.linkedinTemplateMessage),
            });
          }
        }
      } catch {
        setConfigureError("Configure settings could not be loaded from browser storage.");
      } finally {
        setConfigureSettingsLoaded(true);
      }
    };
    void loadConfigureSettings();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const userProfileStorageKey = profileStorageKeyForUser(userId);
  const subscribeToUserProfile = useCallback(
    (onChange: () => void) => subscribeToProfile(onChange, userProfileStorageKey),
    [userProfileStorageKey],
  );
  const getUserProfileSnapshot = useCallback(
    () => getProfileSnapshot(userProfileStorageKey),
    [userProfileStorageKey],
  );
  const profileSnapshot = useSyncExternalStore(
    subscribeToUserProfile,
    getUserProfileSnapshot,
    () => null,
  );
  const savedProfile = parseProfileSnapshot(profileSnapshot);
  const profile = savedProfile ?? buildDefaultProfile(userEmail);
  const profileLoadError =
    profileSnapshot === storageReadError ||
    (profileSnapshot !== null && profileSnapshot !== "" && !savedProfile);
  const profileRoleTitles = Array.from(
    new Set(
      [profile.currentRole, ...profile.jobTitles.split(/[,\n;]+/)]
        .map((role) => role.trim())
        .filter(Boolean),
    ),
  );
  const profileRolePreferences = profileRoleTitles.map(normalizeRoleText);
  const marketplacePreferenceKey = JSON.stringify({
    roles: profileRoleTitles.slice(0, 3),
    locations: profile.preferredLocations,
    openTo: profile.openTo,
  });
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const preferences = JSON.parse(marketplacePreferenceKey) as {
      roles: string[];
      locations: string[];
      openTo: string;
    };

    const loadMarketplaceJobs = async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (!preferences.roles.length) {
        setMarketplaceJobs([]);
        setJobMarketplaceMessage("Add a current role or target job title to find live jobs.");
        setJobMarketplaceLoading(false);
        setJobMarketplaceError("");
        return;
      }

      setJobMarketplaceLoading(true);
      setJobMarketplaceError("");
      setJobMarketplaceMessage("");
      setMarketplaceJobs([]);

      try {
        const response = await fetch("/api/jobs/marketplace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(preferences),
          signal: controller.signal,
        });
        const payload: unknown = await response.json();
        if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
          throw new Error("The live jobs marketplace returned an invalid response.");
        }

        const result = payload as Record<string, unknown>;
        if (!response.ok) {
          throw new Error(
            typeof result.error === "string" ? result.error : "The live jobs marketplace is unavailable.",
          );
        }
        if (!Array.isArray(result.jobs) || !result.jobs.every(isMarketplaceJob)) {
          throw new Error("The live jobs marketplace returned invalid job listings.");
        }

        if (!cancelled) {
          setMarketplaceJobs(result.jobs);
          setJobMarketplaceMessage(
            typeof result.message === "string" ? result.message : "Live listings from Himalayas.",
          );
        }
      } catch (error) {
        if (!cancelled) {
          setMarketplaceJobs([]);
          setJobMarketplaceError(
            error instanceof Error ? error.message : "Unable to load live job listings.",
          );
        }
      } finally {
        if (!cancelled) setJobMarketplaceLoading(false);
      }
    };

    void loadMarketplaceJobs();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [marketplacePreferenceKey, marketplaceRefreshKey]);
  useEffect(() => {
    let cancelled = false;
    const loadAgentRuns = async () => {
      setAgentRunsLoading(true);
      setAgentRunsError("");
      try {
        const response = await fetch("/api/agent/runs", { cache: "no-store" });
        const payload: unknown = await response.json();
        if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
          throw new Error("Agent history returned an invalid response.");
        }
        const result = payload as Record<string, unknown>;
        if (!response.ok) {
          throw new Error(typeof result.error === "string" ? result.error : "Agent history is unavailable.");
        }
        if (!Array.isArray(result.runs) || !result.runs.every(isStoredAgentRun)) {
          throw new Error("Agent history returned invalid execution records.");
        }
        if (!cancelled) {
          const seenJobUrls = new Set<string>();
          const uniqueRuns = result.runs.filter((run) => {
            try {
              const normalizedUrl = new URL(run.submitted_url);
              normalizedUrl.hash = "";
              normalizedUrl.pathname = normalizedUrl.pathname.replace(/\/+$/, "") || "/";
              for (const key of Array.from(normalizedUrl.searchParams.keys())) {
                if (/^utm_/i.test(key) || /^(trk|ref|referrer|lipi|trackingid)$/i.test(key)) {
                  normalizedUrl.searchParams.delete(key);
                }
              }
              normalizedUrl.searchParams.sort();
              const key = normalizedUrl.toString();
              if (seenJobUrls.has(key)) return false;
              seenJobUrls.add(key);
              return true;
            } catch {
              return true;
            }
          });
          setStoredAgentRuns(uniqueRuns);
        }
      } catch (error) {
        if (!cancelled) {
          setStoredAgentRuns([]);
          setAgentRunsError(error instanceof Error ? error.message : "Unable to load agent history.");
        }
      } finally {
        if (!cancelled) setAgentRunsLoading(false);
      }
    };

    void loadAgentRuns();
    return () => {
      cancelled = true;
    };
  }, [agentRunsRefreshKey]);
  const recommendedJobs = jobs
    .map((job) => {
      const jobTitle = normalizeRoleText(`${job.title} ${(job.categories ?? []).join(" ")}`);
      const searchableJobText =
        `${job.title} ${job.company} ${job.description} ${job.requiredSkills.join(" ")} ${(job.categories ?? []).join(" ")}`.toLowerCase();
      const roleMatches = profileRolePreferences.filter((role) => jobTitle.includes(role) || role.includes(jobTitle)).length;
      const skillMatches = profile.skills.filter((skill) =>
        searchableJobText.includes(skill.toLowerCase()),
      ).length;
      return {
        ...job,
        roleMatchCount: roleMatches,
        skillMatchCount: skillMatches,
      };
    })
    .filter((job) => job.platform === "Himalayas" && profileRolePreferences.length > 0 && job.roleMatchCount > 0)
    .sort(
      (left, right) =>
        right.roleMatchCount - left.roleMatchCount ||
        right.skillMatchCount - left.skillMatchCount,
    )
    .slice(0, 5);
  const filteredJobs = jobs.filter((job) => {
    const query = jobsSearch.trim().toLowerCase();
    const searchableJobText = [
      job.title,
      job.company,
      job.location,
      job.experience,
      job.employmentType,
      job.description,
      job.requiredSkills.join(" "),
      (job.categories ?? []).join(" "),
      job.platform,
      job.status,
    ].join(" ").toLowerCase();
    return (
      (!query || searchableJobText.includes(query)) &&
      (jobsStatusFilter === "All statuses" || job.status === jobsStatusFilter) &&
      (jobsPlatformFilter === "All platforms" || job.platform === jobsPlatformFilter) &&
      (jobsEmploymentFilter === "All types" || job.employmentType === jobsEmploymentFilter)
    );
  });
  const agentActivities = activities.filter((activity) => activity.runBy === "Agent");
  const queuedActivities = agentActivities.filter((activity) => activity.status === "Pending");
  const positiveResponses = activities.filter(
    (activity) => activity.hasResponse && activity.responseSentiment === "Positive",
  );
  const activityTabCounts: Record<ActivityTab, number> = {
    "All Activity": activities.length,
    "Upcoming Follow-Ups": activities.filter((activity) => activity.upcomingFollowUp).length,
    Responses: activities.filter((activity) => activity.hasResponse).length,
    "Reminder Alerts": activities.filter((activity) => activity.reminder).length,
  };
  const filteredActivities = activities.filter((activity) => {
    const query = activitySearch.trim().toLowerCase();
    const matchesTab =
      activityTab === "All Activity" ||
      (activityTab === "Upcoming Follow-Ups" && activity.upcomingFollowUp) ||
      (activityTab === "Responses" && activity.hasResponse) ||
      (activityTab === "Reminder Alerts" && activity.reminder);
    const matchesSearch =
      !query ||
      activity.company.toLowerCase().includes(query) ||
      activity.jobTitle.toLowerCase().includes(query);
    const activityDate = activity.lastActivityDate.slice(0, 10);
    return (
      matchesTab &&
      matchesSearch &&
      (activityRunByFilter === "All" || activity.runBy === activityRunByFilter) &&
      (activityStatusFilter === "All statuses" || activity.status === activityStatusFilter) &&
      (activityReferralStatusFilter === "All statuses" ||
        activity.referralStatus === activityReferralStatusFilter) &&
      (!activityPositiveOnly || activity.responseSentiment === "Positive") &&
      (!activityFromDate || activityDate >= activityFromDate) &&
      (!activityToDate || activityDate <= activityToDate)
    );
  });

  const navigateToActivity = (options?: {
    runBy?: ActivityRunBy | "All";
    status?: "All statuses" | ActivityStatus;
    tab?: ActivityTab;
    positiveOnly?: boolean;
  }) => {
    setActiveNav("My Activity");
    setActivityTab(options?.tab ?? "All Activity");
    setActivityRunByFilter(options?.runBy ?? "All");
    setActivityStatusFilter(options?.status ?? "All statuses");
    setActivityReferralStatusFilter("All statuses");
    setActivitySearch("");
    setActivityFromDate("");
    setActivityToDate("");
    setActivityPositiveOnly(options?.positiveOnly ?? false);
  };

  const navigateToQueue = () => {
    if (!queuedActivities.length) return;
    setActiveNav("Jobs");
    setJobsSection("Queue");
  };

  const updateConfigureSettings = (updates: Partial<ConfigureSettings>) => {
    setConfigureSettings((current) => ({ ...current, ...updates }));
    setConfigureMessage("");
    setConfigureError("");
  };

  const testGeminiConnection = async () => {
    setGeminiTestPending(true);
    setGeminiTestMessage("");
    setGeminiTestError("");
    try {
      const response = await fetch("/api/agent/test", { method: "POST" });
      const result = (await response.json()) as { message?: unknown; error?: unknown };
      if (!response.ok) {
        setGeminiTestError(
          typeof result.error === "string" ? result.error : "Gemini connection check failed.",
        );
        return;
      }
      setGeminiTestMessage(
        typeof result.message === "string" ? result.message : "Gemini connection check succeeded.",
      );
    } catch {
      setGeminiTestError("Unable to reach the local agent API. Make sure the development server is running.");
    } finally {
      setGeminiTestPending(false);
    }
  };

  const saveConfigureSettings = (successMessage: string) => {
    if (!configureSettingsLoaded) {
      setConfigureError("Configure settings are still loading. Please try saving again.");
      return;
    }
    try {
      window.localStorage.setItem(configureStorageKeyForUser(userId), JSON.stringify(configureSettings));
      setConfigureError("");
      setConfigureMessage(successMessage);
    } catch {
      setConfigureMessage("");
      setConfigureError("We couldn't save Configure settings. Check your browser storage settings and try again.");
    }
  };

  const updateAndSaveConfigureSettings = (updates: Partial<ConfigureSettings>) => {
    if (!configureSettingsLoaded) {
      setConfigureError("Configure settings are still loading. Please try again.");
      return;
    }
    const updatedSettings = { ...configureSettings, ...updates };
    setConfigureSettings(updatedSettings);
    try {
      window.localStorage.setItem(configureStorageKeyForUser(userId), JSON.stringify(updatedSettings));
      setConfigureError("");
      setConfigureMessage("Outreach mode saved to your Configure preferences.");
    } catch {
      setConfigureMessage("");
      setConfigureError("We couldn't save Configure settings. Check your browser storage settings and try again.");
    }
  };

  const addActivity = (activity: Omit<JobActivity, "id">, id: number) => {
    setActivities((current) => [{ id, ...activity }, ...current]);
    return id;
  };

  const runAgentForUrl = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const url = agentUrl.trim();
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      setAgentError("Enter a valid LinkedIn job posting URL.");
      return;
    }

    if (!isJobPlatformUrl(url, "LinkedIn") || !parsedUrl.pathname.includes("/jobs/")) {
      setAgentError("Use a LinkedIn job posting URL, such as linkedin.com/jobs/view/...");
      return;
    }

    setActiveNav("Jobs");
    setJobsSection("Run Agent");
    setSelectedPlatform("LinkedIn");
    setExternalJobUrl(url);
    setExternalJobDescription("");
    await startExternalAgent(url, "LinkedIn", "");
  };

  const applyExternalProgressPayload = (payload: unknown, executionId?: string) => {
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
      setExternalProgressError("Live agent progress returned an invalid response.");
      return;
    }
    const result = payload as Record<string, unknown>;
    if (!Array.isArray(result.stages)) {
      setExternalProgressError("Live agent progress did not include execution stages.");
      return;
    }
    const updates: Record<string, string> = {};
    for (const stage of result.stages) {
      if (
        typeof stage === "object" &&
        stage !== null &&
        !Array.isArray(stage) &&
        typeof (stage as Record<string, unknown>).stage_key === "string" &&
        typeof (stage as Record<string, unknown>).status === "string"
      ) {
        updates[(stage as Record<string, string>).stage_key] = (stage as Record<string, string>).status;
      }
    }
    setExternalProgressStages((current) => ({ ...current, ...updates }));
    const runStages = result.stages.filter(isStoredAgentStage);
    if (executionId && runStages.length === result.stages.length) {
      setStoredAgentRuns((current) => current.map((run) => (
        run.id === executionId ? { ...run, stages: runStages } : run
      )));
    }
    setExternalProgressError("");
  };

  const refreshExternalProgress = async (executionId: string) => {
    try {
      const response = await fetch(`/api/agent/runs/${encodeURIComponent(executionId)}/contacts`, {
        cache: "no-store",
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const result = typeof payload === "object" && payload !== null && !Array.isArray(payload)
          ? payload as Record<string, unknown>
          : {};
        setExternalProgressError(
          typeof result.error === "string" ? result.error : "Live agent progress is temporarily unavailable.",
        );
        return;
      }
      applyExternalProgressPayload(payload, executionId);
    } catch (error) {
      setExternalProgressError(
        error instanceof Error ? `Live agent progress is temporarily unavailable: ${error.message}` : "Live agent progress is temporarily unavailable.",
      );
    }
  };

  const analyzeExternalJob = async (url: string, platform: JobPlatform, description: string) => {
    if (!isJobPlatformUrl(url, platform)) {
      setExternalAgentError(`Enter a valid ${platform} job URL.`);
      setExternalAgentStatus("");
      return;
    }

    setSelectedPlatform(platform);
    setExternalJobUrl(url);
    setExternalJobDescription(description);
    setExternalAgentError("");
    setExternalAgentStatus("The agent is running and processing the job posting.");
    setExternalProgressStages({ job_details_extracted: "processing" });
    setExternalProgressError("");
    setOutreachHandoffPrepared(false);
    setOutreachTemplateContext(null);
    setExternalJobAnalysis(null);
    setExternalExecutionId(null);
    setExternalJobReviewConfirmed(false);
    setExternalContacts([]);
    setExternalReviewActionMessage("");
    setExternalReviewActionError("");
    setExternalAgentPending(true);

    let analysisSaved = false;
    try {
      const response = await fetch("/api/jobs/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          platform,
          description,
        }),
      });
      const payload: unknown = await response.json();
      if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
        throw new Error("Gemini returned an invalid response.");
      }

      const result = payload as Record<string, unknown>;
      const executionId = typeof result.executionId === "string" ? result.executionId : null;
      if (executionId) setExternalExecutionId(executionId);
      if (!response.ok) {
        throw new Error(
          typeof result.error === "string" ? result.error : "Gemini could not analyze this job posting.",
        );
      }
      if (!isJobAnalysis(result.analysis) || !executionId) {
        throw new Error("The agent returned an invalid execution or job analysis.");
      }

      const analysis = result.analysis;
      setExternalJobAnalysis(analysis);
      analysisSaved = true;
      const reused = result.reused === true;
      const savedStatus = typeof result.status === "string" ? result.status : "";
      const alreadyReviewed = reused && savedStatus === "reviewed";
      setExternalProgressStages((current) => ({
        ...current,
        job_details_extracted: "completed",
        ...(alreadyReviewed
          ? { job_details_review: "completed" }
          : reused && savedStatus === "awaiting_review"
            ? { job_details_review: "awaiting_approval" }
            : {}),
      }));
      setExternalJobReviewConfirmed(alreadyReviewed);
      setExternalAgentStatus(
        alreadyReviewed
          ? "Loaded the existing analyzed job. Its saved contact shortlist is being restored."
          : reused && savedStatus === "awaiting_review"
            ? "Loaded the existing job analysis. Review the saved details and confirm them to continue."
            : reused
              ? `Loaded the existing job analysis. Previous run status: ${savedStatus.replace(/_/g, " ")}.`
              : "Job details were extracted and saved to your account. Review or complete the fields below before confirming them.",
      );

      if (alreadyReviewed) {
        const contactsResponse = await fetch(
          `/api/agent/runs/${encodeURIComponent(executionId)}/contacts`,
          { cache: "no-store" },
        );
        const contactsPayload: unknown = await contactsResponse.json();
        if (contactsResponse.ok && typeof contactsPayload === "object" && contactsPayload !== null && !Array.isArray(contactsPayload)) {
          const contactsResult = contactsPayload as Record<string, unknown>;
          applyExternalProgressPayload(contactsPayload, executionId);
          if (Array.isArray(contactsResult.contacts) && contactsResult.contacts.every(isAgentContact)) {
            setExternalContacts(contactsResult.contacts);
            setExternalAgentStatus("Loaded the existing job analysis and saved contact shortlist.");
          } else {
            setExternalProgressError("The saved job analysis loaded, but its contact progress response was invalid.");
            setExternalReviewActionMessage("The saved analysis is ready. Retry contact discovery if its previous shortlist is unavailable.");
          }
        } else {
          setExternalProgressError("The saved job analysis loaded, but its contact progress could not be restored.");
          setExternalReviewActionMessage("The saved analysis is ready. Retry contact discovery if its previous shortlist is unavailable.");
        }
      }
    } catch (error) {
      if (!analysisSaved) {
        setExternalProgressStages((current) => ({ ...current, job_details_extracted: "failed" }));
        setExternalAgentError(
          error instanceof Error ? error.message : "Unable to analyze this job posting.",
        );
        setExternalAgentStatus("");
      } else {
        setExternalProgressError(
          error instanceof Error
            ? `The analysis is saved, but its contact progress could not be restored: ${error.message}`
            : "The analysis is saved, but its contact progress could not be restored.",
        );
      }
    } finally {
      setExternalAgentPending(false);
      setAgentRunsRefreshKey((current) => current + 1);
    }
  };

  const startExternalAgent = async (url: string, platform: JobPlatform, description: string) => {
    if (!isJobPlatformUrl(url, platform) || platform !== "LinkedIn" || description.trim()) {
      await analyzeExternalJob(url, platform, description);
      return;
    }

    setSelectedPlatform(platform);
    setExternalJobUrl(url);
    setExternalJobDescription("");
    setExternalAgentError("");
    setExternalAgentStatus("The agent is reading the job details from your signed-in LinkedIn browser.");
    setExternalProgressStages({ job_details_extracted: "processing" });
    setExternalProgressError("");
    setOutreachHandoffPrepared(false);
    setOutreachTemplateContext(null);
    setExternalJobAnalysis(null);
    setExternalExecutionId(null);
    setExternalJobReviewConfirmed(false);
    setExternalContacts([]);
    setExternalReviewActionMessage("");
    setExternalReviewActionError("");
    setExternalAgentPending(true);

    try {
      const jobDescription = await requestLinkedInJobDescription(url);
      await analyzeExternalJob(url, platform, jobDescription);
    } catch (error) {
      setExternalAgentError(
        error instanceof Error ? error.message : "Could not read the LinkedIn job details in your browser.",
      );
      setExternalProgressStages((current) => ({ ...current, job_details_extracted: "failed" }));
      setExternalAgentStatus("");
      setExternalAgentPending(false);
    }
  };

  const runAgentForJob = async (job: Job) => {
    const url = job.platform === "Himalayas" ? job.sourceUrl : job.jobUrl;
    if (!url) {
      setActiveNav("Jobs");
      setJobsSection("Run Agent");
      setExternalAgentError("This listing does not have a supported source URL for the agent.");
      setExternalAgentStatus("");
      return;
    }

    const description = [
      `Job title: ${job.title}`,
      `Company: ${job.company}`,
      `Location: ${job.location}`,
      `Employment type: ${job.employmentType}`,
      `Experience: ${job.experience}`,
      job.requiredSkills.length ? `Required skills: ${job.requiredSkills.join(", ")}` : "",
      job.categories?.length ? `Job categories: ${job.categories.join(", ")}` : "",
      `Job description:\n${job.description}`,
    ].filter(Boolean).join("\n");

    setActiveNav("Jobs");
    setJobsSection("Run Agent");
    setSelectedPlatform(job.platform);
    setExternalJobUrl(url);
    setExternalJobDescription(description);
    await analyzeExternalJob(url, job.platform, description);
  };

  const runExternalAgent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await startExternalAgent(externalJobUrl, selectedPlatform, externalJobDescription);
  };

  const updateExternalAnalysis = (
    field: "title" | "company" | "location" | "employmentType" | "experience" | "description" | "summary",
    value: string,
  ) => {
    setExternalReviewActionError("");
    setExternalJobAnalysis((current) => current ? { ...current, [field]: value } : current);
  };

  const confirmExternalJobDetails = async () => {
    if (!externalExecutionId || !externalJobAnalysis) {
      setExternalReviewActionError("Run the job agent again to create a reviewable job execution.");
      return;
    }
    if (!externalJobAnalysis.title?.trim() || !externalJobAnalysis.company?.trim() || !externalJobAnalysis.description.trim()) {
      setExternalReviewActionError("Complete the job title, company, and description before confirming.");
      return;
    }

    setExternalAgentError("");
    setExternalReviewActionError("");
    setExternalReviewActionMessage("Saving the confirmed job details…");
    setExternalAgentPending(true);
    let progressPolling = false;
    let progressTimer: number | null = null;
    const stopProgressPolling = () => {
      progressPolling = false;
      if (progressTimer !== null) window.clearTimeout(progressTimer);
    };
    try {
      if (!externalJobReviewConfirmed) {
        setExternalProgressStages((current) => ({ ...current, job_details_review: "processing" }));
        const reviewResponse = await fetch(`/api/agent/runs/${encodeURIComponent(externalExecutionId)}/review`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(externalJobAnalysis),
        });
        const reviewPayload: unknown = await reviewResponse.json();
        if (typeof reviewPayload !== "object" || reviewPayload === null || Array.isArray(reviewPayload)) {
          throw new Error("The agent returned an invalid review response.");
        }
        const reviewResult = reviewPayload as Record<string, unknown>;
        if (!reviewResponse.ok) {
          throw new Error(typeof reviewResult.error === "string" ? reviewResult.error : "Job details could not be saved.");
        }
        setExternalJobReviewConfirmed(true);
        setExternalProgressStages((current) => ({ ...current, job_details_review: "completed" }));
      }

      setExternalReviewActionMessage("Job details saved. The agent is now finding and checking relevant contacts…");
      setExternalAgentStatus("The agent is finding employees and checking their professional contact details.");
      setExternalProgressStages((current) => ({
        ...current,
        employee_identification: "processing",
      }));
      progressPolling = true;
      const pollProgress = async () => {
        await refreshExternalProgress(externalExecutionId);
        if (progressPolling) {
          progressTimer = window.setTimeout(() => void pollProgress(), 800);
        }
      };
      void pollProgress();
      const contactsResponse = await fetch(`/api/agent/runs/${encodeURIComponent(externalExecutionId)}/contacts`, {
        method: "POST",
      });
      const contactsPayload: unknown = await contactsResponse.json();
      if (typeof contactsPayload !== "object" || contactsPayload === null || Array.isArray(contactsPayload)) {
        throw new Error("The contact discovery service returned an invalid response.");
      }
      const contactsResult = contactsPayload as Record<string, unknown>;
      if (!contactsResponse.ok) {
        throw new Error(typeof contactsResult.error === "string" ? contactsResult.error : "Contact discovery failed.");
      }
      if (!Array.isArray(contactsResult.contacts) || !contactsResult.contacts.every(isAgentContact)) {
        throw new Error("The contact discovery service returned invalid contact data.");
      }

      await refreshExternalProgress(externalExecutionId);
      setExternalContacts(contactsResult.contacts);
      setExternalAgentStatus(
        typeof contactsResult.message === "string"
          ? contactsResult.message
          : `Found ${contactsResult.contacts.length} contacts. Review the shortlist before outreach.`,
      );
      setExternalReviewActionMessage(
        typeof contactsResult.message === "string"
          ? contactsResult.message
          : `Found ${contactsResult.contacts.length} contacts.`,
      );
      setAgentRunsRefreshKey((current) => current + 1);
    } catch (error) {
      setExternalReviewActionError(error instanceof Error ? error.message : "Unable to confirm the job details.");
      await refreshExternalProgress(externalExecutionId);
      setExternalProgressError("The current step did not complete. The workflow below shows the latest progress recorded by the agent.");
    } finally {
      stopProgressPolling();
      setExternalAgentPending(false);
    }
  };

  const openReferralRequest = (job: Job, activityId: number) => {
    setSelectedReferralJob(job);
    setReferralEmail("");
    const usesCustomGmailTemplate = configureSettings.gmailTemplateMode === "Write Your Own";
    setReferralSubject(
      usesCustomGmailTemplate
        ? fillTemplate(configureSettings.gmailTemplateSubject, job, profile)
        : `Referral request: ${job.title} at ${job.company}`,
    );
    const skillContext = profile.skills.length
      ? ` My skills include ${profile.skills.join(", ")}.`
      : "";
    setReferralBody(
      usesCustomGmailTemplate
        ? templateAsText(fillTemplate(configureSettings.gmailTemplateMessage, job, profile))
        : `Hi,\n\nI came across the ${job.title} opportunity at ${job.company} in ${job.location} and would love to be considered. I’m currently a ${profile.currentRole} and believe my background could be a good fit.${skillContext}\n\nWould you be comfortable referring me for this role?\n\nJob listing: ${job.jobUrl}\n\nThank you for your time.\n\nBest,\n${profile.fullName}`,
    );
    setReferralFeedback("");
    addActivity({
      jobTitle: job.title,
      company: job.company,
      logo: job.logo,
      runBy: "Referral",
      runType: "Manual",
      status: "Pending",
      reachedOut: false,
      lastActivityDate: new Date().toISOString().slice(0, 10),
      referralStatus: "Pending",
      upcomingFollowUp: true,
      hasResponse: false,
      responseSentiment: null,
      reminder: false,
    }, activityId);
    setReferralActivityId(activityId);
  };

  const sendReferralEmail = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const recipient = String(formData.get("recipient") ?? "").trim();
    const subject = String(formData.get("subject") ?? "").trim();
    const body = String(formData.get("body") ?? "");
    const mailtoUrl = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoUrl;
    if (referralActivityId !== null) {
      const today = new Date().toISOString().slice(0, 10);
      setActivities((current) =>
        current.map((activity) =>
          activity.id === referralActivityId
            ? { ...activity, referralStatus: "Draft opened", lastActivityDate: today }
            : activity,
        ),
      );
    }
    setReferralFeedback("Your email app should open with this message. Review and send it there.");
  };

  const markReferralSent = () => {
    if (referralActivityId === null) return;
    const today = new Date().toISOString().slice(0, 10);
    setActivities((current) =>
      current.map((activity) =>
        activity.id === referralActivityId
          ? {
              ...activity,
              reachedOut: true,
              referralStatus: "Requested",
              lastActivityDate: today,
            }
          : activity,
      ),
    );
    setReferralFeedback("Referral request marked as sent.");
    setReferralActivityId(null);
  };

  const runActivityAgentFromUrl = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const platform = (["LinkedIn", "Naukri", "Indeed"] as const).find((candidate) =>
      isJobPlatformUrl(activityJobUrl, candidate),
    );
    if (!platform) {
      setActivityJobUrlError("Enter a valid LinkedIn, Naukri, or Indeed job posting URL.");
      setActivityJobRunStatus("");
      return;
    }

    setActivityJobUrlError("");
    setActiveNav("Jobs");
    setJobsSection("Run Agent");
    setActivityJobRunStatus(`Analyzing your ${platform} posting. Review it in Jobs → Run Agent.`);
    await startExternalAgent(activityJobUrl.trim(), platform, "");
    setActivityJobUrl("");
  };

  const saveProfile = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const formData = new FormData(event.currentTarget);
      const updatedProfile: UserProfile = {
        resumeLink: String(formData.get("resumeLink") ?? "").trim(),
        fullName: String(formData.get("fullName") ?? "").trim(),
        linkedinProfile: String(formData.get("linkedinProfile") ?? "").trim(),
        phoneNumber: String(formData.get("phoneNumber") ?? "").trim(),
        currentRole: String(formData.get("currentRole") ?? "").trim(),
        experienceYears: String(formData.get("experienceYears") ?? ""),
        experienceMonths: String(formData.get("experienceMonths") ?? ""),
        noticePeriod: String(formData.get("noticePeriod") ?? "").trim(),
        currentCtc: String(formData.get("currentCtc") ?? "").trim(),
        expectedCtc: String(formData.get("expectedCtc") ?? "").trim(),
        preferredLocations: formData.getAll("preferredLocations").filter((value): value is string => typeof value === "string"),
        openTo: String(formData.get("openTo") ?? ""),
        skills: formData.getAll("skills").filter((value): value is string => typeof value === "string"),
        jobTitles: String(formData.get("jobTitles") ?? "").trim(),
        companyTypes: formData.getAll("companyTypes").filter((value): value is string => typeof value === "string"),
        anyCompanyType: formData.get("anyCompanyType") === "true",
      };
      window.localStorage.setItem(userProfileStorageKey, JSON.stringify(updatedProfile));
      window.dispatchEvent(new Event(profileChangeEvent));
      setProfileError("");
      setProfileMessage("Your profile and preferences have been saved.");
    } catch {
      setProfileMessage("");
      setProfileError("We couldn't save your profile. Please check your browser storage settings and try again.");
    }
  };

  const handleResumeUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setResumeUploadPending(true);
    setResumeUploadError("");
    setResumeUploadMessage("");
    setUploadedResumeName(file.name);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/profile/resume", {
        method: "POST",
        body: formData,
      });
      const payload: unknown = await response.json();
      const result =
        typeof payload === "object" && payload !== null && !Array.isArray(payload)
          ? (payload as Record<string, unknown>)
          : {};

      if (!response.ok) {
        throw new Error(
          typeof result.error === "string" ? result.error : "Could not parse the uploaded resume.",
        );
      }

      const extracted =
        typeof result.profile === "object" && result.profile !== null
          ? (result.profile as Record<string, unknown>)
          : {};

      const mergedSkills = Array.from(
        new Set([
          ...(isStringArray(extracted.skills) ? extracted.skills : []),
          ...profile.skills,
        ]),
      ).slice(0, 25);

      const extractedLocations = isStringArray(extracted.preferredLocations)
        ? extracted.preferredLocations
        : [];

      const updatedProfile: UserProfile = {
        ...profile,
        fullName:
          typeof extracted.fullName === "string" && extracted.fullName.trim()
            ? extracted.fullName.trim()
            : profile.fullName,
        phoneNumber:
          typeof extracted.phoneNumber === "string" && extracted.phoneNumber.trim()
            ? extracted.phoneNumber.trim()
            : profile.phoneNumber,
        linkedinProfile:
          typeof extracted.linkedinProfile === "string" && extracted.linkedinProfile.trim()
            ? extracted.linkedinProfile.trim()
            : profile.linkedinProfile,
        currentRole:
          typeof extracted.currentRole === "string" && extracted.currentRole.trim()
            ? extracted.currentRole.trim()
            : profile.currentRole,
        experienceYears:
          typeof extracted.experienceYears === "string" && extracted.experienceYears.trim()
            ? extracted.experienceYears.trim()
            : profile.experienceYears,
        experienceMonths:
          typeof extracted.experienceMonths === "string" && extracted.experienceMonths.trim()
            ? extracted.experienceMonths.trim()
            : profile.experienceMonths,
        preferredLocations: extractedLocations.length
          ? Array.from(new Set([...extractedLocations, ...profile.preferredLocations])).slice(0, 10)
          : profile.preferredLocations,
        skills: mergedSkills,
        jobTitles:
          typeof extracted.jobTitles === "string" && extracted.jobTitles.trim()
            ? extracted.jobTitles.trim()
            : profile.jobTitles,
      };

      window.localStorage.setItem(userProfileStorageKey, JSON.stringify(updatedProfile));
      window.dispatchEvent(new Event(profileChangeEvent));
      setMarketplaceRefreshKey((current) => current + 1);
      setProfileError("");
      setProfileMessage("Profile updated from your resume and job search refreshed.");
      setResumeUploadMessage(
        `Parsed ${file.name} and updated your profile.${
          typeof extracted.summary === "string" && extracted.summary.trim()
            ? ` ${extracted.summary.trim()}`
            : ""
        }`,
      );
    } catch (error) {
      setResumeUploadError(
        error instanceof Error ? error.message : "Unable to parse the uploaded resume.",
      );
    } finally {
      setResumeUploadPending(false);
    }
  };

  const persistSalesPipeline = (next: SavedSalesLead[]) => {
    setSalesPipeline(next);
    try {
      window.localStorage.setItem(salesPipelineStorageKeyForUser(userId), JSON.stringify(next));
    } catch {
      setSalesSearchError("Saved leads could not be persisted in local browser storage.");
    }
  };

  const searchSalesProjects = async (event?: React.FormEvent<HTMLFormElement>) => {
    if (event) event.preventDefault();
    setSalesSearchLoading(true);
    setSalesSearchError("");
    setSalesSearchMessage("");

    const effectiveQuery =
      salesQuery.trim() || profile.currentRole || profile.skills.slice(0, 3).join(" ");

    try {
      const response = await fetch("/api/sales/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: effectiveQuery,
          category: salesCategory,
          engagementType: salesEngagementType,
          region: salesRegion,
        }),
      });
      const payload: unknown = await response.json();
      const result =
        typeof payload === "object" && payload !== null && !Array.isArray(payload)
          ? (payload as Record<string, unknown>)
          : {};
      if (!response.ok) {
        throw new Error(
          typeof result.error === "string" ? result.error : "Project search failed.",
        );
      }
      const list = Array.isArray(result.projects) ? (result.projects as SalesProject[]) : [];
      setSalesProjects(list);
      setSalesSearchMessage(
        typeof result.message === "string" ? result.message : `Found ${list.length} project leads.`,
      );
    } catch (error) {
      setSalesProjects([]);
      setSalesSearchError(
        error instanceof Error ? error.message : "Unable to search project leads.",
      );
    } finally {
      setSalesSearchLoading(false);
    }
  };

  const saveProjectToPipeline = (project: SalesProject) => {
    if (salesPipeline.some((lead) => lead.id === project.id)) {
      setSalesSelectedLeadId(project.id);
      setSalesPitchFeedback("This project is already in your pipeline.");
      return;
    }
    const newLead: SavedSalesLead = {
      ...project,
      stage: "New Lead",
      notes: "",
      contactEmail: "",
      savedAt: new Date().toISOString().slice(0, 10),
    };
    persistSalesPipeline([newLead, ...salesPipeline]);
    setSalesSelectedLeadId(newLead.id);
    setSalesPitchFeedback(`Added "${project.title}" at ${project.company} to your sales pipeline.`);
  };

  const addCustomSalesLead = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get("projectTitle") ?? "").trim();
    const company = String(formData.get("clientCompany") ?? "").trim();
    if (!title || !company) return;
    const sourceUrl = String(formData.get("projectUrl") ?? "").trim();
    const compensation = String(formData.get("budget") ?? "").trim() || "Scope TBD";
    const contactEmail = String(formData.get("contactEmail") ?? "").trim();
    const notes = String(formData.get("notes") ?? "").trim();
    const customId = `custom:${crypto.randomUUID()}`;
    const newLead: SavedSalesLead = {
      id: customId,
      title,
      company,
      category: "Client Project",
      engagementType: "Project / Retainer",
      location: salesRegion.trim() || "Remote",
      compensation,
      description: notes || `Custom project opportunity for ${company}.`,
      skills: profile.skills.slice(0, 5),
      sourceUrl,
      sourcePlatform: "Custom",
      postedAt: new Date().toISOString().slice(0, 10),
      pitchAngle: `Tailored proposal for ${company} covering ${title}.`,
      relevanceScore: 95,
      stage: "New Lead",
      notes,
      contactEmail,
      savedAt: new Date().toISOString().slice(0, 10),
    };
    persistSalesPipeline([newLead, ...salesPipeline]);
    setSalesSelectedLeadId(customId);
    setSalesShowCustomForm(false);
    setSalesPitchFeedback(`Saved custom lead "${title}" for ${company}.`);
    event.currentTarget.reset();
  };

  const updateSalesLead = (leadId: string, patch: Partial<SavedSalesLead>) => {
    persistSalesPipeline(
      salesPipeline.map((lead) => (lead.id === leadId ? { ...lead, ...patch } : lead)),
    );
  };

  const removeSalesLead = (leadId: string) => {
    persistSalesPipeline(salesPipeline.filter((lead) => lead.id !== leadId));
    if (salesSelectedLeadId === leadId) setSalesSelectedLeadId(null);
  };

  const buildSalesPitchText = (lead: SavedSalesLead) => {
    const sender = profile.fullName || deriveNameFromEmail(userEmail);
    const role = profile.currentRole || "Specialist";
    const skillsText = profile.skills.slice(0, 5).join(", ") || "full-cycle delivery";
    return [
      `Hi ${lead.company} team,`,
      "",
      `I saw your ${lead.title} project requirement and would love to help deliver it.`,
      `I work as a ${role} with hands-on experience in ${skillsText}.`,
      "",
      `${lead.pitchAngle}`,
      "",
      "Would you be open to a quick 15-minute call this week to review scope and timeline?",
      "",
      `Best regards,`,
      sender,
      profile.linkedinProfile ? `LinkedIn: ${profile.linkedinProfile}` : "",
    ]
      .filter((line, index, arr) => !(line === "" && arr[index - 1] === ""))
      .join("\n");
  };

  const addJob = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") || "").trim();
    const company = String(form.get("company") || "").trim();
    if (!title || !company) return;
    const platformValue = String(form.get("platform") || "LinkedIn");
    const platform: JobPlatform =
      platformValue === "Naukri" || platformValue === "Indeed"
        ? platformValue
        : "LinkedIn";
    setUserAddedJobs((current) => [
      {
        id: Date.now(),
        title,
        company,
        location: String(form.get("location") || "Remote").trim(),
        experience: String(form.get("experience") || "Not specified"),
        employmentType: String(form.get("employmentType") || "Full-time"),
        description: String(form.get("description") || "").trim(),
        requiredSkills: String(form.get("requiredSkills") || "").split(",").map((skill) => skill.trim()).filter(Boolean),
        jobUrl: String(form.get("jobUrl") || "").trim(),
        postedAt: "Today",
        platform,
        score: 80,
        status: "Saved",
        logo: company.charAt(0).toUpperCase(),
      },
      ...current,
    ]);
    setShowAdd(false);
  };

  const saveOutreachProgress = async (
    executionId: string,
    contactId: string,
    channel: "Gmail" | "LinkedIn",
    stageKey: "outreach_prepared" | "referral_preparation_completed",
  ) => {
    try {
      const response = await fetch(`/api/agent/runs/${encodeURIComponent(executionId)}/contacts`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId, channel, stageKey }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const result = typeof payload === "object" && payload !== null && !Array.isArray(payload)
          ? payload as Record<string, unknown>
          : {};
        throw new Error(typeof result.error === "string" ? result.error : "Outreach progress could not be saved.");
      }
      setExternalProgressStages((current) => ({ ...current, [stageKey]: "completed" }));
      setExternalProgressError("");
      setAgentRunsRefreshKey((current) => current + 1);
    } catch (error) {
      setExternalProgressError(error instanceof Error ? error.message : "Outreach progress could not be saved.");
    }
  };

  const openContactTemplate = (contact: AgentContact, channel: "Gmail" | "LinkedIn") => {
    if (!externalJobAnalysis || !externalExecutionId) return;
    setOutreachTemplateContext({
      executionId: externalExecutionId,
      contact,
      job: {
        title: externalJobAnalysis.title ?? "",
        company: externalJobAnalysis.company ?? "",
        location: externalJobAnalysis.location ?? "",
      },
    });
    setOutreachTemplateMessage("");
    setTemplateChannel(channel);
    setTemplateView("Rich Text");
    setConfigureTab("Message Templates");
    setActiveNav("Configure");
    setConfigureMessage("");
    setConfigureError("");
    setExternalProgressStages((current) => ({
      ...current,
      outreach_prepared: "completed",
      referral_preparation_completed: "awaiting_approval",
    }));
    setOutreachHandoffPrepared(false);
    void saveOutreachProgress(externalExecutionId, contact.id, channel, "outreach_prepared");
  };

  const templateMarkup = templateChannel === "Gmail"
    ? configureSettings.gmailTemplateMode === "Write Your Own"
      ? configureSettings.gmailTemplateMessage
      : defaultConfigureSettings.gmailTemplateMessage
    : configureSettings.linkedinTemplateMode === "Write Your Own"
      ? configureSettings.linkedinTemplateMessage
      : defaultConfigureSettings.linkedinTemplateMessage;
  const personalizedOutreachBody = outreachTemplateContext
    ? templateAsText(fillTemplate(
        templateMarkup,
        outreachTemplateContext.job,
        profile,
        outreachTemplateContext.contact.full_name,
      ))
    : "";
  const personalizedOutreachSubject = outreachTemplateContext && templateChannel === "Gmail"
    ? fillTemplate(
        configureSettings.gmailTemplateMode === "Write Your Own"
          ? configureSettings.gmailTemplateSubject
          : defaultConfigureSettings.gmailTemplateSubject,
        outreachTemplateContext.job,
        profile,
        outreachTemplateContext.contact.full_name,
      )
    : "";
  const progressStatusForStage = (stageKey: string): AgentProgressStatus => {
    const status = externalProgressStages[stageKey];
    if (status === "completed") return "completed";
    if (status === "failed") return "failed";
    if (status === "processing") return "in_progress";
    return "pending";
  };
  const agentWorkflowSteps: Array<{ key: string; label: string; status: AgentProgressStatus }> = [
    {
      key: "analysis",
      label: "Analyzing the job description and requirements",
      status: externalJobAnalysis
        ? "completed"
        : progressStatusForStage("job_details_extracted") === "failed"
          ? "failed"
          : externalAgentPending
            ? "in_progress"
            : "pending",
    },
    {
      key: "review",
      label: "Reviewing and saving the confirmed job details",
      status: externalJobReviewConfirmed
        ? "completed"
        : progressStatusForStage("job_details_review") === "failed"
          ? "failed"
          : externalJobAnalysis && externalAgentPending
            ? "in_progress"
            : "pending",
    },
    { key: "employees", label: "Identifying relevant employees at the target company", status: progressStatusForStage("employee_identification") },
    { key: "profiles", label: "Fetching LinkedIn profiles and professional details", status: progressStatusForStage("professional_profiles_retrieved") },
    { key: "emails", label: "Finding and checking available work email addresses", status: progressStatusForStage("work_emails_verified") },
    { key: "ranking", label: "Ranking contacts by relevance to the job", status: progressStatusForStage("contacts_ranked") },
    { key: "shortlist", label: "Saving the relevant contact shortlist", status: progressStatusForStage("contacts_discovered") },
    {
      key: "templates",
      label: "Preparing personalized Email and LinkedIn outreach templates",
      status: outreachTemplateContext || progressStatusForStage("outreach_prepared") === "completed"
        ? "completed"
        : "pending",
    },
    {
      key: "handoff",
      label: "Completing referral outreach preparation for your review",
      status: outreachHandoffPrepared || progressStatusForStage("referral_preparation_completed") === "completed"
        ? "completed"
        : "pending",
    },
  ];

  const launchOutreachTemplate = () => {
    if (!outreachTemplateContext) return;
    if (templateChannel === "Gmail") {
      if (outreachTemplateContext.contact.email_status !== "valid") {
        setOutreachTemplateMessage("This email is not verified, so an email draft was not opened.");
        return;
      }
      const query = new URLSearchParams({
        subject: personalizedOutreachSubject,
        body: personalizedOutreachBody,
      });
      window.open(
        `mailto:${encodeURIComponent(outreachTemplateContext.contact.email)}?${query.toString()}`,
        "_self",
      );
      setOutreachTemplateMessage("Opened an email draft. Review it in your mail app before sending.");
      setOutreachHandoffPrepared(true);
      setExternalProgressStages((current) => ({ ...current, referral_preparation_completed: "completed" }));
      void saveOutreachProgress(
        outreachTemplateContext.executionId,
        outreachTemplateContext.contact.id,
        "Gmail",
        "referral_preparation_completed",
      );
      return;
    }

    if (!outreachTemplateContext.contact.linkedin_url) {
      setOutreachTemplateMessage("No LinkedIn profile is available for this contact.");
      return;
    }
    window.open(outreachTemplateContext.contact.linkedin_url, "_blank", "noopener,noreferrer");
    if (!navigator.clipboard?.writeText) {
      setOutreachTemplateMessage("Opened the LinkedIn profile. Copy the personalized message below before sending.");
      return;
    }
    void navigator.clipboard.writeText(personalizedOutreachBody).then(
      () => {
        setOutreachTemplateMessage("Opened the LinkedIn profile and copied the personalized message.");
        setOutreachHandoffPrepared(true);
        setExternalProgressStages((current) => ({ ...current, referral_preparation_completed: "completed" }));
        void saveOutreachProgress(
          outreachTemplateContext.executionId,
          outreachTemplateContext.contact.id,
          "LinkedIn",
          "referral_preparation_completed",
        );
      },
      () => setOutreachTemplateMessage("Opened the LinkedIn profile. Copy the personalized message below before sending."),
    );
  };

  const openJob = (job: Job, replyDraft?: string) => {
    setSelectedJob(job);
    setDraft(
      replyDraft ??
        templateAsText(
          fillTemplate(
            configureSettings.linkedinTemplateMode === "Write Your Own"
              ? configureSettings.linkedinTemplateMessage
              : defaultConfigureSettings.linkedinTemplateMessage,
            job,
            profile,
          ),
        ),
    );
  };

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Sparkles size={18} /></div>
          <span>Happpy</span>
        </div>

        <nav className="nav-list" aria-label="Main navigation">
          {[
            ["Overview", LayoutDashboard],
            ["Jobs", BriefcaseBusiness],
            ["Sales", TrendingUp],
            ["My Activity", Activity],
            ["Profile", UserRound],
            ["Configure", Settings],
          ].map(([label, Icon]) => (
            <button
              key={String(label)}
              className={`nav-item ${activeNav === label ? "active" : ""}`}
              aria-label={String(label)}
              onClick={() => setActiveNav(String(label))}
            >
              <Icon size={18} />
              <span>{String(label)}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item"><CircleHelp size={18} /><span>Help & support</span></button>
          <button className="nav-item"><Settings size={18} /><span>Settings</span></button>
          <div className="profile">
            <div className="avatar">{profile.fullName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div>
            <div className="profile-copy"><strong>{profile.fullName}</strong><span>Personal account</span></div>
            <ChevronDown size={16} />
          </div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Monday, December 4</p>
            <h1>{activeNav}</h1>
          </div>
          <div className="top-actions">
            <button className="icon-button" aria-label="Notifications"><Bell size={19} /></button>
          </div>
        </header>

        <div className="content">
          {activeNav === "Configure" ? (
            <section className="configure-module">
              <div className="configure-heading">
                <div>
                  <p className="eyebrow">Agent preferences</p>
                  <h2>Configure</h2>
                  <p>Choose how HAPPY Agent prepares replies, outreach, and job runs.</p>
                </div>
              </div>

              <div className="configure-integration-note" role="note">
                These preferences are saved in this browser and used by the available draft and run flows. Job analysis is available; Gmail/LinkedIn authorization, live message rewriting, and background automation are not connected in this demo.
              </div>

              <section className="gemini-connection-card" aria-labelledby="gemini-connection-title">
                <div>
                  <h3 id="gemini-connection-title">Gemini AI connection</h3>
                  <p>Check that your server-side Gemini API key works.</p>
                  <small>Job URLs and job-posting text are sent to Google Gemini for analysis. Your profile is not included; avoid submitting private or sensitive content.</small>
                </div>
                <button className="secondary-button" type="button" onClick={testGeminiConnection} disabled={geminiTestPending}>
                  {geminiTestPending ? "Checking connection..." : "Test Gemini connection"}
                </button>
                {geminiTestMessage && <p className="gemini-connection-success" role="status"><CheckCircle2 size={15} />{geminiTestMessage}</p>}
                {geminiTestError && <p className="gemini-connection-error" role="alert">{geminiTestError}</p>}
              </section>

              <div className="configure-tabs" role="tablist" aria-label="Configure sections">
                {(["Auto Reply", "Message Templates", "Connected Accounts", "Auto Run"] as const).map((tab) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={configureTab === tab}
                    className={configureTab === tab ? "active" : ""}
                    key={tab}
                    onClick={() => {
                      setConfigureTab(tab);
                      setConfigureMessage("");
                      setConfigureError("");
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {configureTab === "Auto Reply" ? (
                <form className="configure-panel" onSubmit={(event) => {
                  event.preventDefault();
                  saveConfigureSettings("Auto-reply settings saved.");
                }}>
                  <div className="configure-panel-heading">
                    <div><h3>Auto Reply</h3><p>Configure automatic email replies from your HAPPY Agent.</p></div>
                  </div>
                  <label className="configure-check-row configure-primary-check">
                    <input
                      type="checkbox"
                      checked={configureSettings.autoReplyEnabled}
                      onChange={(event) => updateConfigureSettings({ autoReplyEnabled: event.target.checked })}
                    />
                    <span><strong>Let the agent handle automatic email replies.</strong><small>When enabled, replies are handled only for the conversation types you select below.</small></span>
                  </label>

                  <div className="configure-setting-block">
                    <label className="configure-field-label" htmlFor="auto-reply-delay">After-hours reply delay</label>
                    <p>Wait this long before the agent responds outside your active hours.</p>
                    <select
                      id="auto-reply-delay"
                      value={configureSettings.autoReplyDelayHours}
                      onChange={(event) => updateConfigureSettings({ autoReplyDelayHours: Number(event.target.value) })}
                    >
                      {Array.from({ length: 24 }, (_, index) => index + 1).map((hours) => (
                        <option value={hours} key={hours}>After {hours} {hours === 1 ? "hour" : "hours"}</option>
                      ))}
                    </select>
                  </div>

                  <div className="configure-setting-block">
                    <div className="configure-field-label">Information the agent can handle</div>
                    <p>Select the recruiter conversation topics the agent may respond to.</p>
                    <div className="configure-option-grid">
                      {autoReplyTopics.map((topic) => (
                        <label className="configure-check-row" key={topic}>
                          <input
                            type="checkbox"
                            checked={configureSettings.autoReplyTopics.includes(topic)}
                            onChange={(event) => {
                              const topics = event.target.checked
                                ? [...configureSettings.autoReplyTopics, topic]
                                : configureSettings.autoReplyTopics.filter((selected) => selected !== topic);
                              updateConfigureSettings({ autoReplyTopics: topics });
                            }}
                          />
                          <span>{topic}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <button className="add-button configure-save-button" type="submit"><Save size={15} /> Save Auto-Reply Settings</button>
                </form>
              ) : configureTab === "Message Templates" ? (
                <section className="configure-panel">
                  <div className="configure-panel-heading">
                    <div><h3>Message Templates</h3><p>Set up your outreach messages for email and LinkedIn.</p></div>
                  </div>
                  <div className="template-channel-tabs" role="tablist" aria-label="Template channel">
                    {(["Gmail", "LinkedIn"] as const).map((channel) => (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={templateChannel === channel}
                        className={templateChannel === channel ? "active" : ""}
                        key={channel}
                        onClick={() => {
                          setTemplateChannel(channel);
                          setTemplateView("Rich Text");
                          setTemplateRewriteNotice("");
                          setConfigureMessage("");
                          setConfigureError("");
                        }}
                      >
                        {channel === "Gmail" ? "Gmail Template" : "LinkedIn Template"}
                      </button>
                    ))}
                  </div>

                  <div className="template-choice-grid">
                    {(["Template 1", "Write Your Own"] as const).map((mode) => {
                      const selectedMode = templateChannel === "Gmail"
                        ? configureSettings.gmailTemplateMode
                        : configureSettings.linkedinTemplateMode;
                      return (
                        <label className={`template-choice ${selectedMode === mode ? "selected" : ""}`} key={mode}>
                          <input
                            type="radio"
                            name={`${templateChannel.toLowerCase()}-template-mode`}
                            checked={selectedMode === mode}
                            onChange={() => updateConfigureSettings(
                              templateChannel === "Gmail"
                                ? { gmailTemplateMode: mode }
                                : { linkedinTemplateMode: mode },
                            )}
                          />
                          <span><strong>{mode === "Template 1" ? "Use Template 1" : "Write Your Own"}</strong><small>{mode === "Template 1" ? "Use the included outreach message." : "Customize and save your own message."}</small></span>
                        </label>
                      );
                    })}
                  </div>

                  {templateChannel === "Gmail" && configureSettings.gmailTemplateMode === "Write Your Own" && (
                    <label className="configure-template-subject">Email Subject
                      <input
                        value={configureSettings.gmailTemplateSubject}
                        onChange={(event) => updateConfigureSettings({ gmailTemplateSubject: event.target.value })}
                        placeholder="Interest in {{job_title}} at {{company}}"
                      />
                    </label>
                  )}

                  {templateChannel === "Gmail" ? (
                    configureSettings.gmailTemplateMode === "Write Your Own" ? (
                      <div className="configure-editor-section">
                        <label className="configure-field-label">Template Message</label>
                        <div className="configure-editor-toolbar">
                          <button type="button" className={templateView === "Rich Text" ? "selected" : ""} onClick={() => setTemplateView("Rich Text")}>Rich Text</button>
                          <button type="button" className={templateView === "View HTML" ? "selected" : ""} onClick={() => setTemplateView("View HTML")}>View HTML</button>
                          <button type="button" className="rewrite-button" onClick={() => setTemplateRewriteNotice("AI rewriting is unavailable until an AI service is connected.")}><Sparkles size={14} /> Rewrite Message</button>
                        </div>
                        {templateView === "Rich Text" ? (
                          <RichTextEditor
                            value={configureSettings.gmailTemplateMessage}
                            onChange={(gmailTemplateMessage) => updateConfigureSettings({ gmailTemplateMessage })}
                          />
                        ) : (
                          <pre className="configure-html-view">{configureSettings.gmailTemplateMessage}</pre>
                        )}
                        <p className="configure-helper-note">Your outreach will use this template.</p>
                        {templateRewriteNotice && <p className="configure-inline-note" role="status">{templateRewriteNotice}</p>}
                      </div>
                    ) : (
                      <div className="template-preview"><strong>Template 1 preview</strong><p>Hi there, I’m interested in the role and would love to connect. Best, {"{{name}}"}</p></div>
                    )
                  ) : (
                    configureSettings.linkedinTemplateMode === "Write Your Own" ? (
                      <div className="configure-editor-section">
                        <label className="configure-field-label">Template Message</label>
                        <div className="configure-editor-toolbar">
                          <button type="button" className={templateView === "Rich Text" ? "selected" : ""} onClick={() => setTemplateView("Rich Text")}>Rich Text</button>
                          <button type="button" className={templateView === "View HTML" ? "selected" : ""} onClick={() => setTemplateView("View HTML")}>View HTML</button>
                        </div>
                        {templateView === "Rich Text" ? (
                          <RichTextEditor
                            value={configureSettings.linkedinTemplateMessage}
                            onChange={(linkedinTemplateMessage) => updateConfigureSettings({ linkedinTemplateMessage })}
                          />
                        ) : (
                          <pre className="configure-html-view">{configureSettings.linkedinTemplateMessage}</pre>
                        )}
                        <p className="configure-helper-note">Your outreach will use this template.</p>
                      </div>
                    ) : (
                      <div className="template-preview"><strong>Template 1 preview</strong><p>Hi, I’m interested in this role and would love to connect and learn more.</p></div>
                    )
                  )}
                  {outreachTemplateContext && (
                    <section className="contact-outreach-preview" aria-label="Personalized outreach draft">
                      <div className="configure-panel-heading">
                        <div>
                          <h3>Draft for {outreachTemplateContext.contact.full_name}</h3>
                          <p>{outreachTemplateContext.contact.email} · {outreachTemplateContext.job.title} at {outreachTemplateContext.job.company}</p>
                        </div>
                        <button type="button" className="secondary-button" onClick={() => {
                          setOutreachTemplateContext(null);
                          setOutreachTemplateMessage("");
                        }}>Clear contact</button>
                      </div>
                      <AgentWorkflowSteps steps={agentWorkflowSteps} />
                      {externalProgressError && <p className="configure-inline-note" role="alert">{externalProgressError}</p>}
                      {templateChannel === "Gmail" && <p><strong>Subject:</strong> {personalizedOutreachSubject}</p>}
                      <pre>{personalizedOutreachBody}</pre>
                      <button
                        type="button"
                        className="add-button"
                        disabled={templateChannel === "Gmail" && outreachTemplateContext.contact.email_status !== "valid"}
                        onClick={launchOutreachTemplate}
                      >
                        {templateChannel === "Gmail" ? "Open email draft" : "Open LinkedIn and copy message"}
                      </button>
                      {outreachTemplateMessage && <p className="configure-inline-note" role="status">{outreachTemplateMessage}</p>}
                      <p className="configure-helper-note">Messages are not sent automatically. Review and send them yourself.</p>
                    </section>
                  )}
                  <button className="add-button configure-save-button" type="button" onClick={() => saveConfigureSettings(`${templateChannel} template saved.`)}><Save size={15} /> Save Template</button>
                </section>
              ) : configureTab === "Connected Accounts" ? (
                <form className="configure-panel" onSubmit={(event) => {
                  event.preventDefault();
                  saveConfigureSettings("Account outreach and follow-up preferences saved.");
                }}>
                  <div className="configure-panel-heading">
                    <div><h3>Connected Accounts</h3><p>Manage your connected accounts and control which channels HAPPY Agent can use.</p></div>
                  </div>
                  <p className="configure-section-label">Your Connected Accounts</p>
                  <div className="connected-account-grid">
                    {([
                      { name: "Gmail", enabled: configureSettings.gmailOutreachEnabled, followUps: configureSettings.gmailFollowUpsEnabled },
                      { name: "LinkedIn", enabled: configureSettings.linkedinOutreachEnabled, followUps: configureSettings.linkedinFollowUpsEnabled },
                    ] as const).map((account) => {
                      const isGmail = account.name === "Gmail";
                      return (
                        <article className="connected-account-card" key={account.name}>
                          <div className="connected-account-heading">
                            <div className={`connected-account-icon ${isGmail ? "gmail" : "linkedin"}`}>{isGmail ? <Mail size={18} /> : <Users size={18} />}</div>
                            <div><h4>{account.name}</h4><span className="account-status disconnected"><i /> Not connected</span></div>
                          </div>
                          <p className="connected-account-detail">No {account.name} account is linked. Account authorization is not configured in this workspace.</p>
                          <button type="button" className="secondary-button" disabled title="OAuth connection is not configured">Connect {account.name}</button>
                          <label className="configure-toggle-row">
                            <span><strong>Enable {account.name} outreach</strong><small>Preference applies after the account is connected.</small></span>
                            <input
                              type="checkbox"
                              role="switch"
                              checked={account.enabled}
                              onChange={(event) => updateConfigureSettings(isGmail
                                ? { gmailOutreachEnabled: event.target.checked }
                                : { linkedinOutreachEnabled: event.target.checked })}
                            />
                          </label>
                          <label className="configure-toggle-row">
                            <span><strong>{account.name} follow-ups</strong><small>Allow follow-up messages through this channel.</small></span>
                            <input
                              type="checkbox"
                              role="switch"
                              checked={account.followUps}
                              onChange={(event) => updateConfigureSettings(isGmail
                                ? { gmailFollowUpsEnabled: event.target.checked }
                                : { linkedinFollowUpsEnabled: event.target.checked })}
                            />
                          </label>
                        </article>
                      );
                    })}
                  </div>
                  <button className="add-button configure-save-button" type="submit"><Save size={15} /> Save Account Settings</button>
                </form>
              ) : (
                <form className="configure-panel" onSubmit={(event) => {
                  event.preventDefault();
                  saveConfigureSettings("Auto Run settings saved.");
                }}>
                  <div className="configure-panel-heading">
                    <div><h3>Auto Run</h3><p>Allow HAPPY Agent to automatically discover and apply for relevant job opportunities on your behalf.</p></div>
                  </div>
                  <label className="configure-check-row configure-primary-check">
                    <input
                      type="checkbox"
                      checked={configureSettings.autoRunEnabled}
                      onChange={(event) => updateConfigureSettings({ autoRunEnabled: event.target.checked })}
                    />
                    <span><strong>Let HAPPY Agent find and apply to relevant jobs on my behalf after 2 days of inactivity.</strong><small>Uses your profile and saved preferences to identify matching opportunities.</small></span>
                  </label>
                  <div className="configure-setting-block">
                    <div className="configure-field-label">Outreach Mode</div>
                    <p>Choose whether the agent prepares actions for your review or handles configured activities automatically.</p>
                    <div className="outreach-mode-cards">
                      {(["Auto", "Manual"] as const).map((mode) => (
                        <label className={`outreach-mode-card ${configureSettings.outreachMode === mode ? "selected" : ""}`} key={mode}>
                          <input
                            type="radio"
                            name="configure-outreach-mode"
                            checked={configureSettings.outreachMode === mode}
                            onChange={() => updateConfigureSettings({ outreachMode: mode })}
                          />
                          <span><strong>{mode} Mode</strong><small>{mode === "Auto"
                            ? "Use saved templates and follow configured reply and follow-up preferences."
                            : "Prepare actions for you to review and approve before execution."}</small></span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <button className="add-button configure-save-button" type="submit"><Save size={15} /> Save Auto Run Settings</button>
                </form>
              )}
              {configureSettingsLoaded && configureMessage && <p className="configure-feedback" role="status"><CheckCircle2 size={16} />{configureMessage}</p>}
              {configureError && <p className="configure-error" role="alert">{configureError}</p>}
            </section>
          ) : activeNav === "Profile" ? (
            <section className="profile-page">
              <div className="profile-intro">
                <div className="avatar profile-avatar">
                  {profile.fullName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="eyebrow">Your account</p>
                  <h2>{profile.fullName || deriveNameFromEmail(userEmail)}</h2>
                  <p>{userEmail ? `${userEmail} · ` : ""}Keep your profile and job preferences up to date to improve your matches.</p>
                </div>
              </div>

              <form className="profile-form" key={profileSnapshot ?? "new-profile"} onSubmit={saveProfile}>
                <section className="panel profile-panel">
                  <div className="panel-heading">
                    <div><h2>Resume & contact</h2><p>Upload your resume to auto-fill your profile and refresh matching jobs</p></div>
                  </div>
                  <div className="profile-fields">
                    <div className="field-wide resume-upload-box">
                      <div className="resume-upload-copy">
                        <strong><FileText size={16} /> Upload resume (PDF, DOCX, TXT)</strong>
                        <small>
                          {uploadedResumeName
                            ? `Last uploaded: ${uploadedResumeName}`
                            : "Automatically extracts your name, role, skills, experience, and preferred locations."}
                        </small>
                      </div>
                      <label className="secondary-button resume-upload-button">
                        <Upload size={15} />
                        <span>{resumeUploadPending ? "Parsing resume…" : "Choose resume file"}</span>
                        <input
                          type="file"
                          accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                          onChange={handleResumeUpload}
                          disabled={resumeUploadPending}
                          hidden
                        />
                      </label>
                    </div>
                    {resumeUploadMessage && (
                      <p className="field-wide save-message" role="status"><CheckCircle2 size={15} />{resumeUploadMessage}</p>
                    )}
                    {resumeUploadError && (
                      <p className="field-wide save-error" role="alert">{resumeUploadError}</p>
                    )}
                    <label className="field-wide">Resume link<input name="resumeLink" type="url" defaultValue={profile.resumeLink} placeholder="Paste a link to your resume" /></label>
                    <label>Full name<input name="fullName" required defaultValue={profile.fullName} /></label>
                    <label>Phone number<input name="phoneNumber" type="tel" defaultValue={profile.phoneNumber} placeholder="+1 555 123 4567" /></label>
                    <label className="field-wide">LinkedIn profile<input name="linkedinProfile" type="url" defaultValue={profile.linkedinProfile} placeholder="https://www.linkedin.com/in/your-profile" /></label>
                  </div>
                </section>

                <section className="panel profile-panel">
                  <div className="panel-heading">
                    <div><h2>Background</h2><p>Your current role and experience</p></div>
                  </div>
                  <div className="profile-fields">
                    <SearchableInput
                      label="Current role"
                      name="currentRole"
                      value={profile.currentRole}
                      options={jobTitleOptions}
                      placeholder="Search or enter a job title"
                    />
                    <div className="experience-selectors field-wide">
                      <label>Years of experience
                        <select name="experienceYears" defaultValue={profile.experienceYears}>
                          <option value="">Select years</option>
                          {Array.from({ length: 41 }, (_, year) => (
                            <option value={String(year)} key={year}>{year} {year === 1 ? "year" : "years"}</option>
                          ))}
                        </select>
                      </label>
                      <label>Months of experience
                        <select name="experienceMonths" defaultValue={profile.experienceMonths}>
                          <option value="">Select months</option>
                          {Array.from({ length: 12 }, (_, month) => (
                            <option value={String(month)} key={month}>{month} {month === 1 ? "month" : "months"}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label>Notice period
                      <select name="noticePeriod" defaultValue={profile.noticePeriod}>
                        <option value="">Select notice period</option>
                        <option value="15 days">15 days</option>
                        <option value="30 days">30 days</option>
                        <option value="45 days">45 days</option>
                        <option value="60 days">60 days</option>
                        <option value="More than 60 days">More than 60 days</option>
                      </select>
                    </label>
                  </div>
                </section>

                <section className="panel profile-panel">
                  <div className="panel-heading">
                    <div><h2>Compensation</h2><p>Share your current and expected compensation</p></div>
                  </div>
                  <div className="profile-fields">
                    <label>Current CTC (₹ lakhs/year)<input name="currentCtc" type="number" min="0" step="0.1" defaultValue={profile.currentCtc} placeholder="e.g. 18" /></label>
                    <label>Expected CTC (₹ lakhs/year)<input name="expectedCtc" type="number" min="0" step="0.1" defaultValue={profile.expectedCtc} placeholder="e.g. 24" /></label>
                  </div>
                </section>

                <section className="panel profile-panel">
                  <div className="panel-heading">
                    <div><h2>Where and how you’ll work</h2><p>Set your location and work arrangement preferences</p></div>
                  </div>
                  <div className="profile-fields">
                    <SearchableMultiSelect
                      name="preferredLocations"
                      label="Preferred locations"
                      initialValues={profile.preferredLocations}
                      options={locationOptions}
                      placeholder="Search and add locations"
                    />
                    <label>Open to
                      <select name="openTo" defaultValue={profile.openTo}>
                        <option value="Remote">Remote</option>
                        <option value="On-site">On-site</option>
                        <option value="Both">Both remote and on-site</option>
                      </select>
                    </label>
                  </div>
                </section>

                <section className="panel profile-panel">
                  <div className="panel-heading">
                    <div><h2>Skills & target roles</h2><p>Help us find roles and companies that fit</p></div>
                  </div>
                  <div className="profile-fields">
                    <SearchableMultiSelect
                      name="skills"
                      label="Skills"
                      initialValues={profile.skills}
                      options={skillOptions}
                      placeholder="Search skills, then select or add your own"
                    />
                    <label className="field-wide">Job titles that describe you<textarea name="jobTitles" rows={3} defaultValue={profile.jobTitles} placeholder="e.g. Product Designer, UX Lead" /></label>
                  </div>
                </section>

                <section className="panel profile-panel">
                  <div className="panel-heading">
                    <div><h2>Company preferences</h2><p>Choose company types, or keep the search open to all</p></div>
                  </div>
                  <div className="profile-fields">
                    <div className="field-wide company-type-field">
                      <span className="field-label">Types of companies you’re targeting</span>
                      <CompanyTypeSelection
                        initialTypes={profile.companyTypes}
                        initiallyOpenToAny={profile.anyCompanyType}
                      />
                    </div>
                  </div>
                </section>

                <div className="profile-save-row">
                  <div aria-live="polite">
                    {profileMessage && <span className="save-message"><Check size={15} />{profileMessage}</span>}
                    {(profileError || profileLoadError) && <span className="save-error">{profileError || "Saved profile data couldn't be read. Saving this form will replace it."}</span>}
                  </div>
                  <button className="add-button" type="submit"><Save size={16} /> Save profile</button>
                </div>
              </form>

              <section className="panel profile-panel profile-jobs-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Matching Job Search</h2>
                    <p>
                      {jobMarketplaceLoading
                        ? "Searching live jobs based on your profile…"
                        : jobMarketplaceError
                          ? jobMarketplaceError
                          : marketplaceJobs.length
                            ? `${marketplaceJobs.length} live jobs matched for ${profileRoleTitles.join(", ") || "your profile"}`
                            : jobMarketplaceMessage || "Upload your resume or add a target role to see matching jobs."}
                    </p>
                  </div>
                  <button type="button" className="text-button" onClick={() => setActiveNav("Jobs")}>
                    View all in Jobs <ArrowRight size={14} />
                  </button>
                </div>
                <div className="platform-launch-bar">
                  <span>Open live search in your browser:</span>
                  {buildPlatformSearchLinks(
                    profileRoleTitles[0] || profile.skills.slice(0, 2).join(" "),
                    profile.preferredLocations[0] || "",
                  ).map((item) => (
                    <a
                      key={item.platform}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="secondary-button platform-launch-link"
                    >
                      Search {item.platform} <ArrowUpRight size={13} />
                    </a>
                  ))}
                </div>
                {marketplaceJobs.length > 0 && (
                  <div className="profile-matched-jobs">
                    {marketplaceJobs.slice(0, 4).map((job) => (
                      <article className="recommended-job-card" key={job.id}>
                        <div className="job-card-head">
                          <div className="company-badge">{job.logo}</div>
                          <div>
                            <strong>{job.title}</strong>
                            <span>{job.company}</span>
                          </div>
                        </div>
                        <p className="job-meta"><MapPin size={13} /> {job.location}</p>
                        <div className="job-card-actions">
                          <button type="button" className="job-run-button" onClick={() => runAgentForJob(job)}>
                            <Sparkles size={14} /> Run Agent
                          </button>
                          <a className="marketplace-source-link" href={job.sourceUrl} target="_blank" rel="noreferrer">
                            Listing <ArrowUpRight size={12} />
                          </a>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </section>
          ) : activeNav === "Sales" ? (
            <section className="sales-module">
              <div className="overview-heading">
                <div>
                  <p className="eyebrow">Projects & client acquisition</p>
                  <h2>Sales & Projects Search</h2>
                  <p>Search live contract/project opportunities, track client leads, and send tailored pitches.</p>
                </div>
                <div className="sales-header-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setSalesShowCustomForm((current) => !current)}
                  >
                    <Plus size={15} /> {salesShowCustomForm ? "Close custom lead" : "Add custom project"}
                  </button>
                  <button
                    type="button"
                    className="add-button"
                    onClick={() => void searchSalesProjects()}
                    disabled={salesSearchLoading}
                  >
                    <FolderSearch size={15} /> {salesSearchLoading ? "Searching…" : "Find Projects"}
                  </button>
                </div>
              </div>

              <form className="panel sales-search-panel" onSubmit={searchSalesProjects}>
                <div className="sales-search-grid">
                  <label>
                    Project keywords / tech stack
                    <input
                      type="text"
                      value={salesQuery}
                      onChange={(event) => setSalesQuery(event.target.value)}
                      placeholder={profile.skills.slice(0, 3).join(", ") || "e.g. Next.js, AI Automation, React, SaaS"}
                    />
                  </label>
                  <label>
                    Category
                    <select value={salesCategory} onChange={(event) => setSalesCategory(event.target.value)}>
                      <option value="All">All categories</option>
                      <option value="Software">Software & Engineering</option>
                      <option value="Design">Design & Product</option>
                      <option value="Marketing">Marketing & Growth</option>
                      <option value="Data">Data & AI</option>
                      <option value="Sales">Sales & Business</option>
                    </select>
                  </label>
                  <label>
                    Engagement type
                    <select value={salesEngagementType} onChange={(event) => setSalesEngagementType(event.target.value)}>
                      <option value="All">All types</option>
                      <option value="Contract">Contract</option>
                      <option value="Freelance">Freelance</option>
                      <option value="Part-time">Part-time / Retainer</option>
                    </select>
                  </label>
                  <label>
                    Region
                    <input
                      type="text"
                      value={salesRegion}
                      onChange={(event) => setSalesRegion(event.target.value)}
                      placeholder="e.g. US, Europe, India, Worldwide"
                    />
                  </label>
                </div>
                <div className="sales-search-footer">
                  <span>
                    {salesSearchError ? (
                      <strong className="save-error">{salesSearchError}</strong>
                    ) : salesSearchMessage ? (
                      salesSearchMessage
                    ) : (
                      "Searches live Himalayas & Remotive project/contract listings."
                    )}
                  </span>
                  <button type="submit" className="add-button" disabled={salesSearchLoading}>
                    <Search size={15} /> {salesSearchLoading ? "Searching…" : "Search Projects"}
                  </button>
                </div>
              </form>

              {salesShowCustomForm && (
                <form className="panel sales-custom-form" onSubmit={addCustomSalesLead}>
                  <div className="panel-heading">
                    <div><h3>Add Custom Project / Client Lead</h3><p>Track an inbound or outbound project opportunity in your pipeline</p></div>
                  </div>
                  <div className="profile-fields">
                    <label>Project title<input name="projectTitle" required placeholder="e.g. SaaS Dashboard Redesign" /></label>
                    <label>Client / Company<input name="clientCompany" required placeholder="e.g. Acme Labs" /></label>
                    <label>Project or website URL<input name="projectUrl" type="url" placeholder="https://example.com" /></label>
                    <label>Estimated budget / rate<input name="budget" placeholder="e.g. $5,000 fixed or $80/hr" /></label>
                    <label>Client email<input name="contactEmail" type="email" placeholder="founder@company.com" /></label>
                    <label className="field-wide">Scope / notes<textarea name="notes" rows={2} placeholder="Key deliverables, timeline, or pitch notes" /></label>
                  </div>
                  <div className="modal-actions">
                    <button type="button" className="secondary-button" onClick={() => setSalesShowCustomForm(false)}>Cancel</button>
                    <button type="submit" className="add-button"><Plus size={15} /> Save to Pipeline</button>
                  </div>
                </form>
              )}

              {salesPitchFeedback && (
                <p className="configure-feedback" role="status"><CheckCircle2 size={15} />{salesPitchFeedback}</p>
              )}

              <div className="sales-workspace-grid">
                <section className="panel sales-results-panel">
                  <div className="panel-heading">
                    <div><h3>Live Project Opportunities ({salesProjects.length})</h3><p>Click Save to Pipeline to prepare a tailored pitch</p></div>
                  </div>
                  {salesProjects.length === 0 ? (
                    <div className="sales-empty-state">
                      <FolderSearch size={28} />
                      <p>Run a search above to discover live contract & project opportunities.</p>
                    </div>
                  ) : (
                    <div className="sales-project-list">
                      {salesProjects.map((project) => {
                        const alreadySaved = salesPipeline.some((lead) => lead.id === project.id);
                        return (
                          <article className="sales-project-card" key={project.id}>
                            <div className="sales-project-head">
                              <div>
                                <strong>{project.title}</strong>
                                <span>{project.company} · {project.sourcePlatform} · {project.engagementType}</span>
                              </div>
                              <span className="sales-score-pill">{project.relevanceScore}% fit</span>
                            </div>
                            <p className="sales-project-desc">{project.description}</p>
                            <p className="sales-pitch-angle"><strong>Pitch angle:</strong> {project.pitchAngle}</p>
                            <div className="sales-project-meta">
                              <span><MapPin size={12} /> {project.location}</span>
                              <span>{project.compensation}</span>
                            </div>
                            <div className="sales-project-actions">
                              <button
                                type="button"
                                className={alreadySaved ? "secondary-button" : "add-button"}
                                onClick={() => saveProjectToPipeline(project)}
                              >
                                {alreadySaved ? "In Pipeline" : "Save to Pipeline"}
                              </button>
                              {project.sourceUrl && (
                                <a className="marketplace-source-link" href={project.sourceUrl} target="_blank" rel="noreferrer">
                                  View listing <ArrowUpRight size={13} />
                                </a>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="panel sales-pipeline-panel">
                  <div className="panel-heading">
                    <div><h3>Your Sales Pipeline ({salesPipeline.length})</h3><p>Manage stages and send pitches from your profile</p></div>
                  </div>
                  {salesPipeline.length === 0 ? (
                    <div className="sales-empty-state">
                      <TrendingUp size={28} />
                      <p>Save a project from search results or add a custom client lead.</p>
                    </div>
                  ) : (
                    <div className="sales-pipeline-list">
                      {salesPipeline.map((lead) => {
                        const isSelected = salesSelectedLeadId === lead.id;
                        const pitchText = buildSalesPitchText(lead);
                        const mailtoHref = `mailto:${encodeURIComponent(lead.contactEmail)}?subject=${encodeURIComponent(`Proposal for ${lead.title} (${lead.company})`)}&body=${encodeURIComponent(pitchText)}`;
                        return (
                          <article className="sales-lead-card" key={lead.id}>
                            <div className="sales-project-head">
                              <div>
                                <strong>{lead.title}</strong>
                                <span>{lead.company} · {lead.compensation}</span>
                              </div>
                              <select
                                aria-label={`Stage for ${lead.title}`}
                                value={lead.stage}
                                onChange={(event) => updateSalesLead(lead.id, { stage: event.target.value as SalesLeadStage })}
                              >
                                <option value="New Lead">New Lead</option>
                                <option value="Contacted">Contacted</option>
                                <option value="Proposal Sent">Proposal Sent</option>
                                <option value="Won">Won</option>
                                <option value="Archived">Archived</option>
                              </select>
                            </div>
                            <div className="sales-lead-controls">
                              <input
                                type="email"
                                value={lead.contactEmail}
                                onChange={(event) => updateSalesLead(lead.id, { contactEmail: event.target.value })}
                                placeholder="Client contact email (optional)"
                              />
                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() => setSalesSelectedLeadId(isSelected ? null : lead.id)}
                              >
                                {isSelected ? "Hide Pitch" : "Prepare Pitch"}
                              </button>
                              <button
                                type="button"
                                className="text-button"
                                onClick={() => removeSalesLead(lead.id)}
                              >
                                Remove
                              </button>
                            </div>
                            {isSelected && (
                              <div className="sales-pitch-box">
                                <textarea readOnly rows={7} value={pitchText} />
                                <div className="sales-project-actions">
                                  <a className="add-button" href={mailtoHref}>
                                    <Mail size={14} /> Open Email Pitch
                                  </a>
                                  <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() => {
                                      void navigator.clipboard?.writeText(pitchText);
                                      setSalesPitchFeedback("Pitch copied to clipboard.");
                                    }}
                                  >
                                    Copy Pitch
                                  </button>
                                </div>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </section>
          ) : activeNav === "Overview" ? (
            <>
              <div className="overview-heading">
                <div>
                  <p className="eyebrow">Your job search at a glance</p>
                  <h2>Good morning, {profile.fullName.split(/\s+/)[0]}</h2>
                  <p>Track referrals, run your agent, and stay on top of what’s next.</p>
                </div>
                <span className="today-badge"><span />Today’s activity</span>
              </div>

              <section className="dashboard-section" aria-labelledby="daily-activity-title">
                <div className="section-heading">
                  <div><h2 id="daily-activity-title">Daily referral run statistics</h2><p>Your activity so far today</p></div>
                </div>
                <div className="daily-stat-grid">
                  {[
                    { label: "Referral runs", value: dailyRuns, detail: "Runs started today", icon: <Send size={17} />, action: () => navigateToActivity({ runBy: "Agent" }) },
                    { label: "Successful runs", value: agentActivities.filter((activity) => activity.status === "Completed").length, detail: "Agent runs completed", icon: <CheckCircle2 size={17} />, action: () => navigateToActivity({ runBy: "Agent", status: "Completed" }) },
                    { label: "Jobs processed", value: agentActivities.length, detail: "Across all applications", icon: <BriefcaseBusiness size={17} />, action: () => navigateToActivity({ runBy: "Agent" }) },
                    { label: "Referrals found", value: activities.filter((activity) => activity.runBy === "Referral").length, detail: "Potential introductions", icon: <Users size={17} />, action: () => navigateToActivity({ runBy: "Referral" }) },
                  ].map((stat) => (
                    <button className="daily-stat-card is-clickable" type="button" onClick={stat.action} key={stat.label}>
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
                  <span className="hero-kicker"><Sparkles size={14} /> Your AI job application agent</span>
                  <h2 id="agent-panel-title">Ready for your next opportunity?</h2>
                  <p>Paste a LinkedIn job posting and let your agent prepare the next step.</p>
                </div>
                <form className="agent-form" onSubmit={runAgentForUrl}>
                  <label htmlFor="linkedin-job-url">LinkedIn job URL</label>
                  <div className="agent-url-row">
                    <input
                      id="linkedin-job-url"
                      type="url"
                      required
                      value={agentUrl}
                      onChange={(event) => {
                        setAgentUrl(event.target.value);
                        setAgentError("");
                      }}
                      placeholder="https://www.linkedin.com/jobs/view/..."
                    />
                    <button type="submit" className="add-button"><Sparkles size={16} /> Run Agent</button>
                  </div>
                  {agentError && <p className="agent-error" role="alert">{agentError}</p>}
                </form>
              </section>

              <section className="dashboard-section" aria-labelledby="journey-title">
                <div className="section-heading">
                  <div><h2 id="journey-title">My job application journey</h2><p>A snapshot of your progress</p></div>
                  <button className="text-button" onClick={() => setActiveNav("Jobs")}>View applications <ArrowRight size={14} /></button>
                </div>
                <div className="journey-grid">
                  {[
                    { label: "Jobs processed", value: agentActivities.length, detail: "Agent runs across your search", progress: `${Math.min(agentActivities.length * 10, 100)}%`, icon: <BriefcaseBusiness size={18} />, action: () => navigateToActivity({ runBy: "Agent" }), disabled: false },
                    { label: "Currently in queue", value: queuedActivities.length, detail: queuedActivities.length ? "Moving through your pipeline" : "No jobs currently queued", progress: `${queuedActivities.length ? Math.min(queuedActivities.length * 20, 100) : 0}%`, icon: <Clock3 size={18} />, action: navigateToQueue, disabled: queuedActivities.length === 0 },
                    { label: "Positive responses", value: positiveResponses.length, detail: "From hiring teams", progress: `${Math.min(positiveResponses.length * 20, 100)}%`, icon: <CheckCircle2 size={18} />, action: () => navigateToActivity({ tab: "Responses", positiveOnly: true }), disabled: false },
                  ].map((metric) => (
                    <button className={`journey-card is-clickable${metric.disabled ? " is-disabled" : ""}`} type="button" key={metric.label} onClick={metric.action} disabled={metric.disabled} aria-label={`${metric.label}: ${metric.value}${metric.disabled ? ". No jobs currently queued." : ". View details."}`}>
                      <div className="journey-card-heading"><span>{metric.icon}</span><small>{metric.label}</small></div>
                      <strong>{metric.value}</strong>
                      <p>{metric.detail}</p>
                      <div className="journey-progress" aria-label={`${metric.progress} progress`}><span style={{ width: metric.progress }} /></div>
                    </button>
                  ))}
                </div>
              </section>

              <section className="dashboard-section" aria-labelledby="recommended-jobs-title">
                <div className="section-heading">
                  <div>
                    <h2 id="recommended-jobs-title">Recommended jobs for you</h2>
                    <p>
                      {profileRoleTitles.length
                        ? `Live remote jobs matching ${profileRoleTitles.slice(0, 3).join(", ")}${profile.skills.length ? ` and skills like ${profile.skills.slice(0, 3).join(", ")}` : ""}.`
                        : "Add a current role or target job title to your profile to see matching live jobs."}
                      {" "}Listings from{" "}
                      <a href="https://himalayas.app/" target="_blank" rel="noreferrer">Himalayas</a>.
                    </p>
                  </div>
                  <button className="text-button" onClick={() => setActiveNav("Jobs")}>View all <ArrowRight size={14} /></button>
                </div>
                {jobMarketplaceLoading ? (
                  <div className="jobs-empty-state" role="status">
                    <Clock3 size={22} />
                    <strong>Loading live job recommendations</strong>
                    <span>Searching current openings for your selected roles.</span>
                  </div>
                ) : jobMarketplaceError ? (
                  <div className="jobs-empty-state" role="alert">
                    <CircleHelp size={22} />
                    <strong>Live job listings could not be loaded</strong>
                    <span>{jobMarketplaceError}</span>
                    <button className="secondary-button" type="button" onClick={() => setMarketplaceRefreshKey((current) => current + 1)}>
                      Try again
                    </button>
                  </div>
                ) : recommendedJobs.length ? (
                  <div className="recommended-job-grid">
                    {recommendedJobs.map((job) => (
                      <article className="recommended-job-card" key={job.id}>
                        <div className="job-card-top">
                          {job.logoUrl ? (
                            <img className="company-logo company-logo-image" src={job.logoUrl} alt={`${job.company} logo`} loading="lazy" />
                          ) : (
                            <div className={`company-logo logo-${job.logo.toLowerCase()}`}>{job.logo}</div>
                          )}
                          <span className="match-score">Live listing</span>
                        </div>
                        <h3>{job.title}</h3>
                        <p className="company-name">{job.company}</p>
                        <p className="recommended-location"><MapPin size={14} />{job.location}</p>
                        <div className="marketplace-job-links">
                          <a href={job.sourceUrl} target="_blank" rel="noreferrer">Source: Himalayas</a>
                          <button
                            type="button"
                            onClick={() => void runAgentForJob(job)}
                            disabled={externalAgentPending}
                          >
                            {externalAgentPending ? "Starting agent…" : "Apply"} <ArrowUpRight size={13} />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="jobs-empty-state">
                    <Search size={22} />
                    <strong>{jobMarketplaceMessage || "No live marketplace jobs match your selected roles right now."}</strong>
                    <span>Himalayas currently supplies remote roles. Update your role/location preferences or refresh later.</span>
                    <button className="secondary-button" type="button" onClick={() => setMarketplaceRefreshKey((current) => current + 1)}>
                      Refresh listings
                    </button>
                  </div>
                )}
              </section>

              <section className="dashboard-section next-moves-section" aria-labelledby="next-moves-title">
                <div className="section-heading">
                  <div><h2 id="next-moves-title">Your Next Moves</h2><p>Important responses and actions that need your attention</p></div>
                </div>
                <div className="next-moves-grid">
                  <article className="move-card positive-move-card">
                    <div className="move-card-heading">
                      <span className="move-icon positive-icon"><CheckCircle2 size={18} /></span>
                      <div><h3>Positive Responses</h3><p>1 response needs your attention</p></div>
                      <strong className="move-count">1</strong>
                    </div>
                    <div className="response-preview">
                      <span className="response-status">Interview invitation</span>
                      <strong>Sarah Chen · Figma</strong>
                      <p>They’d like to schedule an introductory call about the Senior Product Designer role.</p>
                    </div>
                    <button className="move-action-button" onClick={() => setShowPositiveResponse(true)}>
                      View Response <ArrowUpRight size={15} />
                    </button>
                  </article>

                  <article className="move-card">
                    <div className="move-card-heading">
                      <span className="move-icon pending-icon"><Clock3 size={18} /></span>
                      <div><h3>Pending Actions</h3><p>Tasks to keep your search moving</p></div>
                      <strong className="move-count">2</strong>
                    </div>
                    <div className="pending-task">
                      <span className="task-marker" />
                      <div><strong>Send a follow-up</strong><small>Product Designer · Linear · Due today</small></div>
                      <button className="task-action" aria-label="Review Linear follow-up" onClick={() => {
                        setActiveNav("Jobs");
                        const linearJob = jobs.find((job) => job.company === "Linear");
                        if (linearJob) openJob(linearJob, "Hi there,\n\nI wanted to follow up on my application for the Product Designer role. I’m still very interested and would be happy to share anything else that would be helpful.\n\nBest,\nAlex");
                      }}><ArrowUpRight size={16} /></button>
                    </div>
                    <div className="pending-task">
                      <span className="task-marker" />
                      <div><strong>Confirm interview times</strong><small>Senior Product Designer · Figma</small></div>
                      <button className="task-action" aria-label="Review Figma interview" onClick={() => {
                        setActiveNav("Jobs");
                        const figmaJob = jobs.find((job) => job.company === "Figma");
                        if (figmaJob) openJob(figmaJob, "Hi Sarah,\n\nThank you for the invitation. I’d be glad to meet and discuss the Senior Product Designer role. I’m available this week and can coordinate a time that works for your team.\n\nBest,\nAlex");
                      }}><ArrowUpRight size={16} /></button>
                    </div>
                  </article>
                </div>
              </section>
            </>
          ) : activeNav === "My Activity" ? (
            <section className="activity-module">
              <div className="activity-page-heading">
                <div>
                  <p className="eyebrow">Application tracking</p>
                  <h2>My Activity</h2>
                  <p>See what’s in progress, what needs follow-up, and where you’ve heard back.</p>
                </div>
                <span className="activity-total">{activities.length} tracked jobs</span>
              </div>

              <div className="activity-toolbar">
                <label className="activity-search">
                  <Search size={17} />
                  <input
                    type="search"
                    value={activitySearch}
                    onChange={(event) => setActivitySearch(event.target.value)}
                    placeholder="Search by company or job title"
                    aria-label="Search activity by company or job title"
                  />
                </label>
                <button className="add-button" onClick={() => {
                  setActivityPasteOpen((open) => !open);
                  setActivityJobUrlError("");
                  setActivityJobRunStatus("");
                }}><Plus size={16} /> Paste Link</button>
              </div>

              {activityPasteOpen && (
                <form className="activity-paste-form" onSubmit={runActivityAgentFromUrl}>
                  <div>
                    <label htmlFor="activity-job-url">Paste a LinkedIn, Naukri, or Indeed job link</label>
                    <p>We’ll detect the platform and add the agent run to your activity.</p>
                  </div>
                  <div className="activity-paste-controls">
                    <input
                      id="activity-job-url"
                      type="url"
                      required
                      value={activityJobUrl}
                      onChange={(event) => {
                        setActivityJobUrl(event.target.value);
                        setActivityJobUrlError("");
                      }}
                      placeholder="https://..."
                    />
                    <button className="add-button" type="submit"><Sparkles size={15} /> Run Agent</button>
                  </div>
                  {activityJobUrlError && <p className="activity-error" role="alert">{activityJobUrlError}</p>}
                </form>
              )}
              {activityJobRunStatus && <p className="activity-run-status" role="status">{activityJobRunStatus}</p>}

              <div className="activity-tabs" role="tablist" aria-label="Activity filters">
                {(["All Activity", "Upcoming Follow-Ups", "Responses", "Reminder Alerts"] as const).map((tab) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activityTab === tab}
                    className={activityTab === tab ? "active" : ""}
                    key={tab}
                    onClick={() => setActivityTab(tab)}
                  >
                    {tab}<span>{activityTabCounts[tab]}</span>
                  </button>
                ))}
              </div>

              <section className="activity-filter-panel" aria-label="Advanced activity filters">
                <div className="activity-filter-heading">
                  <div><h3>Advanced filters</h3><p>Combine filters to narrow your activity history.</p></div>
                  <button className="text-button" onClick={() => {
                    setActivityRunByFilter("All");
                    setActivityStatusFilter("All statuses");
                    setActivityReferralStatusFilter("All statuses");
                    setActivityFromDate("");
                    setActivityToDate("");
                    setActivityPositiveOnly(false);
                  }}>Clear filters</button>
                </div>
                <div className="activity-filters">
                  <label>Run By
                    <select value={activityRunByFilter} onChange={(event) => setActivityRunByFilter(event.target.value)}>
                      <option value="All">All</option><option value="Referral">Referral</option><option value="Agent">Agent</option>
                    </select>
                  </label>
                  <label>Application Status
                    <select value={activityStatusFilter} onChange={(event) => setActivityStatusFilter(event.target.value as "All statuses" | ActivityStatus)}>
                      <option>All statuses</option><option>Completed</option><option>Pending</option>
                    </select>
                  </label>
                  <label>Referral Status
                    <select value={activityReferralStatusFilter} onChange={(event) => setActivityReferralStatusFilter(event.target.value)}>
                      <option>All statuses</option>
                      {[...new Set(activities.map((activity) => activity.referralStatus))].map((status) => <option key={status}>{status}</option>)}
                    </select>
                  </label>
                  <label>From Date<input type="date" value={activityFromDate} onChange={(event) => setActivityFromDate(event.target.value)} /></label>
                  <label>To Date<input type="date" value={activityToDate} onChange={(event) => setActivityToDate(event.target.value)} /></label>
                </div>
                {activityTab === "Responses" && (
                  <label className="positive-response-filter">
                    <input type="checkbox" checked={activityPositiveOnly} onChange={(event) => setActivityPositiveOnly(event.target.checked)} />
                    <span>Positive Responses Only</span>
                  </label>
                )}
              </section>

              <div className="activity-table-wrap">
                <table className="activity-table">
                  <thead>
                    <tr>
                      <th scope="col">Job / Company</th>
                      <th scope="col">Run Type</th>
                      <th scope="col">Run By</th>
                      <th scope="col">Status</th>
                      <th scope="col">Reached Out</th>
                      <th scope="col">Last Activity Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredActivities.length ? filteredActivities.map((activity) => (
                      <tr key={activity.id}>
                        <td>
                          <div className="activity-job-cell">
                            <div className={`activity-logo logo-${activity.logo.toLowerCase()}`}>{activity.logo}</div>
                            <div><strong>{activity.jobTitle}</strong><span>{activity.company}</span></div>
                          </div>
                        </td>
                        <td><span className={`run-type-badge run-${activity.runType.toLowerCase()}`}>{activity.runType}</span></td>
                        <td><span className="run-by-value">{activity.runBy}</span></td>
                        <td><span className={`activity-status status-${activity.status.toLowerCase()}`}>{activity.status}</span></td>
                        <td><span className={`reached-out ${activity.reachedOut ? "yes" : "no"}`}>{activity.reachedOut ? "Yes" : "No"}</span></td>
                        <td className="activity-date">{formatActivityDate(activity.lastActivityDate)}</td>
                      </tr>
                    )) : (
                      <tr><td className="activity-empty" colSpan={6}>No activity matches your filters.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ) : activeNav === "Jobs" ? (
            <section className="jobs-module">
              <div className="jobs-module-header">
                <div>
                  <p className="eyebrow">Job discovery</p>
                  <h2>Find your next move</h2>
                  <p>Explore opportunities, ask for referrals, or run your agent on a job link.</p>
                  <p className="marketplace-attribution">
                    Live remote listings from <a href="https://himalayas.app/" target="_blank" rel="noreferrer">Himalayas</a>; results refresh hourly.
                  </p>
                </div>
                <span className="jobs-total"><BriefcaseBusiness size={16} />{jobs.length} jobs in your workspace</span>
              </div>

              <div className="jobs-subnav" role="tablist" aria-label="Jobs sections">
                {(["All Jobs", "HAPPY", "Run Agent"] as const).map((section) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={jobsSection === section}
                    className={jobsSection === section ? "active" : ""}
                    key={section}
                    onClick={() => setJobsSection(section)}
                  >
                    {section === "HAPPY" ? "HAPPY Referrals" : section}
                  </button>
                ))}
                {queuedActivities.length > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={jobsSection === "Queue"}
                    className={jobsSection === "Queue" ? "active" : ""}
                    onClick={() => setJobsSection("Queue")}
                  >
                    Queue <span className="queue-tab-count">{queuedActivities.length}</span>
                  </button>
                )}
              </div>

              {jobsSection === "Queue" ? (
                <section className="queue-section">
                  <div className="jobs-subsection-heading">
                    <div><h3>Jobs in queue</h3><p>Agent runs waiting for processing.</p></div>
                    <span>{queuedActivities.length} queued</span>
                  </div>
                  {queuedActivities.length ? (
                    <div className="queue-job-list">
                      {queuedActivities.map((activity) => (
                        <article className="queue-job-card" key={activity.id}>
                          <div className={`company-logo logo-${activity.logo.toLowerCase()}`}>{activity.logo}</div>
                          <div className="queue-job-info"><strong>{activity.jobTitle}</strong><span>{activity.company} · {activity.runType} mode</span></div>
                          <span className="activity-status status-pending">Pending</span>
                          <span className="activity-date">{formatActivityDate(activity.lastActivityDate)}</span>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="jobs-empty-state"><Clock3 size={22} /><strong>Your queue is clear</strong><span>There are no pending agent runs right now.</span></div>
                  )}
                </section>
              ) : jobsSection === "All Jobs" ? (
                <div className="jobs-content">
                  <div className="jobs-actions">
                    <button className="add-button" onClick={() => setShowAdd(true)}><Plus size={16} /> Add job</button>
                  </div>
                  <div className="jobs-filter-bar">
                    <label className="jobs-search">
                      <Search size={16} />
                      <input
                        type="search"
                        value={jobsSearch}
                        onChange={(event) => setJobsSearch(event.target.value)}
                        placeholder="Search title, company, skills..."
                        aria-label="Search jobs"
                      />
                    </label>
                    <select aria-label="Filter by status" value={jobsStatusFilter} onChange={(event) => setJobsStatusFilter(event.target.value)}>
                      <option>All statuses</option>
                      {[...new Set(jobs.map((job) => job.status))].map((status) => <option key={status}>{status}</option>)}
                    </select>
                    <select aria-label="Filter by platform" value={jobsPlatformFilter} onChange={(event) => setJobsPlatformFilter(event.target.value)}>
                      <option>All platforms</option>
                      {[...new Set(jobs.map((job) => job.platform))].map((platform) => <option key={platform}>{platform}</option>)}
                    </select>
                    <select aria-label="Filter by employment type" value={jobsEmploymentFilter} onChange={(event) => setJobsEmploymentFilter(event.target.value)}>
                      <option>All types</option>
                      {[...new Set(jobs.map((job) => job.employmentType))].map((type) => <option key={type}>{type}</option>)}
                    </select>
                  </div>

                  <div className="platform-launch-bar">
                    <span>Search on external boards (opens pre-filled in your browser):</span>
                    {buildPlatformSearchLinks(
                      jobsSearch.trim() || profileRoleTitles[0] || profile.skills.slice(0, 2).join(" "),
                      profile.preferredLocations[0] || "",
                    ).map((item) => (
                      <a
                        key={item.platform}
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="secondary-button platform-launch-link"
                      >
                        {item.platform} <ArrowUpRight size={13} />
                      </a>
                    ))}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setJobsSection("Run Agent")}
                    >
                      Paste URL in Run Agent <ArrowRight size={13} />
                    </button>
                  </div>

                  <div className="all-jobs-list">
                    {filteredJobs.length ? filteredJobs.map((job) => (
                      <article className="all-job-card" key={job.id}>
                        <div className="all-job-heading">
                          {job.logoUrl ? (
                            <img className="company-logo company-logo-image" src={job.logoUrl} alt={`${job.company} logo`} loading="lazy" />
                          ) : (
                            <div className={`company-logo logo-${job.logo.toLowerCase()}`}>{job.logo}</div>
                          )}
                          <div className="all-job-title">
                            <h3>{job.title}</h3>
                            <span>{job.company} · {job.location}</span>
                          </div>
                          <span className="status">{job.status}</span>
                        </div>
                        <div className="job-detail-pills">
                          <span><BriefcaseBusiness size={13} />{job.experience}</span>
                          <span>{job.employmentType}</span>
                          <span>{job.platform}</span>
                          <span>Posted {job.postedAt}</span>
                        </div>
                        <p className="all-job-description">{job.description}</p>
                        <div className="job-skills">
                          <strong>{job.platform === "Himalayas" ? "Job categories" : "Required skills"}</strong>
                          <div>
                            {(job.platform === "Himalayas" ? job.categories ?? [] : job.requiredSkills).length
                              ? (job.platform === "Himalayas" ? job.categories ?? [] : job.requiredSkills).map((item) => <span key={item}>{item.replace(/-/g, " ")}</span>)
                              : <span>Not provided by source</span>}
                          </div>
                        </div>
                        <div className="all-job-footer">
                          {job.platform === "Himalayas" ? (
                            <button
                              type="button"
                              onClick={() => void runAgentForJob(job)}
                              disabled={externalAgentPending}
                            >
                              {externalAgentPending ? "Starting agent…" : "Apply"} <ArrowUpRight size={14} />
                            </button>
                          ) : (
                            <a href={job.jobUrl} target="_blank" rel="noreferrer">View job posting <ArrowUpRight size={14} /></a>
                          )}
                          {job.sourceUrl ? <a href={job.sourceUrl} target="_blank" rel="noreferrer">Source: Himalayas</a> : <span>{job.score}% profile match</span>}
                        </div>
                      </article>
                    )) : (
                      <div className="jobs-empty-state">
                        {jobMarketplaceLoading ? <Clock3 size={22} /> : <Search size={22} />}
                        <strong>{jobMarketplaceLoading ? "Loading live jobs" : jobMarketplaceError ? "Live jobs are unavailable" : !jobs.length ? "No live job listings to show" : "No jobs match those filters"}</strong>
                        <span>{jobMarketplaceLoading ? "Fetching current listings from Himalayas." : jobMarketplaceError || (!jobs.length ? jobMarketplaceMessage || "Add a role to your profile to find matching jobs." : "Try another search or clear a filter.")}</span>
                        {jobMarketplaceError && <button className="secondary-button" type="button" onClick={() => setMarketplaceRefreshKey((current) => current + 1)}>Try again</button>}
                      </div>
                    )}
                  </div>
                </div>
              ) : jobsSection === "HAPPY" ? (
                <div className="happy-referrals">
                  <div className="jobs-subsection-heading">
                    <div><h3>HAPPY · Referral listings</h3><p>Find an opportunity and request a warm introduction.</p></div>
                    <span>{jobs.length} opportunities</span>
                  </div>
                  <div className="happy-job-list">
                    {jobs.length ? jobs.map((job) => (
                      <article className="happy-job-card" key={job.id}>
                        {job.logoUrl ? (
                          <img className="company-logo company-logo-image" src={job.logoUrl} alt={`${job.company} logo`} loading="lazy" />
                        ) : (
                          <div className={`company-logo logo-${job.logo.toLowerCase()}`}>{job.logo}</div>
                        )}
                        <div className="happy-job-main">
                          <div className="happy-job-heading"><h3>{job.title}</h3><span>{job.platform}</span></div>
                          <p>{job.company} · {job.location}</p>
                          <div className="job-detail-pills">
                            <span>{job.experience}</span><span>{job.employmentType}</span><span>Posted {job.postedAt}</span>
                          </div>
                          {job.sourceUrl && <a className="marketplace-source-link" href={job.sourceUrl} target="_blank" rel="noreferrer">Source: Himalayas</a>}
                        </div>
                        <button className="add-button" onClick={() => openReferralRequest(job, Date.now())}><Mail size={15} /> Ask Referral</button>
                      </article>
                    )) : (
                      <div className="jobs-empty-state" role={jobMarketplaceError ? "alert" : jobMarketplaceLoading ? "status" : undefined}>
                        {jobMarketplaceLoading ? <Clock3 size={22} /> : <Search size={22} />}
                        <strong>{jobMarketplaceLoading ? "Loading live referral listings" : jobMarketplaceError ? "Live listings are unavailable" : jobMarketplaceMessage || "No live jobs are available right now."}</strong>
                        <span>{jobMarketplaceLoading ? "Fetching current remote jobs." : jobMarketplaceError || "Check back later or update your role preferences."}</span>
                        {jobMarketplaceError && <button className="secondary-button" type="button" onClick={() => setMarketplaceRefreshKey((current) => current + 1)}>Try again</button>}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="external-agent-section">
                  <div className="jobs-subsection-heading">
                    <div><h3>Run Agent on a job</h3><p>Submit a supported job link to analyze it and prepare relevant referrals.</p></div>
                  </div>
                  <div className="platform-tabs" role="tablist" aria-label="Job platform">
                    {(["LinkedIn", "Naukri", "Indeed", "Himalayas"] as const).map((platform) => (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedPlatform === platform}
                        className={selectedPlatform === platform ? "active" : ""}
                        key={platform}
                        onClick={() => {
                          setSelectedPlatform(platform);
                          setExternalJobUrl("");
                          setExternalJobDescription("");
                          setExternalAgentError("");
                          setExternalAgentStatus("");
                          setExternalProgressStages({});
                          setExternalProgressError("");
                          setOutreachHandoffPrepared(false);
                          setOutreachTemplateContext(null);
                          setExternalJobAnalysis(null);
                          setExternalExecutionId(null);
                          setExternalJobReviewConfirmed(false);
                          setExternalContacts([]);
                          setExternalReviewActionMessage("");
                          setExternalReviewActionError("");
                        }}
                        disabled={externalAgentPending}
                      >
                        {platform}
                      </button>
                    ))}
                  </div>
                  <div className="platform-instructions">
                    {selectedPlatform === "Himalayas" ? (
                      <>
                        <h4>Run the agent on a Himalayas listing</h4>
                        <p>Paste a Himalayas job page URL. Apply actions from the marketplace already include the listing details.</p>
                      </>
                    ) : (
                      <>
                        <h4>How to copy a {selectedPlatform} job link</h4>
                        <ol>
                          <li>Open the job posting in the {selectedPlatform} app.</li>
                          <li>{selectedPlatform === "Naukri" ? "Tap the Share icon" : "Tap the Share option"} at the top of the job posting.</li>
                          <li>Select <strong>Copy Link</strong>.</li>
                          <li>Return to HAPPY Agent and paste the copied link below.</li>
                        </ol>
                      </>
                    )}
                  </div>
                  <form className="external-agent-form" onSubmit={runExternalAgent}>
                    <label htmlFor="external-job-url">Paste {selectedPlatform} job URL</label>
                    <div className="external-agent-input-row">
                      <input
                        id="external-job-url"
                        type="url"
                        required
                        disabled={externalAgentPending}
                        value={externalJobUrl}
                        onChange={(event) => {
                          setExternalJobUrl(event.target.value);
                          setExternalAgentError("");
                          setExternalProgressStages({});
                          setExternalProgressError("");
                          setOutreachHandoffPrepared(false);
                          setOutreachTemplateContext(null);
                          setExternalJobAnalysis(null);
                          setExternalAgentStatus("");
                          setExternalExecutionId(null);
                          setExternalJobReviewConfirmed(false);
                          setExternalContacts([]);
                          setExternalReviewActionMessage("");
                          setExternalReviewActionError("");
                        }}
                        placeholder={`https://www.${selectedPlatform.toLowerCase()}.com/...`}
                      />
                      <button type="submit" className="add-button" disabled={externalAgentPending}>
                        <Sparkles size={16} /> {externalAgentPending ? "Agent running…" : "Run Agent"}
                      </button>
                    </div>
                    <label className="external-job-description-label" htmlFor="external-job-description">
                      Job description <span>(optional; leave blank for the LinkedIn Chrome extension to read it)</span>
                    </label>
                    <textarea
                      id="external-job-description"
                      maxLength={12000}
                      disabled={externalAgentPending}
                      value={externalJobDescription}
                      onChange={(event) => {
                        setExternalJobDescription(event.target.value);
                        setExternalAgentError("");
                        setExternalProgressStages({});
                        setExternalProgressError("");
                        setOutreachHandoffPrepared(false);
                        setOutreachTemplateContext(null);
                        setExternalJobAnalysis(null);
                        setExternalAgentStatus("");
                        setExternalExecutionId(null);
                        setExternalJobReviewConfirmed(false);
                        setExternalContacts([]);
                        setExternalReviewActionMessage("");
                        setExternalReviewActionError("");
                      }}
                      placeholder="Paste the job description here if the link does not show the posting."
                    />
                    {externalAgentError && <p className="agent-error light-error" role="alert">{externalAgentError}</p>}
                    {(externalAgentStatus || externalAgentPending || externalAgentError) && (
                      <div className="external-agent-status" role="status">
                        <span className={`agent-status-dot${externalAgentPending ? " is-active" : ""}`} />
                        <div>
                          <strong>
                            {externalAgentError
                              ? "Agent needs attention"
                              : externalAgentPending
                                ? "Agent is running"
                                : externalContacts.length
                                  ? "Contact shortlist ready"
                                  : externalJobReviewConfirmed
                                    ? "Job details confirmed"
                                    : "Job analysis ready"}
                          </strong>
                          <span>{externalAgentStatus || (externalAgentError ? "Resolve the issue shown above, then retry the current step." : "Review the extracted job details to continue.")}</span>
                          <AgentWorkflowSteps steps={agentWorkflowSteps} />
                          {externalProgressError && <span className="agent-progress-error" role="alert">{externalProgressError}</span>}
                        </div>
                      </div>
                    )}
                    {externalJobAnalysis && (
                      <section className="job-analysis-result" aria-label="Job analysis">
                        <div className="job-analysis-heading">
                          <div>
                            <span>Review extracted job details</span>
                            <h4>{externalJobAnalysis.title ?? "Job title needs confirmation"}</h4>
                          </div>
                          <CheckCircle2 size={18} />
                        </div>
                        <div className="job-review-fields">
                          <label>
                            Job title
                            <input
                              value={externalJobAnalysis.title ?? ""}
                              onChange={(event) => updateExternalAnalysis("title", event.target.value)}
                              maxLength={200}
                            />
                          </label>
                          <label>
                            Company
                            <input
                              value={externalJobAnalysis.company ?? ""}
                              onChange={(event) => updateExternalAnalysis("company", event.target.value)}
                              maxLength={200}
                            />
                          </label>
                          <label>
                            Location
                            <input
                              value={externalJobAnalysis.location ?? ""}
                              onChange={(event) => updateExternalAnalysis("location", event.target.value)}
                              maxLength={200}
                            />
                          </label>
                          <label>
                            Employment type
                            <input
                              value={externalJobAnalysis.employmentType ?? ""}
                              onChange={(event) => updateExternalAnalysis("employmentType", event.target.value)}
                              maxLength={100}
                            />
                          </label>
                          <label>
                            Experience
                            <input
                              value={externalJobAnalysis.experience ?? ""}
                              onChange={(event) => updateExternalAnalysis("experience", event.target.value)}
                              maxLength={200}
                            />
                          </label>
                          <label className="job-review-wide">
                            Required skills (comma separated)
                            <input
                              value={externalJobAnalysis.requiredSkills.join(", ")}
                              onChange={(event) => setExternalJobAnalysis((current) => current
                                ? { ...current, requiredSkills: event.target.value.split(",").map((skill) => skill.trim()).filter(Boolean).slice(0, 20) }
                                : current)}
                            />
                          </label>
                          <label className="job-review-wide">
                            Complete job description
                            <textarea
                              value={externalJobAnalysis.description}
                              onChange={(event) => updateExternalAnalysis("description", event.target.value)}
                              maxLength={12000}
                              rows={8}
                            />
                          </label>
                        </div>
                        {externalJobAnalysis.summary && <p className="job-analysis-summary">{externalJobAnalysis.summary}</p>}
                        <button
                          type="button"
                          className="add-button"
                          disabled={externalAgentPending || !externalExecutionId || externalContacts.length > 0}
                          onClick={confirmExternalJobDetails}
                        >
                          {externalAgentPending
                            ? externalJobReviewConfirmed ? "Finding contacts…" : "Saving review…"
                            : externalContacts.length
                              ? "Contacts discovered"
                              : externalJobReviewConfirmed
                                ? "Retry contact discovery"
                                : "Confirm details & find contacts"}
                        </button>
                        {externalReviewActionMessage && (
                          <p className="job-review-feedback" role="status">{externalReviewActionMessage}</p>
                        )}
                        {externalReviewActionError && (
                          <p className="job-review-feedback error" role="alert">{externalReviewActionError}</p>
                        )}
                        <p className="job-review-note">Confirming saves the job and searches Hunter’s database for relevant employees. No email or LinkedIn message is sent without your approval.</p>
                        {externalContacts.length > 0 && (
                          <section className="agent-contact-results" aria-label="Discovered contacts">
                            <div className="jobs-subsection-heading">
                              <div>
                                <h3>Relevant employees</h3>
                                <p>Ranked by role fit. Email confidence and verification are supplied by Hunter.</p>
                              </div>
                            </div>
                            {externalContacts.map((contact) => {
                              const firstName = contact.full_name.split(/\s+/)[0] || "there";
                              const message = `Hi ${firstName}, I’m interested in the ${externalJobAnalysis.title} role at ${externalJobAnalysis.company}. Given your experience${contact.job_title ? ` as ${contact.job_title}` : ""}, would you be open to sharing advice or referring me? Thank you!`;
                              return (
                                <article className="agent-contact-card" key={contact.id}>
                                  <div className="agent-contact-heading">
                                    <div>
                                      <strong>{contact.full_name}</strong>
                                      <span>{[contact.job_title, contact.department, contact.seniority].filter(Boolean).join(" · ") || "Current employee"}</span>
                                    </div>
                                    <span className="agent-contact-score">Relevance {contact.relevance_score}/100</span>
                                  </div>
                                  <p>
                                    {contact.email}
                                    <span className={contact.email_status === "valid" ? "agent-contact-verified" : "agent-contact-unverified"}>
                                      {contact.email_status === "valid" ? "Verified" : `Email ${contact.email_status}`}
                                    </span>
                                    <span>Confidence {contact.email_confidence}%</span>
                                  </p>
                                  <div className="agent-contact-actions">
                                    <button
                                      type="button"
                                      className="secondary-button"
                                      disabled={contact.email_status !== "valid"}
                                      onClick={() => openContactTemplate(contact, "Gmail")}
                                    >
                                      Use email template
                                    </button>
                                    {contact.linkedin_url && (
                                      <button
                                        type="button"
                                        className="secondary-button"
                                        onClick={() => openContactTemplate(contact, "LinkedIn")}
                                      >
                                        Use LinkedIn template
                                      </button>
                                    )}
                                    {contact.linkedin_url && (
                                      <a href={contact.linkedin_url} target="_blank" rel="noreferrer">
                                        Open LinkedIn profile
                                      </a>
                                    )}
                                    <details>
                                      <summary>Preview LinkedIn message</summary>
                                      <p>{message}</p>
                                    </details>
                                  </div>
                                </article>
                              );
                            })}
                            <p className="job-review-note">Email opens as a draft in your mail app. LinkedIn messages are copied for you to send manually; this app does not automate either channel.</p>
                          </section>
                        )}
                      </section>
                    )}
                    <section className="agent-history" aria-labelledby="agent-history-heading">
                      <div className="jobs-subsection-heading">
                        <div><h3 id="agent-history-heading">Your saved agent runs</h3><p>Private execution history for this account.</p></div>
                      </div>
                      {agentRunsLoading ? (
                        <p role="status">Loading your saved runs…</p>
                      ) : agentRunsError ? (
                        <p role="alert" className="agent-error">{agentRunsError}</p>
                      ) : storedAgentRuns.length ? (
                        <div className="agent-history-list">
                          {storedAgentRuns.map((run) => (
                            <article className="agent-history-row" key={run.id}>
                              <div>
                                <strong>{run.job?.title || "Job details pending"}</strong>
                                <span>{run.job?.company || run.source_platform} · {new Date(run.started_at).toLocaleString()}</span>
                                <a href={run.submitted_url} target="_blank" rel="noreferrer">View job posting</a>
                                {run.error_message && <small role="alert">{run.error_message}</small>}
                                <ul className="agent-stage-list">
                                  {run.stages.map((stage) => (
                                    <li key={stage.stage_key}>
                                      <span>{stage.stage_key.split("_").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ")}</span>
                                      <strong>{stage.status.replace(/_/g, " ")}</strong>
                                      {stage.error_message && <small role="alert">{stage.error_message}</small>}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <span className={`agent-run-status status-${run.status}`}>{run.status.replace(/_/g, " ")}</span>
                              {run.status === "awaiting_review" && run.job && (
                                <button
                                  type="button"
                                  className="secondary-button"
                                  onClick={() => {
                                    const progressStages: Record<string, string> = {};
                                    run.stages.forEach((stage) => {
                                      progressStages[stage.stage_key] = stage.status;
                                    });
                                    setExternalExecutionId(run.id);
                                    setSelectedPlatform(run.source_platform);
                                    setExternalJobUrl(run.submitted_url);
                                    setExternalJobDescription("");
                                    setExternalJobAnalysis({
                                      title: run.job?.title ?? null,
                                      company: run.job?.company ?? null,
                                      location: run.job?.location ?? null,
                                      employmentType: run.job?.employment_type ?? null,
                                      experience: run.job?.experience ?? null,
                                      description: run.job?.description ?? "",
                                      summary: run.job?.summary ?? "",
                                      requiredSkills: run.job?.required_skills ?? [],
                                    });
                                    setExternalProgressStages(progressStages);
                                    setExternalProgressError("");
                                    setOutreachHandoffPrepared(progressStages.referral_preparation_completed === "completed");
                                    setOutreachTemplateContext(null);
                                    setExternalJobReviewConfirmed(false);
                                    setExternalContacts([]);
                                    setExternalAgentPending(false);
                                    setExternalReviewActionMessage("");
                                    setExternalReviewActionError("");
                                    setExternalAgentStatus("Review the saved details and confirm them to complete this stage.");
                                    setExternalAgentError("");
                                  }}
                                >
                                  Resume review
                                </button>
                              )}
                            </article>
                          ))}
                        </div>
                      ) : (
                        <div className="jobs-empty-state"><Search size={20} /><strong>No saved agent runs yet</strong><span>Analyze a supported job link to create your first private execution record.</span></div>
                      )}
                    </section>
                  </form>
                </div>
              )}
            </section>
          ) : (
            <section className="panel full-panel">
              <div className="panel-heading">
                <div><h2>{activeNav}</h2><p>Manage your {activeNav.toLowerCase()}</p></div>
              </div>
              <div className="empty-state">
                <div className="empty-icon"><Search size={22} /></div>
                <h3>{activeNav} workspace</h3>
                <p>Your {activeNav.toLowerCase()} activity will appear here.</p>
              </div>
            </section>
          )}
        </div>
      </section>

      {showAdd && (
        <div className="overlay" role="presentation" onMouseDown={() => setShowAdd(false)}>
          <div className="modal job-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-head"><div><p className="eyebrow">New opportunity</p><h2>Add a job</h2></div><button className="icon-button" onClick={() => setShowAdd(false)}><X size={18} /></button></div>
            <form onSubmit={addJob}>
              <label>Job title<input name="title" placeholder="e.g. Senior Product Designer" required /></label>
              <label>Company<input name="company" placeholder="e.g. Acme" required /></label>
              <label>Location<input name="location" placeholder="e.g. Remote" required /></label>
              <div className="job-modal-fields">
                <label>Experience required<input name="experience" placeholder="e.g. 5+ years" required /></label>
                <label>Employment type
                  <select name="employmentType" defaultValue="Full-time">
                    <option>Full-time</option><option>Part-time</option><option>Contract</option><option>Internship</option>
                  </select>
                </label>
              </div>
              <label>Job platform
                <select name="platform" defaultValue="LinkedIn">
                  <option>LinkedIn</option><option>Naukri</option><option>Indeed</option>
                </select>
              </label>
              <label>Job posting URL<input name="jobUrl" type="url" placeholder="https://..." required /></label>
              <label>Job description<textarea name="description" rows={4} placeholder="Summarize the role and responsibilities" required /></label>
              <label>Required skills<input name="requiredSkills" placeholder="Separate skills with commas" required /></label>
              <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setShowAdd(false)}>Cancel</button><button type="submit" className="add-button">Add job</button></div>
            </form>
          </div>
        </div>
      )}

      {selectedJob && (
        <div className="overlay" role="presentation" onMouseDown={() => setSelectedJob(null)}>
          <div className="drawer" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div><p className="eyebrow">{selectedJob.company}</p><h2>{selectedJob.title}</h2></div>
              <button className="icon-button" onClick={() => setSelectedJob(null)}><X size={18} /></button>
            </div>
            <div className="drawer-body">
              <div className="match-banner"><div><span>Resume match</span><strong>{selectedJob.score}%</strong></div><div className="progress"><span style={{ width: `${selectedJob.score}%` }} /></div></div>
              <div className="mode-row"><span>Outreach mode</span><div className="segmented"><button className={configureSettings.outreachMode === "Auto" ? "selected" : ""} onClick={() => updateAndSaveConfigureSettings({ outreachMode: "Auto" })}>Auto</button><button className={configureSettings.outreachMode === "Manual" ? "selected" : ""} onClick={() => updateAndSaveConfigureSettings({ outreachMode: "Manual" })}>Manual</button></div></div>
              <label className="draft-label">Personalized outreach<textarea value={draft} onChange={(event) => setDraft(event.target.value)} /></label>
              <div className="modal-actions"><button className="secondary-button" onClick={() => setDraft("")}>Clear</button><button className="add-button" onClick={() => setSelectedJob(null)}>Save draft</button></div>
            </div>
          </div>
        </div>
      )}

      {showPositiveResponse && (
        <div className="overlay" role="presentation" onMouseDown={() => setShowPositiveResponse(false)}>
          <div className="modal response-modal" role="dialog" aria-modal="true" aria-labelledby="response-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div><p className="eyebrow">Positive response · Figma</p><h2 id="response-title">Interview invitation</h2></div>
              <button className="icon-button" aria-label="Close response" onClick={() => setShowPositiveResponse(false)}><X size={18} /></button>
            </div>
            <div className="response-detail">
              <div className="response-sender"><div className="avatar small">SC</div><div><strong>Sarah Chen</strong><span>Talent team · Figma</span></div></div>
              <p>Hi Alex,</p>
              <p>Thanks for your interest in the Senior Product Designer role. We’d love to schedule a 30-minute introductory call to learn more about your experience. Could you share a few times that work for you this week?</p>
              <span className="response-received">Received today · 10:24 AM</span>
            </div>
            <div className="modal-actions">
              <button className="secondary-button" onClick={() => setShowPositiveResponse(false)}>Close</button>
              <button className="add-button" onClick={() => {
                setShowPositiveResponse(false);
                const figmaJob = jobs.find((job) => job.company === "Figma");
                if (figmaJob) openJob(figmaJob, "Hi Sarah,\n\nThank you for reaching out and for the invitation. I’d be happy to speak about the Senior Product Designer role. I’m available this week and can coordinate a time that works for your team.\n\nBest,\nAlex");
              }}><Send size={15} /> Draft a reply</button>
            </div>
          </div>
        </div>
      )}

      {selectedReferralJob && (
        <div className="overlay" role="presentation" onMouseDown={() => setSelectedReferralJob(null)}>
          <div className="modal referral-modal" role="dialog" aria-modal="true" aria-labelledby="referral-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div><p className="eyebrow">HAPPY · {selectedReferralJob.company}</p><h2 id="referral-title">Request a referral</h2></div>
              <button className="icon-button" aria-label="Close referral request" onClick={() => setSelectedReferralJob(null)}><X size={18} /></button>
            </div>
            <p className="referral-job-context">{selectedReferralJob.title} · {selectedReferralJob.location}</p>
            <form className="referral-email-form" onSubmit={sendReferralEmail}>
              <label>Recipient email<input name="recipient" type="email" required value={referralEmail} onChange={(event) => setReferralEmail(event.target.value)} placeholder="referrer@example.com" /></label>
              <label>Subject<input name="subject" required value={referralSubject} onChange={(event) => setReferralSubject(event.target.value)} /></label>
              <label>Message<textarea name="body" required rows={10} value={referralBody} onChange={(event) => setReferralBody(event.target.value)} /></label>
              <p className="email-client-note">Review the generated message, then open your email app to send it.</p>
              {referralFeedback && <p className="referral-feedback" role="status">{referralFeedback}</p>}
              {referralActivityId !== null && referralFeedback.includes("email app") && (
                <button type="button" className="mark-sent-button" onClick={markReferralSent}>I sent the email</button>
              )}
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={() => setSelectedReferralJob(null)}>Cancel</button>
                <button type="submit" className="add-button"><Send size={15} /> Open email to send</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

export default function Home() {
  return (
    <AuthGate>
      {(userId, userEmail) => <Dashboard userId={userId} userEmail={userEmail} />}
    </AuthGate>
  );
}
