import { getGeminiErrorMessage } from "@/lib/gemini-error";
import { requestGeminiInteraction } from "@/lib/gemini-request";

type GeminiTextPart = {
  type?: string;
  text?: string;
};

type GeminiInteractionStep = {
  type?: string;
  content?: GeminiTextPart[];
};

type GeminiInteractionResponse = {
  status?: string;
  output_text?: string;
  steps?: GeminiInteractionStep[];
};

export async function POST() {
  if (process.env.NODE_ENV !== "development") {
    return Response.json(
      { error: "Gemini connection testing is available only in local development." },
      { status: 403 },
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "GEMINI_API_KEY is missing. Add it to your local .env.local file and restart the dev server." },
      { status: 503 },
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const response = await requestGeminiInteraction(
      apiKey,
      "Reply with exactly: Gemini connection successful.",
      controller.signal,
    );

    if (!response.ok) {
      const error = await getGeminiErrorMessage(response, "Gemini connection check");
      return Response.json({ error }, { status: response.status === 429 ? 429 : 502 });
    }

    const result = (await response.json()) as GeminiInteractionResponse;
    const outputText =
      result.output_text ??
      result.steps
        ?.filter((step) => step.type === "model_output")
        .flatMap((step) => step.content ?? [])
        .filter(
          (part): part is GeminiTextPart & { type: "text"; text: string } =>
            part.type === "text" && typeof part.text === "string",
        )
        .map((part) => part.text)
        .join("")
        .trim();

    if (!outputText) {
      return Response.json(
        { error: "Gemini responded, but no text output was returned." },
        { status: 502 },
      );
    }

    return Response.json({ message: "Gemini is connected and responded successfully." });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return Response.json({ error: "Gemini connection check timed out. Try again." }, { status: 504 });
    }
    return Response.json(
      { error: "Unable to reach Gemini. Check your internet connection and try again." },
      { status: 502 },
    );
  } finally {
    clearTimeout(timeout);
  }
}
