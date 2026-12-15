import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export interface ByokConfig {
  apiKey?: string;
  baseURL?: string;
  model?: string;
}

export const DEFAULT_BYOK_BASE_URL = "https://integrate.api.nvidia.com/v1";
export const DEFAULT_BYOK_MODEL = "openai/gpt-oss-120b";

/**
 * Build the chat model for one request. The browser BYOK values win;
 * the server NIM_API_KEY env var is only a fallback for local dev.
 */
export function getChatModel(byok?: ByokConfig) {
  const apiKey = byok?.apiKey?.trim() || process.env.NIM_API_KEY;
  if (!apiKey) return null;

  const nim = createOpenAICompatible({
    name: "byok",
    apiKey,
    baseURL: byok?.baseURL?.trim() || DEFAULT_BYOK_BASE_URL,
  });

  return nim.chatModel(byok?.model?.trim() || DEFAULT_BYOK_MODEL);
}
