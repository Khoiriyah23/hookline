"use client";

import { useRef, useState } from "react";
import {
  MAX_INPUT_CHARS,
  MIN_INPUT_CHARS,
  type ApiError,
  type GenerateRequest,
  type GenerateStreamEvent,
  type GenerationMode,
  type Plan,
  type TargetLength,
} from "@/types/api";

const MODES: {
  value: GenerationMode;
  label: string;
  description: string;
  placeholder: string;
  nameLabel: string;
}[] = [
  {
    value: "upwork",
    label: "Upwork proposal",
    description: "Win the job from the first two lines.",
    placeholder: "Paste the full Upwork job post here…",
    nameLabel: "Client name (optional)",
  },
  {
    value: "cover_letter",
    label: "Cover letter",
    description: "For LinkedIn, Indeed and company job pages.",
    placeholder: "Paste the job description here…",
    nameLabel: "Company or hiring manager (optional)",
  },
  {
    value: "cold_email",
    label: "Cold email",
    description: "Reach out to a company or person directly.",
    placeholder:
      "Paste what you know about the company or person, and what you'd like to offer them…",
    nameLabel: "Recipient name or company (optional)",
  },
];

const LENGTH_OPTIONS: { value: TargetLength; label: string }[] = [
  { value: "short", label: "Short" },
  { value: "medium", label: "Medium" },
  { value: "long", label: "Long" },
];

type Status = "idle" | "streaming" | "done" | "error";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:focus:border-zinc-300";
const labelClass = "text-sm font-medium text-zinc-700 dark:text-zinc-300";
const secondaryButton =
  "rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800";

export function Generator({
  initialRemaining,
  dailyLimit,
  plan,
}: {
  initialRemaining: number;
  dailyLimit: number;
  plan: Plan;
}) {
  const [mode, setMode] = useState<GenerationMode>("upwork");
  const [inputText, setInputText] = useState("");
  const [name, setName] = useState("");
  const [length, setLength] = useState<TargetLength>("medium");
  const [instructions, setInstructions] = useState("");

  const [output, setOutput] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [quotaReached, setQuotaReached] = useState(initialRemaining <= 0);
  const [remaining, setRemaining] = useState(initialRemaining);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const current = MODES.find((m) => m.value === mode)!;
  const isStreaming = status === "streaming";
  const trimmedLength = inputText.trim().length;
  const canGenerate =
    !isStreaming && !quotaReached && trimmedLength >= MIN_INPUT_CHARS && trimmedLength <= MAX_INPUT_CHARS;

  async function generate(regenerateOf?: string) {
    if (isStreaming) return;

    setError(null);
    setCopied(false);
    setTruncated(false);
    setOutput("");
    setStatus("streaming");

    const controller = new AbortController();
    abortRef.current = controller;
    let received = "";

    const body: GenerateRequest = {
      mode,
      inputText,
      extras: {
        clientName: mode === "cover_letter" ? undefined : name || undefined,
        companyName: mode === "cover_letter" ? name || undefined : undefined,
        targetLength: length,
        instructions: instructions || undefined,
      },
      regenerateOf,
    };

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (res.status === 401) {
        window.location.href = "/login?next=/generate";
        return;
      }
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as ApiError | null;
        if (data?.error.code === "quota_exceeded") {
          setQuotaReached(true);
          setRemaining(0);
        }
        throw new Error(data?.error.message ?? "Something went wrong. Please try again.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as GenerateStreamEvent;

          if (event.type === "start") {
            setGenerationId(event.generationId);
            setRemaining(event.remaining);
            if (event.remaining <= 0) setQuotaReached(true);
          } else if (event.type === "text") {
            received += event.text;
            setOutput(received);
          } else if (event.type === "done") {
            setTruncated(event.truncated);
          } else if (event.type === "error") {
            if (event.refunded) {
              setRemaining((r) => r + 1);
              setQuotaReached(false);
            }
            throw new Error(event.message);
          }
        }
      }

      setStatus("done");
    } catch (err) {
      if (controller.signal.aborted) {
        setStatus(received ? "done" : "idle");
        return;
      }
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setStatus("error");
    } finally {
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function copy() {
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const wordCount = output.trim() ? output.trim().split(/\s+/).length : 0;

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {/* Left: what to write */}
      <section className="space-y-6">
        <fieldset className="space-y-2">
          <legend className={labelClass}>What do you want to write?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                disabled={isStreaming}
                onClick={() => setMode(m.value)}
                aria-pressed={mode === m.value}
                className={`rounded-lg border p-3 text-left transition disabled:opacity-60 ${
                  mode === m.value
                    ? "border-zinc-900 bg-zinc-50 dark:border-zinc-300 dark:bg-zinc-900"
                    : "border-zinc-300 hover:border-zinc-500 dark:border-zinc-700"
                }`}
              >
                <span className="block text-sm font-medium text-zinc-900 dark:text-zinc-50">
                  {m.label}
                </span>
                <span className="mt-0.5 block text-xs text-zinc-500">{m.description}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block space-y-1">
          <span className={labelClass}>Job post</span>
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={isStreaming}
            rows={12}
            maxLength={MAX_INPUT_CHARS}
            placeholder={current.placeholder}
            className={inputClass}
          />
          <span className="flex justify-between text-xs text-zinc-500">
            <span>
              {trimmedLength > 0 && trimmedLength < MIN_INPUT_CHARS
                ? "Paste a bit more so Hookline understands the job."
                : " "}
            </span>
            <span>
              {inputText.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()}
            </span>
          </span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className={labelClass}>{current.nameLabel}</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isStreaming}
              maxLength={100}
              className={inputClass}
            />
          </label>
          <label className="block space-y-1">
            <span className={labelClass}>Length</span>
            <select
              value={length}
              onChange={(e) => setLength(e.target.value as TargetLength)}
              disabled={isStreaming}
              className={inputClass}
            >
              {LENGTH_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className={labelClass}>Anything else? (optional)</span>
          <input
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            disabled={isStreaming}
            maxLength={500}
            placeholder="e.g. Mention I can start this week"
            className={inputClass}
          />
        </label>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => generate()}
            disabled={!canGenerate}
            className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {isStreaming ? "Writing…" : `Write my ${current.label.toLowerCase()}`}
          </button>
          <p className="text-center text-xs text-zinc-500">
            {plan === "pro"
              ? `${remaining} of ${dailyLimit} generations left today`
              : `${remaining} of ${dailyLimit} free generations left today`}
          </p>
        </div>

        {quotaReached && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <p className="font-medium">You&apos;ve used today&apos;s free generations</p>
            <p className="mt-0.5">
              They reset at midnight UTC. Hookline Pro, with up to {50} a day, is coming soon.
            </p>
          </div>
        )}
      </section>

      {/* Right: the result */}
      <section className="flex min-h-[28rem] flex-col rounded-2xl border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
            {isStreaming ? "Writing…" : output ? "Your draft" : "Your draft will appear here"}
          </span>
          <div className="flex gap-2">
            {isStreaming ? (
              <button type="button" onClick={stop} className={secondaryButton}>
                Stop
              </button>
            ) : (
              output && (
                <>
                  <button
                    type="button"
                    onClick={() => generationId && generate(generationId)}
                    disabled={!canGenerate || !generationId}
                    className={secondaryButton}
                  >
                    Regenerate
                  </button>
                  <button type="button" onClick={copy} className={secondaryButton}>
                    {copied ? "Copied ✓" : "Copy"}
                  </button>
                </>
              )
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {error ? (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
            >
              {error}
            </p>
          ) : output ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
              {output}
              {isStreaming && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-zinc-400 align-middle" />}
            </p>
          ) : isStreaming ? (
            <p className="text-sm text-zinc-500">Reading the job post and your profile…</p>
          ) : (
            <p className="text-sm text-zinc-500">
              Pick a type, paste the job post, and Hookline writes a first draft in your voice.
            </p>
          )}
        </div>

        {output && !isStreaming && (
          <div className="border-t border-zinc-200 px-4 py-2 text-xs text-zinc-500 dark:border-zinc-800">
            {wordCount} words
            {truncated && " · This draft was cut short. Try Regenerate or a shorter length."}
          </div>
        )}
      </section>
    </div>
  );
}