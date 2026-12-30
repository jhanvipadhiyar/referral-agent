import type { AppMode, Opportunity, PersonaType, SalesProfile, UserProfile } from "./types";

const safeTemplateTags = new Set(["P", "DIV", "BR", "STRONG", "B", "EM", "I", "U", "UL", "OL", "LI"]);

export function sanitizeTemplateMarkup(markup: string) {
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return markup.replace(/<script[\s\S]*?<\/script>/gi, "");
  }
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

export function templateAsText(markup: string) {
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

export function fillTemplate(
  template: string,
  options: {
    mode: AppMode;
    opportunity?: Partial<Opportunity> & {
      painPoint?: string;
    };
    contactName?: string;
    jobProfile: UserProfile;
    salesProfile: SalesProfile;
  },
) {
  const { mode, opportunity, contactName, jobProfile, salesProfile } = options;
  const senderName = (mode === "project_sales" ? salesProfile.fullName : jobProfile.fullName) || "there";
  const firstName = contactName?.trim().split(/\s+/)[0] || "there";
  const caseStudy = salesProfile.caseStudies[0];

  const values: Record<string, string> = {
    first_name: firstName,
    name: senderName,
    job_title: opportunity?.title || "the role",
    project_title: opportunity?.title || "your project",
    company: opportunity?.company || "your team",
    location: opportunity?.location || "Remote",
    skills_match: jobProfile.skills.slice(0, 4).join(", ") || "relevant skills",
    achievement: jobProfile.achievements || "delivering measurable impact",
    resume_link: jobProfile.resumeLink || "[your resume link]",
    job_url: opportunity?.jobUrl || "",
    pain_point: opportunity?.painPoint || opportunity?.title || "your upcoming initiative",
    service_offering: salesProfile.services.slice(0, 2).join(" & ") || "product engineering",
    case_study_url: caseStudy?.url || salesProfile.websiteUrl || "[case study link]",
    booking_link: salesProfile.bookingLink || "[calendar link]",
    budget_tier: opportunity?.estimatedBudget || salesProfile.minBudget || "flexible scope",
  };

  return template.replace(
    /\{\{\s*(job_title|project_title|company|location|first_name|name|skills_match|achievement|resume_link|job_url|pain_point|service_offering|case_study_url|booking_link|budget_tier)\s*\}\}/gi,
    (_match, field: string) => values[field.toLowerCase()] ?? "",
  );
}

export function classifyPersona(
  mode: AppMode,
  position: string,
  department: string,
  seniority: string,
): PersonaType {
  const combined = ` ${position} ${department} ${seniority} `.toLowerCase();

  if (mode === "project_sales") {
    if (/\b(founder|co-founder|cofounder|owner|ceo|chief executive)\b/.test(combined)) return "founder";
    if (/\b(cto|vp engineering|head of engineering|engineering director|architect|tech lead)\b/.test(combined)) {
      return "technical_buyer";
    }
    if (/\b(cmo|marketing|growth|demand|brand|content)\b/.test(combined)) return "marketing_buyer";
    if (/\b(procurement|vendor|purchasing|sourcing|partnerships)\b/.test(combined)) return "procurement";
    if (/\b(vp|vice president|chief|director|head|coo|cpo|product)\b/.test(combined)) return "executive";
    return "other";
  }

  if (/\b(recruit|talent|sourcer|people|human resources|hr)\b/.test(combined)) return "recruiter";
  if (/\b(hiring manager|director|head|manager|vp|vice president|lead|principal|staff)\b/.test(combined)) {
    return "hiring_manager";
  }
  return "team_peer";
}

export function scoreContactRelevance(
  mode: AppMode,
  record: {
    position?: string | null;
    department?: string | null;
    seniority?: string | null;
    linkedin?: string | null;
    email?: string | null;
  },
  title: string,
  skills: string[],
): { score: number; persona: PersonaType } {
  const position = (record.position ?? "").toLowerCase();
  const department = (record.department ?? "").toLowerCase();
  const seniority = (record.seniority ?? "").toLowerCase();
  const persona = classifyPersona(mode, position, department, seniority);
  const terms = `${title} ${skills.join(" ")}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length > 3);
  const keywordMatch = terms.some((term) => position.includes(term) || department.includes(term));

  let score = 0;
  if (mode === "project_sales") {
    if (persona === "founder") score += 45;
    else if (persona === "technical_buyer" || persona === "executive") score += 40;
    else if (persona === "marketing_buyer" || persona === "procurement") score += 32;
    else if (keywordMatch) score += 25;

    if (keywordMatch) score += 20;
    if (/c-level|vp|director|head|owner|founder|senior/.test(`${position} ${seniority}`)) score += 15;
  } else {
    if (keywordMatch) score += 38;
    if (persona === "recruiter") score += 32;
    else if (persona === "hiring_manager") score += 28;
    else if (persona === "team_peer") score += 16;

    if (/lead|manager|director|head|chief|vp|vice president|senior|staff|principal/.test(`${position} ${seniority}`)) {
      score += 12;
    }
  }

  if (record.linkedin) score += 10;
  if (record.email) score += 8;

  return { score: Math.min(100, score), persona };
}

export function buildLinkedInPeopleSearchUrl(
  company: string,
  mode: AppMode,
  roleHint?: string | null,
) {
  const keywords =
    mode === "project_sales"
      ? `${company} (founder OR CEO OR CTO OR VP OR Head)`
      : `${company} (${roleHint ? `${roleHint} OR ` : ""}recruiter OR "talent acquisition" OR "hiring manager")`;
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(keywords)}`;
}
