import type { LiveFeedSource, Opportunity } from "@/lib/types";
import { isValidHttpsLink } from "@/lib/url-validation";

const countryNames: Record<string, string> = {
  india: "IN",
  "united states": "US",
  usa: "US",
  "united kingdom": "GB",
  uk: "GB",
  canada: "CA",
  australia: "AU",
  singapore: "SG",
  germany: "DE",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function strArr(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean)
    : [];
}

function htmlToText(value: string) {
  return value
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1200);
}

function getCountry(locations: string[]) {
  for (const location of locations) {
    const normalized = location.toLowerCase();
    for (const [name, code] of Object.entries(countryNames)) {
      if (normalized.includes(name)) return code;
    }
  }
  return undefined;
}

function computeMatchScore(job: { title: string; description: string; categories: string[]; tags?: string[] }, roles: string[], skills: string[]) {
  const haystack = `${job.title} ${job.description} ${job.categories.join(" ")} ${(job.tags ?? []).join(" ")}`.toLowerCase();
  const titleLower = job.title.toLowerCase();

  let score = 35;
  const roleMatches = roles.filter((role) => {
    const normalized = role.toLowerCase();
    return titleLower.includes(normalized) || normalized.split(/\s+/).filter((w) => w.length > 3).some((w) => titleLower.includes(w));
  }).length;
  score += Math.min(35, roleMatches * 22);

  if (skills.length > 0) {
    const skillMatches = skills.filter((skill) => haystack.includes(skill.toLowerCase())).length;
    score += Math.min(30, Math.round((skillMatches / Math.min(skills.length, 6)) * 30));
  } else if (roleMatches > 0) {
    score += 15;
  }

  return Math.max(0, Math.min(99, score));
}

async function fetchHimalayas(role: string, country: string | undefined): Promise<Opportunity[]> {
  const url = new URL("https://himalayas.app/jobs/api/search");
  url.searchParams.set("q", role);
  url.searchParams.set("sort", "relevant");
  url.searchParams.set("page", "1");
  if (country) url.searchParams.set("country", country);

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 3600 },
  });
  if (!response.ok) return [];
  const payload = (await response.json()) as { jobs?: unknown };
  if (!Array.isArray(payload.jobs)) return [];

  const nowSec = Math.floor(Date.now() / 1000);
  const out: Opportunity[] = [];
  for (const raw of payload.jobs) {
    if (!isRecord(raw)) continue;
    const title = str(raw.title);
    const company = str(raw.companyName);
    const jobUrl = isValidHttpsLink(str(raw.applicationLink));
    const sourceUrl = isValidHttpsLink(str(raw.guid));
    const expiryDate = typeof raw.expiryDate === "number" ? raw.expiryDate : 0;
    if (!title || !company || !jobUrl || !sourceUrl || (expiryDate > 0 && expiryDate <= nowSec)) continue;

    const locationRestrictions = strArr(raw.locationRestrictions);
    const categories = strArr(raw.categories).slice(0, 10);
    const seniority = strArr(raw.seniority);
    const publishedAt = typeof raw.pubDate === "number" && Number.isFinite(raw.pubDate) ? raw.pubDate : 0;
    const postingDate = publishedAt > 0 ? new Date(publishedAt * 1000) : null;

    out.push({
      id: sourceUrl,
      mode: "job_search",
      title,
      company,
      location: locationRestrictions.length ? `Remote · ${locationRestrictions.join(", ")}` : "Remote · Worldwide",
      experience: seniority.length ? seniority.join(", ") : "Not specified",
      employmentType: str(raw.employmentType) || "Full-time",
      description: htmlToText(str(raw.excerpt) || str(raw.description)) || "No description provided.",
      requiredSkills: [],
      categories,
      jobUrl,
      sourceUrl,
      logoUrl: isValidHttpsLink(str(raw.companyLogo)) ?? undefined,
      postedAt:
        postingDate && !Number.isNaN(postingDate.getTime())
          ? postingDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
          : "Recently posted",
      platform: "Himalayas",
      score: 0,
      status: "Open",
      logo: company.charAt(0).toUpperCase(),
      publishedAt,
    });
  }
  return out;
}

async function fetchRemotive(role: string): Promise<Opportunity[]> {
  const url = new URL("https://remotive.com/api/remote-jobs");
  url.searchParams.set("search", role);
  url.searchParams.set("limit", "20");

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 3600 },
  });
  if (!response.ok) return [];
  const payload = (await response.json()) as { jobs?: unknown };
  if (!Array.isArray(payload.jobs)) return [];

  const out: Opportunity[] = [];
  for (const raw of payload.jobs) {
    if (!isRecord(raw)) continue;
    const title = str(raw.title);
    const company = str(raw.company_name);
    const jobUrl = isValidHttpsLink(str(raw.url));
    if (!title || !company || !jobUrl) continue;

    const pubDateStr = str(raw.publication_date);
    const parsedDate = pubDateStr ? new Date(pubDateStr) : null;
    const publishedAt = parsedDate && !Number.isNaN(parsedDate.getTime()) ? Math.floor(parsedDate.getTime() / 1000) : 0;

    out.push({
      id: `remotive:${String(raw.id ?? jobUrl)}`,
      mode: "job_search",
      title,
      company,
      location: str(raw.candidate_required_location) || "Remote",
      experience: "Not specified",
      employmentType: str(raw.job_type).replace(/_/g, " ") || "Full-time",
      description: htmlToText(str(raw.description)) || "No description provided.",
      requiredSkills: strArr(raw.tags).slice(0, 8),
      categories: str(raw.category) ? [str(raw.category)] : [],
      jobUrl,
      sourceUrl: jobUrl,
      logoUrl: isValidHttpsLink(str(raw.company_logo)) ?? undefined,
      postedAt:
        parsedDate && !Number.isNaN(parsedDate.getTime())
          ? parsedDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
          : "Recently posted",
      platform: "Remotive",
      score: 0,
      status: "Open",
      logo: company.charAt(0).toUpperCase(),
      publishedAt,
    });
  }
  return out;
}

async function fetchArbeitnow(): Promise<Opportunity[]> {
  const response = await fetch("https://www.arbeitnow.com/api/job-board-api", {
    headers: { Accept: "application/json" },
    next: { revalidate: 3600 },
  });
  if (!response.ok) return [];
  const payload = (await response.json()) as { data?: unknown };
  if (!Array.isArray(payload.data)) return [];

  const out: Opportunity[] = [];
  for (const raw of payload.data.slice(0, 40)) {
    if (!isRecord(raw)) continue;
    const title = str(raw.title);
    const company = str(raw.company_name);
    const jobUrl = isValidHttpsLink(str(raw.url));
    if (!title || !company || !jobUrl) continue;

    const remote = raw.remote === true;
    const publishedAt = typeof raw.created_at === "number" ? raw.created_at : 0;
    const postingDate = publishedAt > 0 ? new Date(publishedAt * 1000) : null;

    out.push({
      id: `arbeitnow:${str(raw.slug) || jobUrl}`,
      mode: "job_search",
      title,
      company,
      location: remote ? `Remote · ${str(raw.location) || "Europe/Global"}` : str(raw.location) || "On-site",
      experience: "Not specified",
      employmentType: strArr(raw.job_types)[0] || "Full-time",
      description: htmlToText(str(raw.description)) || "No description provided.",
      requiredSkills: strArr(raw.tags).slice(0, 8),
      categories: strArr(raw.tags).slice(0, 6),
      jobUrl,
      sourceUrl: jobUrl,
      postedAt:
        postingDate && !Number.isNaN(postingDate.getTime())
          ? postingDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
          : "Recently posted",
      platform: "Arbeitnow",
      score: 0,
      status: "Open",
      logo: company.charAt(0).toUpperCase(),
      publishedAt,
    });
  }
  return out;
}

export async function POST(request: Request) {
  const payload = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!payload) {
    return Response.json({ error: "Submit job roles and location preferences." }, { status: 400 });
  }

  const roles = Array.isArray(payload.roles)
    ? Array.from(new Set(payload.roles.filter((r): r is string => typeof r === "string").map((r) => r.trim()).filter(Boolean))).slice(0, 3)
    : [];
  const locations = Array.isArray(payload.locations)
    ? payload.locations.filter((l): l is string => typeof l === "string").map((l) => l.trim()).filter(Boolean)
    : [];
  const skills = Array.isArray(payload.skills)
    ? payload.skills.filter((s): s is string => typeof s === "string").map((s) => s.trim()).filter(Boolean).slice(0, 20)
    : [];
  const openTo = payload.openTo === "Remote" || payload.openTo === "On-site" ? payload.openTo : "Both";

  if (!roles.length) {
    return Response.json({ jobs: [], sources: [], message: "Add a current role or target job title in Profile to load live jobs." });
  }

  const country = getCountry(locations);
  const tasks: Array<Promise<Opportunity[]>> = [];

  if (openTo !== "On-site") {
    for (const role of roles) {
      tasks.push(fetchHimalayas(role, country));
      tasks.push(fetchRemotive(role));
    }
  }
  tasks.push(fetchArbeitnow());

  const settled = await Promise.allSettled(tasks);
  const rawJobs = settled.flatMap((result) => (result.status === "fulfilled" ? result.value : []));

  const byKey = new Map<string, Opportunity>();
  const activeSources = new Set<LiveFeedSource>();

  for (const job of rawJobs) {
    const isRemoteJob = job.location.toLowerCase().includes("remote");
    if (openTo === "Remote" && !isRemoteJob) continue;
    if (openTo === "On-site" && isRemoteJob) continue;

    // For Arbeitnow (unfiltered endpoint), keep jobs that match at least one role token
    if (job.platform === "Arbeitnow") {
      const hay = `${job.title} ${(job.categories ?? []).join(" ")}`.toLowerCase();
      const matches = roles.some((role) =>
        role
          .toLowerCase()
          .split(/\s+/)
          .filter((token) => token.length > 3)
          .some((token) => hay.includes(token)),
      );
      if (!matches) continue;
    }

    const dedupeKey = `${job.company.toLowerCase()}::${job.title.toLowerCase()}`;
    if (byKey.has(dedupeKey)) continue;

    job.score = computeMatchScore(
      {
        title: job.title,
        description: job.description,
        categories: job.categories ?? [],
        tags: job.requiredSkills,
      },
      roles,
      skills,
    );
    byKey.set(dedupeKey, job);
    if (job.platform === "Himalayas" || job.platform === "Remotive" || job.platform === "Arbeitnow") {
      activeSources.add(job.platform);
    }
  }

  const jobs = Array.from(byKey.values())
    .sort((a, b) => b.score - a.score || (b.publishedAt ?? 0) - (a.publishedAt ?? 0))
    .slice(0, 60);

  const sources = Array.from(activeSources);
  return Response.json({
    jobs,
    sources,
    message: sources.length
      ? `Live listings from ${sources.join(", ")}. Ranked by role & skill match; refreshed hourly.`
      : "No matching live openings returned right now. Try broadening your role titles or work mode.",
  });
}
