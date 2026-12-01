import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { CLAUDE_MODEL, getAnthropic } from "@/lib/ai/claude";
import { buildSystemPrompt, buildUserMessage, type PromptProfile } from "@/lib/ai/prompts";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  FREE_DAILY_LIMIT,
  MAX_INPUT_CHARS,
  MIN_INPUT_CHARS,
  PRO_DAILY_LIMIT,
  type ApiError,
  type ApiErrorCode,
  type GenerateRequest,
  type GenerateStreamEvent,
  type GenerationMode,
  type TargetLength,
} from "@/types/api";

const MODES: GenerationMode[] = ["upwork", "cover_letter", "cold_email"];
const LENGTHS: TargetLength[] = ["short", "medium", "long"];

class RefusedError extends Error {}

function apiError(code: ApiErrorCode, message: string, status: number) {
  return NextResponse.json<ApiError>({ error: { code, message } }, { status });
}

function cleanText(value: unknown, max: number) {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text ? text.slice(0, max) : undefined;
}

export async function POST(request: NextRequest) {
  // 1. Who is asking?
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return apiError("unauthorized", "Please log in again.", 401);
  const userId = user.id;

  // 2. Validate the request.
  let body: Partial<GenerateRequest>;
  try {
    body = await request.json();
  } catch {
    return apiError("invalid_input", "Invalid request.", 400);
  }

  const mode = body.mode;
  if (!mode || !MODES.includes(mode)) {
    return apiError("invalid_input", "Pick what you want to write.", 400);
  }

  const inputText = typeof body.inputText === "string" ? body.inputText.trim() : "";
  if (inputText.length < MIN_INPUT_CHARS) {
    return apiError("invalid_input", "Paste the full job post or company details first.", 400);
  }
  if (inputText.length > MAX_INPUT_CHARS) {
    return apiError("invalid_input", "That text is too long. Paste just the job description.", 400);
  }

  const requestedLength = body.extras?.targetLength;
  const extras: NonNullable<GenerateRequest["extras"]> = {
    clientName: cleanText(body.extras?.clientName, 100),
    companyName: cleanText(body.extras?.companyName, 100),
    targetLength:
      requestedLength && LENGTHS.includes(requestedLength) ? requestedLength : "medium",
    instructions: cleanText(body.extras?.instructions, 500),
  };

  // 3. Load the profile Claude writes from.
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, headline, skills, years_experience, portfolio_links, bio, tone, plan, onboarded")
    .eq("id", userId)
    .single();

  if (!profile?.onboarded) {
    return apiError("invalid_input", "Finish setting up your profile first.", 400);
  }

  // Regenerate only from the user's own generation (RLS makes others invisible).
  let regenerateOf: string | null = null;
  if (typeof body.regenerateOf === "string") {
    const { data: original } = await supabase
      .from("generations")
      .select("id")
      .eq("id", body.regenerateOf)
      .maybeSingle();
    regenerateOf = original?.id ?? null;
  }

  // 4. Use one generation from today's allowance (atomic, server-only).
  const admin = createAdminClient();
  const dailyLimit = profile.plan === "pro" ? PRO_DAILY_LIMIT : FREE_DAILY_LIMIT;
  const { data: used, error: quotaError } = await admin.rpc("consume_quota", {
    p_user_id: userId,
    p_limit: dailyLimit,
  });

  if (quotaError) {
    console.error("consume_quota failed", quotaError);
    return apiError("generation_failed", "Something went wrong. Please try again.", 500);
  }
  if (used === null) {
    return apiError(
      "quota_exceeded",
      profile.plan === "pro"
        ? "You've reached today's limit. It resets at midnight UTC."
        : `You've used your ${FREE_DAILY_LIMIT} free generations for today. They reset at midnight UTC.`,
      429
    );
  }

  // 5. Save the generation row before writing starts.
  const { data: generation, error: insertError } = await admin
    .from("generations")
    .insert({
      user_id: userId,
      mode,
      input_text: inputText,
      extras,
      regenerate_of: regenerateOf,
      model: CLAUDE_MODEL,
    })
    .select("id")
    .single();

  if (insertError || !generation) {
    console.error("generation insert failed", insertError);
    await admin.rpc("refund_quota", { p_user_id: userId });
    return apiError("generation_failed", "Something went wrong. Please try again.", 500);
  }

  const generationId: string = generation.id;
  const remaining = Math.max(dailyLimit - Number(used), 0);

  // 6. Stream Claude's answer to the browser, one JSON event per line.
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let output = "";
      const send = (event: GenerateStreamEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          // The browser has gone (tab closed or Stop pressed); keep going so we still save.
        }
      };

      send({ type: "start", generationId, remaining });

      try {
        const claudeStream = getAnthropic().beta.messages.stream(
          {
            model: CLAUDE_MODEL,
            max_tokens: 8000,
            // If a safety check declines, Anthropic retries on a fallback model automatically.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            // Short writing tasks don't need deep thinking: faster and cheaper.
            output_config: { effort: "low" },
            system: [
              {
                type: "text",
                text: buildSystemPrompt(mode),
                cache_control: { type: "ephemeral" },
              },
            ],
            messages: [
              {
                role: "user",
                content: buildUserMessage(
                  mode,
                  profile as PromptProfile,
                  { mode, inputText, extras },
                  regenerateOf !== null
                ),
              },
            ],
          },
          { signal: abort.signal }
        );

        claudeStream.on("text", (delta) => {
          output += delta;
          send({ type: "text", text: delta });
        });

        const final = await claudeStream.finalMessage();

        if (final.stop_reason === "refusal" && !output.trim()) {
          throw new RefusedError();
        }

        await admin
          .from("generations")
          .update({
            output_text: output,
            status: "completed",
            model: final.model,
            input_tokens: final.usage.input_tokens,
            output_tokens: final.usage.output_tokens,
          })
          .eq("id", generationId);

        send({ type: "done", truncated: final.stop_reason === "max_tokens" });
      } catch (err) {
        const hasOutput = output.trim().length > 0;

        // Save whatever was written; give the generation back if nothing was.
        await admin
          .from("generations")
          .update({ output_text: output, status: hasOutput ? "completed" : "failed" })
          .eq("id", generationId);
        if (!hasOutput) {
          await admin.rpc("refund_quota", { p_user_id: userId });
        }

        if (!abort.signal.aborted) {
          console.error("Generation failed", err);
          let message = "Something went wrong while writing. Please try again.";
          if (err instanceof RefusedError) {
            message = "We couldn't write this one. Try pasting a different or fuller job post.";
          } else if (err instanceof Anthropic.RateLimitError) {
            message = "Hookline is busy right now. Please try again in a minute.";
          }
          send({ type: "error", message, refunded: !hasOutput });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
    cancel() {
      abort.abort(); // browser disconnected: stop Claude so we stop paying for tokens
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}