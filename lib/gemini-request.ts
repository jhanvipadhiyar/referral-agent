const interactionsUrl = "https://generativelanguage.googleapis.com/v1beta/interactions";

async function requestInteraction(
  model: string,
  apiKey: string,
  input: string,
  signal: AbortSignal,
) {
  return fetch(interactionsUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({ model, input, store: false }),
    cache: "no-store",
    signal,
  });
}

export async function requestGeminiInteraction(apiKey: string, input: string, signal: AbortSignal) {
  const models = [
    "gemini-3.5-flash-lite",
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.1-flash-lite",
  ] as const;

  for (let index = 0; index < models.length; index += 1) {
    const model = models[index];
    const response = await requestInteraction(model, apiKey, input, signal);
    if (response.status !== 503 || index === models.length - 1) return response;

    await response.body?.cancel();
    console.warn(`Gemini ${model} returned HTTP 503; trying ${models[index + 1]}.`);
  }

  throw new Error("Gemini model fallback list is empty.");
}
