import { getGeminiErrorMessage } from "./gemini-error";
import { requestGeminiInteraction } from "./gemini-request";

type GeminiTextPart = {
  type?: string;
  text?: string;
};

type GeminiInteractionStep = {
  type?: string;
  content?: GeminiTextPart[];
};

export type GeminiInteractionResponse = {
  status?: string;
  output_text?: string;
  steps?: GeminiInteractionStep[];
};

export function extractGeminiText(result: GeminiInteractionResponse): string {
  return (
    result.output_text ??
    result.steps
      ?.filter((step) => step.type === "model_output")
      .flatMap((step) => step.content ?? [])
      .filter(
        (part): part is GeminiTextPart & { type: "text"; text: string } =>
          part.type === "text" && typeof part.text === "string",
      )
      .map((part) => part.text)
      .join("") ??
    ""
  ).trim();
}

export function parseGeminiJson(output: string): unknown {
  const cleaned = output.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new SyntaxError("Gemini response did not contain valid JSON.");
  }
}

export async function runGeminiPrompt(
  prompt: string,
  operation: string,
  timeoutMs = 25_000,
): Promise<{ ok: true; text: string } | { ok: false; status: number; error: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: "GEMINI_API_KEY is missing. Add it to .env.local and restart the server.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await requestGeminiInteraction(apiKey, prompt, controller.signal);
    if (!response.ok) {
      const error = await getGeminiErrorMessage(response, operation);
      return { ok: false, status: response.status === 429 ? 429 : 502, error };
    }

    const result = (await response.json()) as GeminiInteractionResponse;
    const text = extractGeminiText(result);
    if (!text) {
      return { ok: false, status: 502, error: "Gemini responded, but no text output was returned." };
    }
    return { ok: true, text };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return { ok: false, status: 504, error: `${operation} timed out. Try again.` };
    }
    return {
      ok: false,
      status: 502,
      error:
        error instanceof SyntaxError
          ? "Gemini returned an invalid response. Try again."
          : "Unable to reach Gemini. Check your internet connection and try again.",
    };
  } finally {
    clearTimeout(timeout);
  }
}
