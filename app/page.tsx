"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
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
  LayoutDashboard,
  Mail,
  MapPin,
  Plus,
  Search,
  Save,
  Send,
  Settings,
  Sparkles,
  Users,
  UserRound,
  X,
} from "lucide-react";

type JobPlatform = "LinkedIn" | "Naukri" | "Indeed";

type Job = {
  id: number;
  title: string;
  company: string;
  location: string;
  experience: string;
  employmentType: string;
  description: string;
  requiredSkills: string[];
  jobUrl: string;
  postedAt: string;
  platform: JobPlatform;
  score: number;
  status: string;
  logo: string;
};

type ActivityRunBy = "Referral" | "Agent";
type ActivityRunType = "Auto" | "Manual";
type ActivityStatus = "Completed" | "Pending";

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

function fillTemplate(template: string, job: Job, profile: UserProfile) {
  const firstName = profile.fullName.trim().split(/\s+/)[0] || "there";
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

const jobPlatformDomains: Record<JobPlatform, string> = {
  LinkedIn: "linkedin.com",
  Naukri: "naukri.com",
  Indeed: "indeed.com",
};

function isJobPlatformUrl(rawUrl: string, platform: JobPlatform) {
  try {
    const url = new URL(rawUrl);
    const domain = jobPlatformDomains[platform];
    const path = url.pathname.toLowerCase();
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      (url.hostname === domain || url.hostname.endsWith(`.${domain}`)) &&
      (platform === "LinkedIn" ? path.includes("/jobs/") : path.includes("job"))
    );
  } catch {
    return false;
  }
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
const profileChangeEvent = "happpy-profile-change";
const storageReadError = "__happpy_profile_storage_error__";

const initialProfile: UserProfile = {
  resumeLink: "",
  fullName: "Alex Morgan",
  linkedinProfile: "",
  phoneNumber: "",
  currentRole: "Product Designer",
  experienceYears: "",
  experienceMonths: "",
  noticePeriod: "",
  currentCtc: "",
  expectedCtc: "",
  preferredLocations: ["Bengaluru, India", "Remote"],
  openTo: "Both",
  skills: [],
  jobTitles: "Senior Product Designer, Lead UX Designer",
  companyTypes: [],
  anyCompanyType: true,
};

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

function subscribeToProfile(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(profileChangeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(profileChangeEvent, onChange);
  };
}

function getProfileSnapshot() {
  try {
    return window.localStorage.getItem(profileStorageKey);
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

const initialJobs: Job[] = [
  { id: 1, title: "Senior Product Designer", company: "Stripe", location: "Bengaluru, India", experience: "5+ years", employmentType: "Full-time", description: "Shape clear, thoughtful product experiences across payments and financial workflows. Partner with product and engineering teams from discovery through delivery.", requiredSkills: ["Product design", "Figma", "User research"], jobUrl: "https://www.linkedin.com/jobs/search/?keywords=Senior%20Product%20Designer%20Stripe", postedAt: "Today", platform: "LinkedIn", score: 92, status: "In review", logo: "S" },
  { id: 2, title: "Lead UX Designer", company: "Airbnb", location: "Remote", experience: "7+ years", employmentType: "Full-time", description: "Lead end-to-end UX work for host and guest experiences, working with research, content, and product teams.", requiredSkills: ["UX design", "Leadership", "Prototyping"], jobUrl: "https://www.indeed.com/jobs?q=Lead+UX+Designer+Airbnb", postedAt: "1 day ago", platform: "Indeed", score: 88, status: "Applied", logo: "A" },
  { id: 3, title: "Product Designer", company: "Linear", location: "Remote", experience: "3+ years", employmentType: "Full-time", description: "Design simple, high-quality workflows for teams building and shipping software.", requiredSkills: ["Product design", "Interaction design", "Figma"], jobUrl: "https://www.linkedin.com/jobs/search/?keywords=Product%20Designer%20Linear", postedAt: "2 days ago", platform: "LinkedIn", score: 85, status: "Saved", logo: "L" },
  { id: 4, title: "Staff Product Designer", company: "Figma", location: "Remote", experience: "8+ years", employmentType: "Full-time", description: "Set product direction and craft collaborative design tools used by teams around the world.", requiredSkills: ["Product strategy", "Figma", "Design systems"], jobUrl: "https://www.naukri.com/jobs?query=Staff%20Product%20Designer%20Figma", postedAt: "3 days ago", platform: "Naukri", score: 90, status: "Saved", logo: "F" },
  { id: 5, title: "Product Design Manager", company: "Atlassian", location: "Bengaluru, India", experience: "8+ years", employmentType: "Full-time", description: "Support a team of designers creating connected experiences for modern software teams.", requiredSkills: ["People leadership", "Product design", "Stakeholder management"], jobUrl: "https://www.linkedin.com/jobs/search/?keywords=Product%20Design%20Manager%20Atlassian", postedAt: "4 days ago", platform: "LinkedIn", score: 87, status: "Applied", logo: "A" },
];

const initialActivities: JobActivity[] = [
  { id: 1, jobTitle: "Senior Product Designer", company: "Stripe", logo: "S", runBy: "Agent", runType: "Auto", status: "Completed", reachedOut: true, lastActivityDate: "2026-12-04", referralStatus: "Not applicable", upcomingFollowUp: false, hasResponse: true, responseSentiment: "Positive", reminder: false },
  { id: 2, jobTitle: "Lead UX Designer", company: "Airbnb", logo: "A", runBy: "Referral", runType: "Manual", status: "Pending", reachedOut: true, lastActivityDate: "2026-12-03", referralStatus: "Requested", upcomingFollowUp: true, hasResponse: false, responseSentiment: null, reminder: false },
  { id: 3, jobTitle: "Product Designer", company: "Linear", logo: "L", runBy: "Agent", runType: "Auto", status: "Pending", reachedOut: false, lastActivityDate: "2026-12-02", referralStatus: "Not applicable", upcomingFollowUp: true, hasResponse: false, responseSentiment: null, reminder: true },
  { id: 4, jobTitle: "Staff Product Designer", company: "Figma", logo: "F", runBy: "Referral", runType: "Manual", status: "Completed", reachedOut: true, lastActivityDate: "2026-12-01", referralStatus: "Referred", upcomingFollowUp: false, hasResponse: true, responseSentiment: "Positive", reminder: false },
  { id: 5, jobTitle: "Product Design Manager", company: "Atlassian", logo: "A", runBy: "Agent", runType: "Auto", status: "Pending", reachedOut: false, lastActivityDate: "2026-11-30", referralStatus: "Not applicable", upcomingFollowUp: false, hasResponse: false, responseSentiment: null, reminder: true },
];

export default function Home() {
  const [jobs, setJobs] = useState(initialJobs);
  const [activities, setActivities] = useState(initialActivities);
  const [activeNav, setActiveNav] = useState("Overview");
  const [showAdd, setShowAdd] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [configureSettings, setConfigureSettings] = useState(defaultConfigureSettings);
  const [configureTab, setConfigureTab] = useState<ConfigureTab>("Auto Reply");
  const [templateChannel, setTemplateChannel] = useState<"Gmail" | "LinkedIn">("Gmail");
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
  const [dailyRuns, setDailyRuns] = useState(4);
  const [agentUrl, setAgentUrl] = useState("");
  const [agentRun, setAgentRun] = useState<string | null>(null);
  const [agentError, setAgentError] = useState("");
  const [agentNotice, setAgentNotice] = useState("");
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
  const [externalAgentError, setExternalAgentError] = useState("");
  const [externalAgentStatus, setExternalAgentStatus] = useState("");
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
  useEffect(() => {
    try {
      const savedSettings = window.localStorage.getItem(configureStorageKey);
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
  }, []);

  const profileSnapshot = useSyncExternalStore(
    subscribeToProfile,
    getProfileSnapshot,
    () => null,
  );
  const savedProfile = parseProfileSnapshot(profileSnapshot);
  const profile = savedProfile ?? initialProfile;
  const profileLoadError =
    profileSnapshot === storageReadError ||
    (profileSnapshot !== null && profileSnapshot !== "" && !savedProfile);
  const profileRolePreferences = [
    profile.currentRole,
    ...profile.jobTitles.split(","),
  ]
    .map((role) => role.trim().toLowerCase())
    .filter(Boolean);
  const experienceYears =
    Number(profile.experienceYears || "0") + Number(profile.experienceMonths || "0") / 12;
  const recommendedJobs = jobs
    .slice(0, 5)
    .map((job) => {
      const searchableJobText = `${job.title} ${job.company}`.toLowerCase();
      const roleMatches = profileRolePreferences.filter((role) =>
        job.title.toLowerCase().includes(role),
      ).length;
      const skillMatches = profile.skills.filter((skill) =>
        searchableJobText.includes(skill.toLowerCase()),
      ).length;
      const experienceMatches =
        experienceYears >= 5 && /\b(senior|staff|lead|manager)\b/i.test(job.title);
      return {
        ...job,
        profileMatch:
          roleMatches > 0 || skillMatches > 0 || experienceMatches,
        score: Math.min(
          job.score +
            Math.min(roleMatches * 3, 6) +
            Math.min(skillMatches * 2, 6) +
            (experienceMatches ? 2 : 0),
          99,
        ),
      };
    })
    .sort(
      (left, right) =>
        Number(right.profileMatch) - Number(left.profileMatch) ||
        right.score - left.score,
    );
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
      window.localStorage.setItem(configureStorageKey, JSON.stringify(configureSettings));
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
      window.localStorage.setItem(configureStorageKey, JSON.stringify(updatedSettings));
      setConfigureError("");
      setConfigureMessage("Outreach mode saved to your Configure preferences.");
    } catch {
      setConfigureMessage("");
      setConfigureError("We couldn't save Configure settings. Check your browser storage settings and try again.");
    }
  };

  const addActivity = (activity: Omit<JobActivity, "id">) => {
    const id = Date.now();
    setActivities((current) => [{ id, ...activity }, ...current]);
    return id;
  };

  const queueAgentRun = (
    target: string,
    job?: Job,
    platform: JobPlatform = "LinkedIn",
  ) => {
    setDailyRuns((count) => count + 1);
    setAgentRun(target);
    setAgentError("");
    setAgentNotice(
      configureSettings.outreachMode === "Manual"
        ? "Manual mode is selected. This demo has no agent service connected, so the request is only recorded for review."
        : "Auto mode is selected, but this demo has no agent service connected, so no application was submitted.",
    );
    addActivity({
      jobTitle: job?.title ?? "External job posting",
      company: job?.company ?? platform,
      logo: job?.logo ?? platform.charAt(0),
      runBy: "Agent",
      runType: configureSettings.outreachMode,
      status: "Pending",
      reachedOut: false,
      lastActivityDate: new Date().toISOString().slice(0, 10),
      referralStatus: "Not applicable",
      upcomingFollowUp: false,
      hasResponse: false,
      responseSentiment: null,
      reminder: false,
    });
  };

  const runAgentForUrl = (event: React.FormEvent<HTMLFormElement>) => {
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

    queueAgentRun(url);
  };

  const runExternalAgent = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isJobPlatformUrl(externalJobUrl, selectedPlatform)) {
      setExternalAgentError(`Enter a valid ${selectedPlatform} job URL.`);
      setExternalAgentStatus("");
      return;
    }

    setExternalAgentError("");
    setExternalAgentStatus(
      `${configureSettings.outreachMode === "Manual" ? "Run request prepared for review" : "Run request queued"} for ${selectedPlatform}. This demo has no agent service connected, so no application was submitted.`,
    );
    queueAgentRun(externalJobUrl, undefined, selectedPlatform);
  };

  const openReferralRequest = (job: Job) => {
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
    const id = addActivity({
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
    });
    setReferralActivityId(id);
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

  const runActivityAgentFromUrl = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const platform = (["LinkedIn", "Naukri", "Indeed"] as const).find((candidate) =>
      isJobPlatformUrl(activityJobUrl, candidate),
    );
    if (!platform) {
      setActivityJobUrlError("Enter a valid LinkedIn, Naukri, or Indeed job posting URL.");
      setActivityJobRunStatus("");
      return;
    }

    queueAgentRun(activityJobUrl, undefined, platform);
    setActivityJobUrlError("");
    setActivityJobRunStatus(
      configureSettings.outreachMode === "Manual"
        ? `Your ${platform} job action is prepared for review. The agent service is not connected in this demo.`
        : `Your ${platform} job run is queued. The agent service is not connected in this demo, so no application was submitted.`,
    );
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
      window.localStorage.setItem(profileStorageKey, JSON.stringify(updatedProfile));
      window.dispatchEvent(new Event(profileChangeEvent));
      setProfileError("");
      setProfileMessage("Your profile and preferences have been saved.");
    } catch {
      setProfileMessage("");
      setProfileError("We couldn't save your profile. Please check your browser storage settings and try again.");
    }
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
    setJobs((current) => [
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
                These preferences are saved in this browser and used by the available draft and run flows. Gmail/LinkedIn authorization, live AI rewriting, and background automation are not connected in this demo.
              </div>

              <section className="gemini-connection-card" aria-labelledby="gemini-connection-title">
                <div>
                  <h3 id="gemini-connection-title">Gemini AI connection</h3>
                  <p>Check that your server-side Gemini API key works using the free-tier Gemini 4 Hydrogen model.</p>
                  <small>The free tier may use prompts to improve Google services and may involve human review. Do not send sensitive, confidential, or personal information.</small>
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
                  <h2>{profile.fullName}</h2>
                  <p>Keep your profile and job preferences up to date to improve your matches.</p>
                </div>
              </div>

              <form className="profile-form" key={profileSnapshot ?? "new-profile"} onSubmit={saveProfile}>
                <section className="panel profile-panel">
                  <div className="panel-heading">
                    <div><h2>Resume & contact</h2><p>How employers can learn about and reach you</p></div>
                  </div>
                  <div className="profile-fields">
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
                  {agentRun && (
                    <div className="agent-status" role="status">
                      <span className="agent-status-dot" />
                      <div>
                        <strong>{configureSettings.outreachMode === "Manual" ? "Agent action prepared for review" : "Agent run queued"}</strong>
                        <span>{agentRun}</span>
                        <small>{agentNotice}</small>
                      </div>
                    </div>
                  )}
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
                  <div><h2 id="recommended-jobs-title">Recommended jobs for you</h2><p>Matched to {profile.currentRole || "your profile"}{profile.skills.length ? ` and ${profile.skills.slice(0, 3).join(", ")}` : " and your preferences"}</p></div>
                  <button className="text-button" onClick={() => setActiveNav("Jobs")}>View all <ArrowRight size={14} /></button>
                </div>
                <div className="recommended-job-grid">
                  {recommendedJobs.map((job) => (
                    <article className="recommended-job-card" key={job.id}>
                      <div className="job-card-top">
                        <div className={`company-logo logo-${job.logo.toLowerCase()}`}>{job.logo}</div>
                        <span className="match-score">{job.score}% match</span>
                      </div>
                      <h3>{job.title}</h3>
                      <p className="company-name">{job.company}</p>
                      <p className="recommended-location"><MapPin size={14} />{job.location}</p>
                      <button className="job-run-button" onClick={() => queueAgentRun(`${job.title} at ${job.company}`, job)}>
                        <Sparkles size={15} /> Run Agent
                      </button>
                    </article>
                  ))}
                </div>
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
                      {(["LinkedIn", "Naukri", "Indeed"] as const).map((platform) => <option key={platform}>{platform}</option>)}
                    </select>
                    <select aria-label="Filter by employment type" value={jobsEmploymentFilter} onChange={(event) => setJobsEmploymentFilter(event.target.value)}>
                      <option>All types</option>
                      {[...new Set(jobs.map((job) => job.employmentType))].map((type) => <option key={type}>{type}</option>)}
                    </select>
                  </div>

                  <div className="all-jobs-list">
                    {filteredJobs.length ? filteredJobs.map((job) => (
                      <article className="all-job-card" key={job.id}>
                        <div className="all-job-heading">
                          <div className={`company-logo logo-${job.logo.toLowerCase()}`}>{job.logo}</div>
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
                          <strong>Required skills</strong>
                          <div>{job.requiredSkills.map((skill) => <span key={skill}>{skill}</span>)}</div>
                        </div>
                        <div className="all-job-footer">
                          <a href={job.jobUrl} target="_blank" rel="noreferrer">View job posting <ArrowUpRight size={14} /></a>
                          <span>{job.score}% profile match</span>
                        </div>
                      </article>
                    )) : (
                      <div className="jobs-empty-state">
                        <Search size={22} />
                        <strong>No jobs match those filters</strong>
                        <span>Try another search or clear a filter.</span>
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
                    {jobs.map((job) => (
                      <article className="happy-job-card" key={job.id}>
                        <div className={`company-logo logo-${job.logo.toLowerCase()}`}>{job.logo}</div>
                        <div className="happy-job-main">
                          <div className="happy-job-heading"><h3>{job.title}</h3><span>{job.platform}</span></div>
                          <p>{job.company} · {job.location}</p>
                          <div className="job-detail-pills">
                            <span>{job.experience}</span><span>{job.employmentType}</span><span>Posted {job.postedAt}</span>
                          </div>
                        </div>
                        <button className="add-button" onClick={() => openReferralRequest(job)}><Mail size={15} /> Ask Referral</button>
                      </article>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="external-agent-section">
                  <div className="jobs-subsection-heading">
                    <div><h3>Run Agent on an external job</h3><p>Choose a platform, copy a job link, then submit it for processing.</p></div>
                  </div>
                  <div className="platform-tabs" role="tablist" aria-label="Job platform">
                    {(["LinkedIn", "Naukri", "Indeed"] as const).map((platform) => (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={selectedPlatform === platform}
                        className={selectedPlatform === platform ? "active" : ""}
                        key={platform}
                        onClick={() => {
                          setSelectedPlatform(platform);
                          setExternalJobUrl("");
                          setExternalAgentError("");
                          setExternalAgentStatus("");
                        }}
                      >
                        {platform}
                      </button>
                    ))}
                  </div>
                  <div className="platform-instructions">
                    <h4>How to copy a {selectedPlatform} job link</h4>
                    <ol>
                      <li>Open the job posting in the {selectedPlatform} app.</li>
                      <li>{selectedPlatform === "Naukri" ? "Tap the Share icon" : "Tap the Share option"} at the top of the job posting.</li>
                      <li>Select <strong>Copy Link</strong>.</li>
                      <li>Return to HAPPY Agent and paste the copied link below.</li>
                    </ol>
                  </div>
                  <form className="external-agent-form" onSubmit={runExternalAgent}>
                    <label htmlFor="external-job-url">Paste {selectedPlatform} job URL</label>
                    <div className="external-agent-input-row">
                      <input
                        id="external-job-url"
                        type="url"
                        required
                        value={externalJobUrl}
                        onChange={(event) => {
                          setExternalJobUrl(event.target.value);
                          setExternalAgentError("");
                        }}
                        placeholder={`https://www.${selectedPlatform.toLowerCase()}.com/...`}
                      />
                      <button type="submit" className="add-button"><Sparkles size={16} /> Run Agent</button>
                    </div>
                    {externalAgentError && <p className="agent-error light-error" role="alert">{externalAgentError}</p>}
                    {externalAgentStatus && (
                      <div className="external-agent-status" role="status">
                        <span className="agent-status-dot" />
                        <div>
                          <strong>URL validated · Run queued</strong>
                          <span>{externalAgentStatus}</span>
                          <div className="external-agent-progress">
                            <span className="complete">URL validated</span>
                            <span className="complete">Run queued</span>
                            <span>Awaiting agent service</span>
                          </div>
                        </div>
                      </div>
                    )}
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
