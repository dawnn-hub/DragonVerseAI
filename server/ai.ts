import OpenAI from "openai";

let client: OpenAI | undefined;

// Keep non-AI routes and NPC fallback logic available without credentials.
export function getOpenAI() {
  return client ??= new OpenAI({
    apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
    baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  });
}
