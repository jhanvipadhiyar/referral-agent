function readProviderMessage(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;

  const error = (value as Record<string, unknown>).error;
  if (typeof error !== "object" || error === null || Array.isArray(error)) return null;

  const message = (error as Record<string, unknown>).message;
  return typeof message === "string" && message.trim()
    ? message.trim().replace(/\s+/g, " ").slice(0, 400)
    : null;
}

export async function getGeminiErrorMessage(response: Response, operation: string) {
  const responseBody = await response.text();
  let providerMessage: string | null = null;

  try {
    providerMessage = readProviderMessage(JSON.parse(responseBody));
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }

  console.error("Gemini API request failed.", {
    operation,
    status: response.status,
    providerMessage,
  });

  const detail = providerMessage ? ` Details: ${providerMessage}` : "";
  if (response.status === 401 || response.status === 403) {
    return `Gemini rejected the API key or access. Check that the key is valid and Gemini API access is enabled.${detail}`;
  }
  if (response.status === 429) {
    return `Gemini API quota or rate limit was reached. Check the limits in Google AI Studio.${detail}`;
  }

  return `${operation} failed with Gemini API HTTP ${response.status}.${detail}`;
}
