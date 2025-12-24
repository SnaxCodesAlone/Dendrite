/**
 * augment — provider dispatch. One call, two providers: the key is read from
 * the local store and the request goes browser → provider directly (this
 * app's server never sees it). The key rides a request header only — never
 * the URL, never a log line, never an error message: errors describe the
 * situation, not the key.
 */
import { getAugmentConfig, type AugmentProvider } from "./keys";

export interface AugmentPrompt {
  system?: string;
  user: string;
}

export interface AugmentResult {
  text: string;
  provider: string;
  model: string;
}

export type AugmentErrorKind = "auth" | "quota" | "network" | "server" | "parse";

/** situation-level messages — deliberately never echo the key or payload */
const DEFAULT_MESSAGE: Record<AugmentErrorKind, string> = {
  auth: "The key was rejected — check it and try again",
  quota: "Provider rate limit / quota reached",
  network: "Couldn't reach the provider — check the connection and try again",
  server: "The provider hit an error — try again in a moment",
  parse: "The provider replied without readable text — try again",
};

export class AugmentError extends Error {
  readonly kind: AugmentErrorKind;
  constructor(kind: AugmentErrorKind, message: string = DEFAULT_MESSAGE[kind]) {
    super(message);
    this.name = "AugmentError";
    this.kind = kind;
  }
}

/** provider defaults — the panel's placeholders mirror these */
const DEFAULT_MODEL: Record<AugmentProvider, string> = {
  gemini: "gemini-2.0-flash",
  openai: "gpt-4o-mini",
};

const TIMEOUT_MS = 12000;

/** map an HTTP status to the error kind teachers can act on */
function httpError(status: number): AugmentError {
  if (status === 401 || status === 403) return new AugmentError("auth");
  if (status === 429) return new AugmentError("quota");
  return new AugmentError("server");
}

/* ---- minimal response shapes (only the fields we read) ---- */
interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}
interface OpenAIResponse {
  choices?: { message?: { content?: string | null } }[];
}

async function callGemini(
  prompt: AugmentPrompt,
  apiKey: string,
  model: string,
  signal: AbortSignal
): Promise<AugmentResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;
  const body = {
    systemInstruction: prompt.system ? { parts: [{ text: prompt.system }] } : undefined,
    contents: [{ role: "user", parts: [{ text: prompt.user }] }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
  };
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw httpError(res.status);
  let data: GeminiResponse;
  try {
    data = (await res.json()) as GeminiResponse;
  } catch {
    throw new AugmentError("parse");
  }
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("")
    .trim();
  if (!text) throw new AugmentError("parse");
  return { text, provider: "gemini", model };
}

async function callOpenAI(
  prompt: AugmentPrompt,
  apiKey: string,
  model: string,
  signal: AbortSignal
): Promise<AugmentResult> {
  const messages: { role: string; content: string }[] = [];
  if (prompt.system) messages.push({ role: "system", content: prompt.system });
  messages.push({ role: "user", content: prompt.user });
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 700 }),
    signal,
  });
  if (!res.ok) throw httpError(res.status);
  let data: OpenAIResponse;
  try {
    data = (await res.json()) as OpenAIResponse;
  } catch {
    throw new AugmentError("parse");
  }
  const text = (data.choices?.[0]?.message?.content ?? "").trim();
  if (!text) throw new AugmentError("parse");
  return { text, provider: "openai", model };
}

/**
 * one completion through whichever provider is configured. throws
 * AugmentError — auth when no key is stored. the caller's signal and the
 * timeout combine into one abort controller.
 */
export async function augmentComplete(
  prompt: AugmentPrompt,
  opts?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<AugmentResult> {
  const cfg = getAugmentConfig();
  if (!cfg) throw new AugmentError("auth", "no key configured — the deterministic engine runs without one");
  const model = cfg.model?.trim() || DEFAULT_MODEL[cfg.provider];
  const timeoutMs = opts?.timeoutMs ?? TIMEOUT_MS;

  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort();
  if (opts?.signal) {
    if (opts.signal.aborted) controller.abort();
    else opts.signal.addEventListener("abort", onCallerAbort);
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return cfg.provider === "gemini"
      ? await callGemini(prompt, cfg.apiKey, model, controller.signal)
      : await callOpenAI(prompt, cfg.apiKey, model, controller.signal);
  } catch (err) {
    if (err instanceof AugmentError) throw err;
    const name = err instanceof Error ? err.name : "";
    if (name === "AbortError") {
      throw new AugmentError(
        "network",
        timedOut ? "the provider didn't respond in time — try again" : DEFAULT_MESSAGE.network
      );
    }
    if (err instanceof TypeError) throw new AugmentError("network");
    throw new AugmentError("server");
  } finally {
    clearTimeout(timer);
    opts?.signal?.removeEventListener("abort", onCallerAbort);
  }
}
