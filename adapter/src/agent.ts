import type { CodexControl } from "./codex";

export interface AgentRunner {
  run(request: string, callId: string): Promise<{ ok: boolean; text: string }>;
  control?(request: CodexControl, callId: string): Promise<{ ok: boolean; text: string }>;
  close?(): void;
}

export const agentTool = {
  type: "function", name: "run_codex_task",
  description: "Ask the real OpenAI Codex agent to use its configured tools, skills and connected plugins, within its configured sandbox and user approvals. The first request creates a saved Codex task for this call; later requests deliver new instructions to the selected task, even while it runs. Include exact targets and context. For an independent new job use codex_tasks start, not this tool. For status use codex_tasks status, not a new work request. Do not guess that image generation or messaging is unavailable: ask Codex to discover and use its actual tools. Configured access does not authorize unrelated actions or skip required confirmations. Never claim work without verified results.",
  parameters: {
    type: "object", properties: { request: { type: "string", description: "The caller's task, exact targets, relevant prior context and explicit approvals." } },
    required: ["request"], additionalProperties: false,
  },
} as const;

export function parseAgentRequest(raw: string): string {
  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)
    || Object.keys(value).length !== 1 || typeof value.request !== "string"
    || !value.request.trim() || value.request.length > 12_000) throw new Error("Invalid task arguments");
  return value.request.trim();
}
