import type { OpportunityPlatform } from "./types";

const knownDomainPlatforms: Array<{ platform: OpportunityPlatform; domain: string }> = [
  { platform: "LinkedIn", domain: "linkedin.com" },
  { platform: "Naukri", domain: "naukri.com" },
  { platform: "Indeed", domain: "indeed.com" },
  { platform: "Upwork", domain: "upwork.com" },
  { platform: "Clutch", domain: "clutch.co" },
];

function isBlockedHostname(hostname: string) {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80:")
  ) {
    return true;
  }

  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map(Number);
    const [a, b] = octets;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    ) {
      return true;
    }
  }

  return false;
}

export function detectPlatformFromUrl(rawUrl: string): OpportunityPlatform | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:") return null;
    const hostname = url.hostname.toLowerCase();
    for (const entry of knownDomainPlatforms) {
      if (hostname === entry.domain || hostname.endsWith(`.${entry.domain}`)) {
        return entry.platform;
      }
    }
    if (url.pathname.toLowerCase().includes("rfp") || url.pathname.toLowerCase().includes("tender")) {
      return "RFP";
    }
    return "Company Site";
  } catch {
    return null;
  }
}

export function parseSafeHttpsUrl(rawUrl: string, platform?: OpportunityPlatform): URL | null {
  try {
    const url = new URL(rawUrl.trim());
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443") ||
      isBlockedHostname(url.hostname) ||
      !url.hostname.includes(".")
    ) {
      return null;
    }

    if (platform === "LinkedIn") {
      if (url.hostname !== "linkedin.com" && !url.hostname.endsWith(".linkedin.com")) return null;
    } else if (platform === "Naukri") {
      if (url.hostname !== "naukri.com" && !url.hostname.endsWith(".naukri.com")) return null;
    } else if (platform === "Indeed") {
      if (url.hostname !== "indeed.com" && !url.hostname.endsWith(".indeed.com")) return null;
    } else if (platform === "Upwork") {
      if (url.hostname !== "upwork.com" && !url.hostname.endsWith(".upwork.com")) return null;
    } else if (platform === "Clutch") {
      if (url.hostname !== "clutch.co" && !url.hostname.endsWith(".clutch.co")) return null;
    }

    return url;
  } catch {
    return null;
  }
}

export function normalizeDomain(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    const candidate = trimmed.includes("://") ? new URL(trimmed).hostname : trimmed.split("/")[0];
    const clean = candidate.replace(/^www\./, "").trim();
    if (!clean || !clean.includes(".") || isBlockedHostname(clean)) return null;
    if (/^(linkedin|indeed|naukri|upwork|clutch|glassdoor|himalayas|remotive|arbeitnow)\./.test(clean)) {
      return null;
    }
    return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(clean) ? clean : null;
  } catch {
    return null;
  }
}

export function isValidLinkedInProfileUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (
      url.protocol !== "https:" ||
      (url.hostname !== "linkedin.com" && !url.hostname.endsWith(".linkedin.com")) ||
      !url.pathname.startsWith("/in/")
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function isValidHttpsLink(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}
