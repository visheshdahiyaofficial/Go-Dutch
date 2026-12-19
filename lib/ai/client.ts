import Anthropic from "@anthropic-ai/sdk";

export const AI_MODEL = process.env.AI_MODEL ?? "claude-haiku-5-5";

export function aiMode(): "live" | "mock" {
  if (process.env.AI_MODE === "mock") return "mock";
  return process.env.ANTHROPIC_API_KEY ? "live" : "mock";
}

let client: Anthropic | null = null;
export function anthropic() {
  if (!client) client = new Anthropic({ maxRetries: 1, timeout: 45_000 });
  return client;
}
