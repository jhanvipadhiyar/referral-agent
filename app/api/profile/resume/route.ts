import { inflateRawSync } from "node:zlib";
import { getAuthenticatedSupabase } from "@/lib/supabase/server";
import { getGeminiErrorMessage } from "@/lib/gemini-error";

const noStoreHeaders = { "Cache-Control": "private, no-store" };
const maxResumeBytes = 5 * 1024 * 1024;
const maxExtractedTextChars = 24_000;

type ParsedResumeProfile = {
  fullName: string;
  phoneNumber: string;
  linkedinProfile: string;
  currentRole: string;
  experienceYears: string;
  experienceMonths: string;
  preferredLocations: string[];
  skills: string[];
  jobTitles: string;
  summary: string;
};

function decodeXmlEntities(text: string) {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

function extractTextFromDocx(buffer: Buffer): string {
  // Locate local file headers (PK\x03\x04) in the ZIP archive to read word/document.xml
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) break;

    const compressionMethod = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLength + extraLength;

    if (dataStart > buffer.length) break;
    const fileName = buffer.toString("utf8", nameStart, nameStart + fileNameLength);

    if (fileName === "word/document.xml") {
      // Handle data descriptor (bit 3) when compressedSize is 0
      let dataEnd = dataStart + compressedSize;
      if (compressedSize === 0) {
        const nextHeader = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart);
        dataEnd = nextHeader > dataStart ? nextHeader : buffer.length;
      }
      const compressed = buffer.subarray(dataStart, Math.min(dataEnd, buffer.length));
      const xmlBuffer =
        compressionMethod === 0
          ? compressed
          : compressionMethod === 8
            ? inflateRawSync(compressed)
            : null;
      if (!xmlBuffer) return "";

      const xml = xmlBuffer.toString("utf8");
      return decodeXmlEntities(
        xml
          .replace(/<\/w:p>/g, "\n")
          .replace(/<w:tab\/>/g, " ")
          .replace(/<[^>]+>/g, " "),
      )
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, maxExtractedTextChars);
    }

    if (compressedSize === 0) break;
    offset = dataStart + compressedSize;
  }
  return "";
}

function cleanString(value: unknown, maxLength = 200) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function cleanStringArray(value: unknown, maxItems = 25) {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const items: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const cleaned = entry.trim().slice(0, 80);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(cleaned);
    if (items.length >= maxItems) break;
  }
  return items;
}

function cleanExperienceUnit(value: unknown, max: number) {
  const num = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isFinite(num) || num < 0) return "";
  return String(Math.min(max, Math.floor(num)));
}

function normalizeParsedProfile(raw: unknown): ParsedResumeProfile {
  const record =
    typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const linkedin = cleanString(record.linkedinProfile, 300);
  const validLinkedin = /^https?:\/\/(www\.)?linkedin\.com\//i.test(linkedin) ? linkedin : "";

  return {
    fullName: cleanString(record.fullName, 120),
    phoneNumber: cleanString(record.phoneNumber, 40),
    linkedinProfile: validLinkedin,
    currentRole: cleanString(record.currentRole, 120),
    experienceYears: cleanExperienceUnit(record.experienceYears, 40),
    experienceMonths: cleanExperienceUnit(record.experienceMonths, 11),
    preferredLocations: cleanStringArray(record.preferredLocations, 10),
    skills: cleanStringArray(record.skills, 25),
    jobTitles: cleanString(record.jobTitles, 300),
    summary: cleanString(record.summary, 600),
  };
}

async function callGeminiResumeParser(
  apiKey: string,
  parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>,
  signal: AbortSignal,
) {
  const models = ["gemini-3.5-flash", "gemini-3.5-flash-lite"] as const;
  for (let index = 0; index < models.length; index += 1) {
    const model = models[index];
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
        cache: "no-store",
        signal,
      },
    );

    if (response.status !== 503 || index === models.length - 1) return response;
    await response.body?.cancel();
  }

  throw new Error("Gemini resume parser failed to find an available model.");
}

export async function POST(request: Request) {
  const auth = await getAuthenticatedSupabase();
  if (auth.status !== 200) {
    return Response.json({ error: auth.error }, { status: auth.status, headers: noStoreHeaders });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      { error: "GEMINI_API_KEY is not configured. Add it to .env.local to parse resumes." },
      { status: 503, headers: noStoreHeaders },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Invalid multipart form request." }, { status: 400, headers: noStoreHeaders });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Select a resume file to upload." }, { status: 400, headers: noStoreHeaders });
  }

  if (file.size === 0) {
    return Response.json({ error: "The uploaded resume file is empty." }, { status: 400, headers: noStoreHeaders });
  }

  if (file.size > maxResumeBytes) {
    return Response.json(
      { error: "Resume file is too large. Upload a file under 5 MB." },
      { status: 413, headers: noStoreHeaders },
    );
  }

  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");
  const isDocx =
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lowerName.endsWith(".docx");
  const isPlainText =
    file.type.startsWith("text/") ||
    lowerName.endsWith(".txt") ||
    lowerName.endsWith(".md") ||
    lowerName.endsWith(".csv");

  if (!isPdf && !isDocx && !isPlainText) {
    return Response.json(
      { error: "Unsupported file format. Please upload a PDF, DOCX, TXT, or Markdown resume." },
      { status: 400, headers: noStoreHeaders },
    );
  }

  const prompt = [
    "Extract the candidate's profile information from this resume and return a single JSON object.",
    "Only include facts explicitly present in the resume (do not invent names, companies, or contact details).",
    "Return these exact JSON keys:",
    "- fullName (string)",
    "- phoneNumber (string)",
    "- linkedinProfile (string, full https:// URL if present, else empty string)",
    "- currentRole (string, most recent or primary job title)",
    "- experienceYears (integer string like '4', or '' if unclear)",
    "- experienceMonths (integer string 0-11, or '' if unclear)",
    "- preferredLocations (array of up to 6 city/country or 'Remote' strings mentioned in the resume)",
    "- skills (array of up to 20 technical, product, or domain skills from the resume)",
    "- jobTitles (comma-separated string of 2-4 target/matching job titles based on the resume, e.g. 'Full Stack Developer, Senior Software Engineer')",
    "- summary (concise 1-2 sentence career summary)",
  ].join("\n");

  const buffer = Buffer.from(await file.arrayBuffer());
  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
    { text: prompt },
  ];

  if (isPdf) {
    parts.push({
      inlineData: {
        mimeType: "application/pdf",
        data: buffer.toString("base64"),
      },
    });
  } else if (isDocx) {
    const docxText = extractTextFromDocx(buffer);
    if (!docxText) {
      return Response.json(
        { error: "Could not read text from this DOCX file. Try saving it as PDF or TXT and uploading again." },
        { status: 422, headers: noStoreHeaders },
      );
    }
    parts.push({ text: `Resume content:\n${docxText}` });
  } else {
    const plainText = buffer.toString("utf8").trim().slice(0, maxExtractedTextChars);
    if (!plainText) {
      return Response.json({ error: "The text resume has no readable content." }, { status: 422, headers: noStoreHeaders });
    }
    parts.push({ text: `Resume content:\n${plainText}` });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  try {
    const response = await callGeminiResumeParser(apiKey, parts, controller.signal);
    if (!response.ok) {
      const errorMessage = await getGeminiErrorMessage(response, "Resume parsing");
      return Response.json({ error: errorMessage }, { status: 502, headers: noStoreHeaders });
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!rawText) {
      return Response.json(
        { error: "Gemini returned an empty response while parsing the resume." },
        { status: 502, headers: noStoreHeaders },
      );
    }

    const cleanedJson = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = normalizeParsedProfile(JSON.parse(cleanedJson));

    return Response.json(
      {
        fileName: file.name,
        profile: parsed,
      },
      { headers: noStoreHeaders },
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return Response.json(
        { error: "Resume parsing timed out. Try a smaller file or try again." },
        { status: 504, headers: noStoreHeaders },
      );
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Failed to parse resume." },
      { status: 500, headers: noStoreHeaders },
    );
  } finally {
    clearTimeout(timeout);
  }
}
