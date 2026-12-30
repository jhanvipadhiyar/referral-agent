type JobPlatform = "Himalayas" | "LinkedIn" | "Indeed" | "Naukri";

type HimalayasJob = {
  title?: unknown;
  companyName?: unknown;
  companyLogo?: unknown;
  employmentType?: unknown;
  seniority?: unknown;
  locationRestrictions?: unknown;
  categories?: unknown;
  excerpt?: unknown;
  description?: unknown;
  pubDate?: unknown;
  expiryDate?: unknown;
  applicationLink?: unknown;
  guid?: unknown;
};

type MarketplaceJob = {
  id: string;
  title: string;
  company: string;
  location: string;
  experience: string;
  employmentType: string;
  description: string;
  requiredSkills: string[];
  categories: string[];
  jobUrl: string;
  sourceUrl: string;
  logoUrl?: string;
  postedAt: string;
  platform: JobPlatform;
  score: number;
  status: string;
  logo: string;
  publishedAt: number;
};

type HimalayasSearchResponse = {
  jobs?: unknown;
};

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

class MarketplaceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function stringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean)
    : [];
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

function getHttpsUrl(value: unknown) {
  const rawUrl = stringValue(value);
  try {
    const url = new URL(rawUrl);
    return url.protocol === "https:" && !url.username && !url.password ? rawUrl : "";
  } catch {
    return "";
  }
}

function isHimalayasUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "himalayas.app";
  } catch {
    return false;
  }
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

function toMarketplaceJob(value: unknown): MarketplaceJob | null {
  if (!isRecord(value)) return null;
  const job = value as HimalayasJob;
  const title = stringValue(job.title);
  const company = stringValue(job.companyName);
  const jobUrl = getHttpsUrl(job.applicationLink);
  const sourceUrl = getHttpsUrl(job.guid);
  const publishedAt =
    typeof job.pubDate === "number" && Number.isFinite(job.pubDate) ? job.pubDate : 0;
  const expiryDate =
    typeof job.expiryDate === "number" && Number.isFinite(job.expiryDate) ? job.expiryDate : 0;

  if (
    !title ||
    !company ||
    !jobUrl ||
    !isHimalayasUrl(sourceUrl) ||
    (expiryDate > 0 && expiryDate <= Math.floor(Date.now() / 1000))
  ) {
    return null;
  }

  const locationRestrictions = stringArray(job.locationRestrictions);
  const categories = stringArray(job.categories).slice(0, 10);
  const seniority = stringArray(job.seniority);
  const description = htmlToText(stringValue(job.excerpt) || stringValue(job.description));
  const logoUrl = getHttpsUrl(job.companyLogo);
  const postingDate = publishedAt > 0 ? new Date(publishedAt * 1000) : null;

  return {
    id: sourceUrl,
    title,
    company,
    location: locationRestrictions.length
      ? `Remote · Open to ${locationRestrictions.join(", ")}`
      : "Remote · Worldwide",
    experience: seniority.length ? seniority.join(", ") : "Not specified",
    employmentType: stringValue(job.employmentType) || "Not specified",
    description: description || "No description provided by the source.",
    requiredSkills: [],
    categories,
    jobUrl,
    sourceUrl,
    ...(logoUrl ? { logoUrl } : {}),
    postedAt:
      postingDate && !Number.isNaN(postingDate.getTime())
        ? postingDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : "Recently posted",
    platform: "Himalayas",
    score: 0,
    status: "Open",
    logo: company.charAt(0).toUpperCase(),
    publishedAt,
  };
}

async function searchJobs(role: string, country: string | undefined) {
  const url = new URL("https://himalayas.app/jobs/api/search");
  url.searchParams.set("q", role);
  url.searchParams.set("sort", "relevant");
  url.searchParams.set("page", "1");
  if (country) url.searchParams.set("country", country);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "force-cache",
      next: { revalidate: 3600 },
    });
  } catch {
    throw new MarketplaceError("The live jobs marketplace could not be reached. Try again shortly.", 502);
  }

  if (response.status === 429) {
    throw new MarketplaceError("The jobs provider rate limit was reached. Try again later.", 503);
  }
  if (!response.ok) {
    throw new MarketplaceError("The live jobs marketplace is temporarily unavailable.", 502);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new MarketplaceError("The jobs provider returned an invalid response.", 502);
  }

  if (!isRecord(payload) || !Array.isArray((payload as HimalayasSearchResponse).jobs)) {
    throw new MarketplaceError("The jobs provider returned an invalid response.", 502);
  }

  return (payload as HimalayasSearchResponse).jobs as unknown[];
}

function detectJSearchPlatform(publisher: string, applyLink: string): JobPlatform {
  const combined = `${publisher} ${applyLink}`.toLowerCase();
  if (combined.includes("linkedin")) return "LinkedIn";
  if (combined.includes("naukri")) return "Naukri";
  return "Indeed";
}

async function searchJSearchJobs(
  role: string,
  locations: string[],
  openTo: string,
  apiKey: string,
): Promise<MarketplaceJob[]> {
  const locationPart = locations[0] ? ` in ${locations[0]}` : "";
  const remotePart = openTo === "Remote" ? " remote" : "";
  const url = new URL("https://jsearch.p.rapidapi.com/search");
  url.searchParams.set("query", `${role}${locationPart}${remotePart}`.trim());
  url.searchParams.set("page", "1");
  url.searchParams.set("num_pages", "1");
  if (openTo === "Remote") url.searchParams.set("remote_jobs_only", "true");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(url.toString(), {
      headers: {
        Accept: "application/json",
        "X-RapidAPI-Key": apiKey,
        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
      },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return [];

    const payload: unknown = await response.json();
    const data = isRecord(payload) && Array.isArray(payload.data) ? payload.data : [];
    const mapped: MarketplaceJob[] = [];

    for (const entry of data) {
      if (!isRecord(entry)) continue;
      const title = stringValue(entry.job_title);
      const company = stringValue(entry.employer_name);
      const applyLink = getHttpsUrl(entry.job_apply_link) || getHttpsUrl(entry.job_google_link);
      if (!title || !company || !applyLink) continue;

      const publisher = stringValue(entry.job_publisher);
      const platform = detectJSearchPlatform(publisher, applyLink);
      const city = stringValue(entry.job_city);
      const state = stringValue(entry.job_state);
      const countryCode = stringValue(entry.job_country);
      const isRemote = entry.job_is_remote === true;
      const locationText = isRemote
        ? `Remote${countryCode ? ` · ${countryCode}` : ""}`
        : [city, state, countryCode].filter(Boolean).join(", ") || "Location not specified";

      const postedTs =
        typeof entry.job_posted_at_timestamp === "number" && Number.isFinite(entry.job_posted_at_timestamp)
          ? entry.job_posted_at_timestamp
          : 0;
      const postedDate = postedTs > 0 ? new Date(postedTs * 1000) : null;
      const logoUrl = getHttpsUrl(entry.employer_logo);
      const skills = stringArray(entry.job_required_skills).slice(0, 8);
      const description = stringValue(entry.job_description).replace(/\s+/g, " ").slice(0, 1200);

      mapped.push({
        id: `jsearch:${applyLink}`,
        title,
        company,
        location: locationText,
        experience: "Not specified",
        employmentType: stringValue(entry.job_employment_type) || "Full-time",
        description: description || "No description provided by the source.",
        requiredSkills: skills,
        categories: publisher ? [publisher] : [],
        jobUrl: applyLink,
        sourceUrl: applyLink,
        ...(logoUrl ? { logoUrl } : {}),
        postedAt:
          postedDate && !Number.isNaN(postedDate.getTime())
            ? postedDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
            : "Recently posted",
        platform,
        score: 0,
        status: "Open",
        logo: company.charAt(0).toUpperCase(),
        publishedAt: postedTs,
      });
    }
    return mapped;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 20_000) {
    return Response.json({ error: "The job preference request is too large." }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "The request body must be valid JSON." }, { status: 400 });
  }

  if (!isRecord(payload)) {
    return Response.json({ error: "Submit job roles and location preferences." }, { status: 400 });
  }

  if (
    !Array.isArray(payload.roles) ||
    !payload.roles.every((role) => typeof role === "string" && role.trim().length <= 100) ||
    !Array.isArray(payload.locations) ||
    !payload.locations.every((location) => typeof location === "string" && location.trim().length <= 100) ||
    (payload.openTo !== "Remote" && payload.openTo !== "On-site" && payload.openTo !== "Both")
  ) {
    return Response.json({ error: "The job preferences are invalid." }, { status: 400 });
  }

  const roles = Array.from(
    new Set((payload.roles as string[]).map((role) => role.trim()).filter(Boolean)),
  ).slice(0, 3);

  if (!roles.length) {
    return Response.json({ jobs: [], message: "Add a current role or target job title to find live jobs." });
  }

  const rapidApiKey = process.env.RAPIDAPI_KEY?.trim() ?? "";

  if (payload.openTo === "On-site" && !rapidApiKey) {
    return Response.json({
      jobs: [],
      jsearchConfigured: false,
      message: "Himalayas provides remote jobs only. Use the LinkedIn, Naukri, or Indeed search links below, or add RAPIDAPI_KEY for live on-site aggregator results.",
    });
  }

  try {
    const locations = payload.locations as string[];
    const country = getCountry(locations);
    const jobsBySourceUrl = new Map<string, MarketplaceJob>();

    const [himalayasSettled, jsearchSettled] = await Promise.allSettled([
      payload.openTo === "On-site"
        ? Promise.resolve([])
        : Promise.all(roles.map((role) => searchJobs(role, country))),
      rapidApiKey
        ? Promise.all(roles.slice(0, 2).map((role) => searchJSearchJobs(role, locations, payload.openTo as string, rapidApiKey)))
        : Promise.resolve([]),
    ]);

    if (jsearchSettled.status === "fulfilled") {
      for (const job of jsearchSettled.value.flat()) {
        if (!jobsBySourceUrl.has(job.sourceUrl)) {
          jobsBySourceUrl.set(job.sourceUrl, job);
        }
      }
    }

    if (himalayasSettled.status === "fulfilled") {
      for (const result of himalayasSettled.value.flat()) {
        const job = toMarketplaceJob(result);
        if (job && !jobsBySourceUrl.has(job.sourceUrl)) {
          jobsBySourceUrl.set(job.sourceUrl, job);
        }
      }
    } else if (!rapidApiKey) {
      throw himalayasSettled.reason;
    }

    const jobs = Array.from(jobsBySourceUrl.values())
      .sort((left, right) => right.publishedAt - left.publishedAt)
      .slice(0, 60);

    return Response.json({
      jobs,
      jsearchConfigured: Boolean(rapidApiKey),
      source: rapidApiKey ? "Himalayas + JSearch" : "Himalayas",
      message: rapidApiKey
        ? "Live listings from JSearch (LinkedIn, Indeed) and Himalayas."
        : "Live remote listings from Himalayas. Use the LinkedIn, Naukri, and Indeed buttons below, or add RAPIDAPI_KEY for in-app aggregator results.",
    });
  } catch (error) {
    const marketplaceError =
      error instanceof MarketplaceError
        ? error
        : new MarketplaceError("The live jobs marketplace is temporarily unavailable.", 502);
    return Response.json({ error: marketplaceError.message }, { status: marketplaceError.status });
  }
}
