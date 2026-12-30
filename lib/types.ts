export type AppMode = "job_search" | "project_sales";

export type OpportunityPlatform =
  | "LinkedIn"
  | "Naukri"
  | "Indeed"
  | "Upwork"
  | "Clutch"
  | "RFP"
  | "Company Site"
  | "Web"
  | "Referral"
  | "Other";

export type LiveFeedSource = "Himalayas" | "Remotive" | "Arbeitnow";
export type OpportunitySource = OpportunityPlatform | LiveFeedSource;

export type PersonaType =
  | "recruiter"
  | "hiring_manager"
  | "team_peer"
  | "founder"
  | "executive"
  | "technical_buyer"
  | "marketing_buyer"
  | "procurement"
  | "other";

export type JobPipelineStage =
  | "saved"
  | "applied"
  | "referred"
  | "screening"
  | "interview"
  | "offer"
  | "archived";

export type SalesPipelineStage =
  | "new_lead"
  | "contacted"
  | "replied"
  | "discovery_call"
  | "proposal_sent"
  | "won"
  | "lost";

export type PipelineStage = JobPipelineStage | SalesPipelineStage;

export const JOB_PIPELINE_STAGES: Array<{ id: JobPipelineStage; label: string }> = [
  { id: "saved", label: "Saved" },
  { id: "applied", label: "Applied" },
  { id: "referred", label: "Referred" },
  { id: "screening", label: "Screening" },
  { id: "interview", label: "Interview" },
  { id: "offer", label: "Offer" },
  { id: "archived", label: "Archived" },
];

export const SALES_PIPELINE_STAGES: Array<{ id: SalesPipelineStage; label: string }> = [
  { id: "new_lead", label: "New Lead" },
  { id: "contacted", label: "Contacted" },
  { id: "replied", label: "Replied" },
  { id: "discovery_call", label: "Discovery Call" },
  { id: "proposal_sent", label: "Proposal Sent" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
];

export function getPipelineStages(mode: AppMode) {
  return mode === "project_sales" ? SALES_PIPELINE_STAGES : JOB_PIPELINE_STAGES;
}

export function getStageLabel(stage: string, mode: AppMode) {
  const match = getPipelineStages(mode).find((item) => item.id === stage);
  return match?.label ?? stage.replace(/_/g, " ");
}

export const PLATFORMS_BY_MODE: Record<AppMode, OpportunityPlatform[]> = {
  job_search: ["LinkedIn", "Naukri", "Indeed", "Company Site", "Web"],
  project_sales: ["LinkedIn", "Upwork", "Clutch", "RFP", "Company Site", "Web"],
};

export const PERSONA_LABELS: Record<PersonaType, string> = {
  recruiter: "Recruiter / TA",
  hiring_manager: "Hiring Manager",
  team_peer: "Team Peer",
  founder: "Founder / CEO",
  executive: "Executive",
  technical_buyer: "Technical Buyer",
  marketing_buyer: "Growth / Marketing",
  procurement: "Procurement",
  other: "Contact",
};

export type OpportunityAnalysis = {
  mode: AppMode;
  title: string | null;
  company: string | null;
  companyDomain: string | null;
  location: string | null;
  employmentType: string | null;
  experience: string | null;
  description: string;
  requiredSkills: string[];
  summary: string;
  fitScore: number | null;
  fitNotes: string | null;
  projectScope: string | null;
  estimatedBudget: string | null;
  dealValue: number | null;
  timeline: string | null;
  painPoints: string[];
  buyingSignals: string[];
};

export type AgentContact = {
  id: string;
  full_name: string;
  email: string | null;
  job_title: string | null;
  department: string | null;
  seniority: string | null;
  linkedin_url: string | null;
  email_status: string;
  email_confidence: number;
  relevance_score: number;
  persona_type?: PersonaType;
  notes?: string | null;
  provider: string;
};

export type OutreachChannel = "email" | "linkedin";
export type OutreachStatus =
  | "draft"
  | "approved"
  | "sent"
  | "failed"
  | "prepared"
  | "user_marked_sent"
  | "replied";

export type AgentOutreach = {
  id: string;
  execution_id: string;
  contact_id: string;
  channel: OutreachChannel;
  status: OutreachStatus;
  subject: string | null;
  body: string;
  follow_up_count: number;
  sequence_label: string;
  scheduled_for: string | null;
  approved_at: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StoredAgentRun = {
  id: string;
  mode: AppMode;
  submitted_url: string;
  source_platform: OpportunityPlatform;
  status: string;
  started_at: string;
  completed_at: string | null;
  error_message: string | null;
  contacts_count?: number;
  outreach_count?: number;
  job: {
    title: string | null;
    company: string | null;
    company_domain?: string | null;
    location: string | null;
    employment_type: string | null;
    experience: string | null;
    description: string;
    summary: string;
    required_skills: string[];
    fit_score?: number | null;
    fit_notes?: string | null;
    project_scope?: string | null;
    estimated_budget?: string | null;
    deal_value?: number | null;
    timeline?: string | null;
    pain_points?: string[];
    buying_signals?: string[];
  } | null;
  stages: Array<{
    stage_key: string;
    status: string;
    started_at: string;
    completed_at: string | null;
    error_message: string | null;
  }>;
};

export type Opportunity = {
  id: string;
  mode: AppMode;
  title: string;
  company: string;
  companyDomain?: string;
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
  platform: OpportunitySource;
  score: number;
  status: string;
  logo: string;
  publishedAt?: number;
  estimatedBudget?: string;
  dealValue?: number | null;
  timeline?: string;
  isPersisted?: boolean;
};

export type ActivityRunBy = "Referral" | "Agent" | "Manual";
export type ActivityRunType = "Auto" | "Manual";
export type ActivityStatus = "Completed" | "Pending";

export type ActivityItem = {
  id: string;
  mode: AppMode;
  executionId?: string | null;
  jobTitle: string;
  company: string;
  logo: string;
  opportunityUrl?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  runBy: ActivityRunBy;
  runType: ActivityRunType;
  status: ActivityStatus;
  pipelineStage: PipelineStage;
  reachedOut: boolean;
  lastActivityDate: string;
  nextFollowUpDate?: string | null;
  referralStatus: string;
  upcomingFollowUp: boolean;
  hasResponse: boolean;
  responseSentiment: "Positive" | "Neutral" | "Other" | null;
  responseSummary?: string | null;
  reminder: boolean;
  dealValue?: number | null;
  notes?: string | null;
};

export type ActivityTab = "All Activity" | "Upcoming Follow-Ups" | "Responses" | "Reminder Alerts";
export type ConfigureTab = "Auto Reply" | "Message Templates" | "Connected Accounts" | "Auto Run";
export type TemplateMode = "Template 1" | "Write Your Own";
export type OutreachMode = "Auto" | "Manual";

export type CaseStudy = {
  id: string;
  title: string;
  url: string;
  outcome: string;
  industry: string;
};

export type UserProfile = {
  resumeLink: string;
  fullName: string;
  linkedinProfile: string;
  phoneNumber: string;
  currentRole: string;
  experienceYears: string;
  experienceMonths: string;
  noticePeriod: string;
  currency: "INR" | "USD" | "EUR" | "GBP";
  currentCtc: string;
  expectedCtc: string;
  preferredLocations: string[];
  openTo: string;
  skills: string[];
  jobTitles: string;
  companyTypes: string[];
  anyCompanyType: boolean;
  achievements: string;
};

export type SalesProfile = {
  fullName: string;
  agencyName: string;
  tagline: string;
  bookingLink: string;
  linkedinProfile: string;
  phoneNumber: string;
  websiteUrl: string;
  services: string[];
  techStack: string[];
  targetIndustries: string[];
  targetCompanySizes: string[];
  pricingModel: string;
  minBudget: string;
  currency: "USD" | "INR" | "EUR" | "GBP";
  caseStudies: CaseStudy[];
};

export type ConfigureSettings = {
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
  maxFollowUps: number;
  followUpGapDays: number;
  autoRunEnabled: boolean;
  outreachMode: OutreachMode;
};

export const JOB_AUTO_REPLY_TOPICS = [
  "Talent Details",
  "Email Source",
  "Application Next Step",
  "Resume / CV",
  "Job Details",
  "Connect Further",
  "Confirmations",
  "Assessments",
];

export const SALES_AUTO_REPLY_TOPICS = [
  "Pricing & Budget",
  "Timeline & Availability",
  "Case Studies / Portfolio",
  "Discovery Call Scheduling",
  "Technical Capabilities",
  "Proposal Next Steps",
  "NDA / Compliance",
  "Referrals / Introductions",
];

export const initialJobProfile: UserProfile = {
  resumeLink: "",
  fullName: "",
  linkedinProfile: "",
  phoneNumber: "",
  currentRole: "",
  experienceYears: "",
  experienceMonths: "",
  noticePeriod: "",
  currency: "INR",
  currentCtc: "",
  expectedCtc: "",
  preferredLocations: ["Remote"],
  openTo: "Both",
  skills: [],
  jobTitles: "",
  companyTypes: [],
  anyCompanyType: true,
  achievements: "",
};

export const initialSalesProfile: SalesProfile = {
  fullName: "",
  agencyName: "",
  tagline: "",
  bookingLink: "",
  linkedinProfile: "",
  phoneNumber: "",
  websiteUrl: "",
  services: [],
  techStack: [],
  targetIndustries: [],
  targetCompanySizes: ["11–50", "51–200"],
  pricingModel: "Fixed-price project",
  minBudget: "",
  currency: "USD",
  caseStudies: [],
};

export const defaultJobConfigureSettings: ConfigureSettings = {
  autoReplyEnabled: false,
  autoReplyDelayHours: 1,
  autoReplyTopics: [],
  gmailTemplateMode: "Template 1",
  gmailTemplateSubject: "Referral / Interest in {{job_title}} at {{company}}",
  gmailTemplateMessage:
    "<p>Hi {{first_name}},</p><p>I’m interested in the {{job_title}} opportunity at {{company}}. My background in {{skills_match}} aligns closely with the role, and I’d love to connect or ask about a referral.</p><p>Best,<br>{{name}}</p>",
  linkedinTemplateMode: "Template 1",
  linkedinTemplateMessage:
    "<p>Hi {{first_name}}, I’m interested in the {{job_title}} role at {{company}} and would love to connect and learn more about the team.</p>",
  gmailOutreachEnabled: false,
  linkedinOutreachEnabled: false,
  gmailFollowUpsEnabled: false,
  linkedinFollowUpsEnabled: false,
  maxFollowUps: 2,
  followUpGapDays: 4,
  autoRunEnabled: false,
  outreachMode: "Manual",
};

export const defaultSalesConfigureSettings: ConfigureSettings = {
  autoReplyEnabled: false,
  autoReplyDelayHours: 1,
  autoReplyTopics: [],
  gmailTemplateMode: "Template 1",
  gmailTemplateSubject: "Idea for {{company}}: {{project_title}}",
  gmailTemplateMessage:
    "<p>Hi {{first_name}},</p><p>I saw what {{company}} is working on around {{pain_point}}. We specialize in {{service_offering}} and recently delivered similar results: {{case_study_url}}.</p><p>Open to a quick 15-minute chat next week? {{booking_link}}</p><p>Best,<br>{{name}}</p>",
  linkedinTemplateMode: "Template 1",
  linkedinTemplateMessage:
    "<p>Hi {{first_name}}, noticed {{company}}’s focus on {{pain_point}}. Happy to share a quick case study from our {{service_offering}} work if useful!</p>",
  gmailOutreachEnabled: false,
  linkedinOutreachEnabled: false,
  gmailFollowUpsEnabled: false,
  linkedinFollowUpsEnabled: false,
  maxFollowUps: 3,
  followUpGapDays: 3,
  autoRunEnabled: false,
  outreachMode: "Manual",
};

export function getDefaultConfigureSettings(mode: AppMode): ConfigureSettings {
  return mode === "project_sales" ? defaultSalesConfigureSettings : defaultJobConfigureSettings;
}

export function getAutoReplyTopics(mode: AppMode) {
  return mode === "project_sales" ? SALES_AUTO_REPLY_TOPICS : JOB_AUTO_REPLY_TOPICS;
}

export const TEMPLATE_VARIABLES: Record<AppMode, Array<{ token: string; label: string }>> = {
  job_search: [
    { token: "{{first_name}}", label: "First name" },
    { token: "{{name}}", label: "Your name" },
    { token: "{{job_title}}", label: "Job title" },
    { token: "{{company}}", label: "Company" },
    { token: "{{location}}", label: "Location" },
    { token: "{{skills_match}}", label: "Matching skills" },
    { token: "{{achievement}}", label: "Key achievement" },
    { token: "{{resume_link}}", label: "Resume link" },
    { token: "{{job_url}}", label: "Job URL" },
  ],
  project_sales: [
    { token: "{{first_name}}", label: "First name" },
    { token: "{{name}}", label: "Your name" },
    { token: "{{company}}", label: "Prospect company" },
    { token: "{{project_title}}", label: "Project / lead title" },
    { token: "{{pain_point}}", label: "Pain point" },
    { token: "{{service_offering}}", label: "Service offering" },
    { token: "{{case_study_url}}", label: "Case study link" },
    { token: "{{booking_link}}", label: "Booking link" },
    { token: "{{budget_tier}}", label: "Budget tier" },
  ],
};

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function isAppMode(value: unknown): value is AppMode {
  return value === "job_search" || value === "project_sales";
}

export function isOpportunityPlatform(value: unknown): value is OpportunityPlatform {
  return (
    value === "LinkedIn" ||
    value === "Naukri" ||
    value === "Indeed" ||
    value === "Upwork" ||
    value === "Clutch" ||
    value === "RFP" ||
    value === "Company Site" ||
    value === "Web" ||
    value === "Referral" ||
    value === "Other"
  );
}

export const jobTitleOptions = [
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
  "Sales Executive",
  "Account Manager",
  "Business Development Manager",
  "Marketing Manager",
  "Digital Marketing Specialist",
  "Content Writer",
  "Customer Success Manager",
  "Human Resources Manager",
  "Recruiter",
  "Consultant",
];

export const locationOptions = [
  "Bengaluru, India",
  "Hyderabad, India",
  "Mumbai, India",
  "Delhi NCR, India",
  "Chennai, India",
  "Pune, India",
  "Ahmedabad, India",
  "Gurugram, India",
  "Noida, India",
  "Remote",
  "Anywhere in India",
  "United States (Remote)",
  "United Kingdom (Remote)",
  "Europe (Remote)",
];

export const skillOptions = [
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
  "TypeScript",
  "React",
  "Next.js",
  "Node.js",
  "Cloud computing",
  "AI / LLM",
  "Sales",
  "Marketing",
  "Customer success",
];

export const serviceOptions = [
  "Web App Development",
  "Mobile App Development",
  "AI & Automation Agents",
  "UI/UX & Product Design",
  "MVP Build",
  "SaaS Engineering",
  "Cloud & DevOps",
  "Data Engineering & BI",
  "Staff Augmentation",
  "Technical Consulting",
  "Growth & Performance Marketing",
  "SEO & Content Strategy",
  "CRM & RevOps Implementation",
  "QA & Test Automation",
];

export const industryOptions = [
  "SaaS / B2B Software",
  "Fintech",
  "E-commerce / D2C",
  "Healthcare / Healthtech",
  "Edtech",
  "Logistics & Supply Chain",
  "Real Estate / Proptech",
  "AI / Developer Tools",
  "Media & Creator Economy",
  "Manufacturing",
  "Climate & Energy",
  "Marketplace",
];

export const companySizeOptions = ["1–10", "11–50", "51–200", "201–1,000", "1,000+"];
