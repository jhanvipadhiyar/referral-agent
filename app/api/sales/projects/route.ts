import { getAuthenticatedSupabase } from "@/lib/supabase/server";

const noStoreHeaders = { "Cache-Control": "private, no-store" };

export type SalesProject = {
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
  sourcePlatform: "Himalayas" | "Remotive";
  postedAt: string;
  pitchAngle: string;
  relevanceScore: number;
};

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

function getHttpsUrl(value: unknown) {
  const raw = stringValue(value);
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? raw : "";
  } catch {
    return "";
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
    .slice(0, 600);
}

function buildPitchAngle(title: string, company: string, category: string, skills: string[]) {
  const topSkills = skills.slice(0, 3).join(", ");
  if (topSkills) {
    return `Offer a scoped delivery plan for ${company}'s ${title} need, highlighting hands-on experience with ${topSkills}.`;
  }
  return `Pitch a milestone-based ${category || "project"} engagement to ${company} tailored to "${title}".`;
}

function scoreProject(
  project: Omit<SalesProject, "relevanceScore">,
  terms: string[],
  category: string,
  engagementType: string,
  region: string,
) {
  const haystack = `${project.title} ${project.company} ${project.category} ${project.description} ${project.skills.join(" ")}`.toLowerCase();
  let score = 50;
  for (const term of terms) {
    if (project.title.toLowerCase().includes(term)) score += 18;
    else if (haystack.includes(term)) score += 10;
  }
  if (category && category !== "All" && project.category.toLowerCase().includes(category.toLowerCase())) {
    score += 12;
  }
  if (
    engagementType &&
    engagementType !== "All" &&
    project.engagementType.toLowerCase().includes(engagementType.toLowerCase())
  ) {
    score += 15;
  } else if (/contract|freelance|consult|project|part-time/i.test(project.engagementType)) {
    score += 8;
  }
  if (region && project.location.toLowerCase().includes(region.toLowerCase())) {
    score += 8;
  }
  return Math.min(99, score);
}

async function fetchHimalayasProjects(query: string, signal: AbortSignal): Promise<Omit<SalesProject, "relevanceScore">[]> {
  const url = new URL("https://himalayas.app/jobs/api/search");
  if (query) url.searchParams.set("q", query);
  url.searchParams.set("limit", "25");

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal,
  });
  if (!response.ok) return [];

  const payload: unknown = await response.json();
  const rawJobs = isRecord(payload) && Array.isArray(payload.jobs) ? payload.jobs : [];
  const results: Omit<SalesProject, "relevanceScore">[] = [];

  for (const entry of rawJobs) {
    if (!isRecord(entry)) continue;
    const title = stringValue(entry.title);
    const company = stringValue(entry.companyName);
    const sourceUrl = getHttpsUrl(entry.guid) || getHttpsUrl(entry.applicationLink);
    if (!title || !company || !sourceUrl) continue;

    const categories = stringArray(entry.categories);
    const locations = stringArray(entry.locationRestrictions);
    const engagementType = stringValue(entry.employmentType) || "Contract / Project";
    const description = htmlToText(stringValue(entry.excerpt) || stringValue(entry.description));
    const pubDate = typeof entry.pubDate === "number" ? new Date(entry.pubDate * 1000) : null;
    const skills = categories.slice(0, 6);

    results.push({
      id: `himalayas:${sourceUrl}`,
      title,
      company,
      category: categories[0] || "Technology",
      engagementType,
      location: locations.length ? `Remote · ${locations.join(", ")}` : "Remote · Worldwide",
      compensation: "Project / Rate TBD",
      description,
      skills,
      sourceUrl,
      sourcePlatform: "Himalayas",
      postedAt: pubDate && !Number.isNaN(pubDate.getTime()) ? pubDate.toISOString().slice(0, 10) : "Recent",
      pitchAngle: buildPitchAngle(title, company, categories[0] || "", skills),
    });
  }

  return results;
}

async function fetchRemotiveProjects(query: string, signal: AbortSignal): Promise<Omit<SalesProject, "relevanceScore">[]> {
  const url = new URL("https://remotive.com/api/remote-jobs");
  if (query) url.searchParams.set("search", query);
  url.searchParams.set("limit", "25");

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal,
  });
  if (!response.ok) return [];

  const payload: unknown = await response.json();
  const rawJobs = isRecord(payload) && Array.isArray(payload.jobs) ? payload.jobs : [];
  const results: Omit<SalesProject, "relevanceScore">[] = [];

  for (const entry of rawJobs) {
    if (!isRecord(entry)) continue;
    const title = stringValue(entry.title);
    const company = stringValue(entry.company_name);
    const sourceUrl = getHttpsUrl(entry.url);
    if (!title || !company || !sourceUrl) continue;

    const category = stringValue(entry.category) || "Software & Digital";
    const engagementType = stringValue(entry.job_type) || "Contract / Remote";
    const location = stringValue(entry.candidate_required_location) || "Worldwide";
    const compensation = stringValue(entry.salary) || "Project / Rate TBD";
    const tags = stringArray(entry.tags).slice(0, 6);
    const description = htmlToText(stringValue(entry.description));
    const postedAt = stringValue(entry.publication_date).slice(0, 10) || "Recent";

    results.push({
      id: `remotive:${sourceUrl}`,
      title,
      company,
      category,
      engagementType,
      location,
      compensation,
      description,
      skills: tags,
      sourceUrl,
      sourcePlatform: "Remotive",
      postedAt,
      pitchAngle: buildPitchAngle(title, company, category, tags),
    });
  }

  return results;
}

export async function POST(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await request.json();
    if (isRecord(parsed)) body = parsed;
  } catch {
    return Response.json({ error: "Invalid JSON request body." }, { status: 400, headers: noStoreHeaders });
  }

  const query = stringValue(body.query).slice(0, 120);
  const category = stringValue(body.category).slice(0, 60);
  const engagementType = stringValue(body.engagementType).slice(0, 40);
  const region = stringValue(body.region).slice(0, 60);

  const searchTerms = query
    .toLowerCase()
    .split(/[\s,;]+/)
    .map((term) => term.trim())
    .filter((term) => term.length > 1);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const [himalayasResult, remotiveResult] = await Promise.allSettled([
      fetchHimalayasProjects(query, controller.signal),
      fetchRemotiveProjects(query, controller.signal),
    ]);

    const combined = [
      ...(himalayasResult.status === "fulfilled" ? himalayasResult.value : []),
      ...(remotiveResult.status === "fulfilled" ? remotiveResult.value : []),
    ];

    const deduped = new Map<string, SalesProject>();
    for (const item of combined) {
      const key = `${item.company.toLowerCase()}::${item.title.toLowerCase()}`;
      if (deduped.has(key)) continue;

      if (
        engagementType &&
        engagementType !== "All" &&
        !item.engagementType.toLowerCase().includes(engagementType.toLowerCase()) &&
        !/contract|freelance|consult|project/i.test(`${item.title} ${item.description}`)
      ) {
        continue;
      }

      if (
        category &&
        category !== "All" &&
        !`${item.category} ${item.title} ${item.skills.join(" ")}`.toLowerCase().includes(category.toLowerCase())
      ) {
        continue;
      }

      if (
        region &&
        !`${item.location} worldwide anywhere`.toLowerCase().includes(region.toLowerCase())
      ) {
        continue;
      }

      deduped.set(key, {
        ...item,
        relevanceScore: scoreProject(item, searchTerms, category, engagementType, region),
      });
    }

    const projects = Array.from(deduped.values())
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, 24);

    return Response.json(
      {
        projects,
        message: projects.length
          ? `Found ${projects.length} live project & contract leads${query ? ` for "${query}"` : ""}.`
          : "No live project leads matched those filters. Try broader keywords or 'All' engagement types.",
      },
      { headers: noStoreHeaders },
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Unable to search project leads right now." },
      { status: 502, headers: noStoreHeaders },
    );
  } finally {
    clearTimeout(timeout);
  }
}
