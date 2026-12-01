// Shared API types for Hookline. Frontend and backend both build against this file.
// Change it only through a pull request that both sides review.

export type GenerationMode = "upwork" | "cover_letter" | "cold_email";
export type Plan = "free" | "pro";
export type Tone = "professional" | "friendly" | "confident" | "concise";
export type TargetLength = "short" | "medium" | "long";

export const FREE_DAILY_LIMIT = 3;
export const PRO_DAILY_LIMIT = 50;
export const MAX_INPUT_CHARS = 15_000;
export const MIN_INPUT_CHARS = 30;

// ---- Profile: GET /api/profile, PUT /api/profile ----
export interface Profile {
  fullName: string;
  headline: string;
  skills: string[];
  yearsExperience: number | null;
  portfolioLinks: string[];
  bio: string;
  tone: Tone;
}

// ---- Generate: POST /api/generate ----
export interface GenerateRequest {
  mode: GenerationMode;
  inputText: string; // the pasted job post or company info, MIN_INPUT_CHARS..MAX_INPUT_CHARS
  extras?: {
    clientName?: string; // Upwork client or cold-email recipient
    companyName?: string; // cover letter: company or hiring manager
    targetLength?: TargetLength;
    instructions?: string; // e.g. "mention I can start Monday"
  };
  regenerateOf?: string; // id of the generation being regenerated
}

// Success: 200 with Content-Type application/x-ndjson.
// The body is a stream of JSON events, one per line, in this order:
//   start → text (many) → done      or      start → text (some) → error
export type GenerateStreamEvent =
  | { type: "start"; generationId: string; remaining: number }
  | { type: "text"; text: string }
  | { type: "done"; truncated: boolean }
  | { type: "error"; message: string; refunded: boolean };

// ---- History: GET /api/history?mode=&cursor=, GET /api/history/:id, DELETE /api/history/:id ----
export interface GenerationSummary {
  id: string;
  mode: GenerationMode;
  preview: string; // first ~120 characters of the output
  createdAt: string; // ISO date
}

export interface Generation extends GenerationSummary {
  inputText: string;
  extras: GenerateRequest["extras"] | null;
  outputText: string;
}

export interface HistoryResponse {
  items: GenerationSummary[];
  nextCursor: string | null;
}

// ---- Usage: GET /api/usage ----
export interface UsageResponse {
  plan: Plan;
  usedToday: number;
  dailyLimit: number;
  remaining: number;
  resetsAt: string; // ISO date, next midnight UTC
}

// ---- Errors: every endpoint returns this shape on failure (non-200) ----
export type ApiErrorCode =
  | "unauthorized"
  | "quota_exceeded"
  | "invalid_input"
  | "generation_failed"
  | "not_found";

export interface ApiError {
  error: { code: ApiErrorCode; message: string };
}