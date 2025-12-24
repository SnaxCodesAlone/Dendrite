/**
 * augment — the optional byo-key layer. Keys store roundtrip + format hints
 * + ssr guard, provider dispatch against a stubbed fetch, error mapping,
 * and prompt-builder guarantees (evidence present, numbers present, no
 * shaming, length sanity). Self-contained: localStorage is an in-memory
 * object and window is a stubbed event target — no jsdom needed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAugmentConfig,
  getAugmentConfig,
  looksLikeKey,
  onAugmentChange,
  saveAugmentConfig,
} from "@/lib/augment/keys";
import { AugmentError, augmentComplete } from "@/lib/augment/call";
import { classSummaryPrompt, stormReadPrompt } from "@/lib/augment/prompts";
import {
  allStormReads,
  augmentClassSummary,
  augmentStormRead,
  cacheStormRead,
  getCachedStormRead,
  stormReadSig,
} from "@/lib/augment/reads";
import type { Snap, SnapPlan, SnapStorm } from "@/lib/types/console";

/* ---- the whole browser surface the augment layer touches ---- */
const mem = new Map<string, string>();
const localStorageStub: Storage = {
  getItem: (k) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k, v) => void mem.set(k, String(v)),
  removeItem: (k) => void mem.delete(k),
  clear: () => void mem.clear(),
  key: (i) => Array.from(mem.keys())[i] ?? null,
  get length() {
    return mem.size;
  },
};
const windowStub = Object.assign(new EventTarget(), { localStorage: localStorageStub });

beforeEach(() => {
  mem.clear();
  vi.stubGlobal("window", windowStub);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/* ---- fixtures ---- */
const GEMINI_KEY = "AIzaSyA-very-deliberately-fake-key-1234567890";
const OPENAI_KEY = "sk-proj-very-deliberately-fake-key-1234567890abcd";
const STORE_KEY = "dendrite.augment.v1";

const QUOTES = [
  { studentId: "s1", name: "Maya Chen", quote: "3/7 — i added the tops and the bottoms" },
  { studentId: "s2", name: "Leo Park", quote: "4/10 — added both numbers straight across" },
];

function mkStorm(id = "st-1"): SnapStorm {
  return {
    id,
    skill: "add",
    misconceptionId: "mediant",
    misconceptionName: "whole-number adding",
    students: QUOTES.map((q) => ({ ...q })),
    size: QUOTES.length,
    severity: 0.72,
    confidence: 0.85,
    evidenceQuote: QUOTES[0].quote,
  };
}

function mkPlan(): SnapPlan {
  return {
    stormId: "st-1",
    skill: "add",
    misconceptionId: "mediant",
    headline: "Rebuild the unit before combining",
    strategy: "Fraction bars first, then name the unit out loud before every combine.",
    citation: "Behr et al., 1992",
    stations: [],
    students: QUOTES.map((q) => q.name),
  };
}

function mkSnap(over: Partial<Snap> = {}): Snap {
  return {
    code: "DEN-TEST",
    className: "5th period math",
    topic: "fractions",
    isDemo: false,
    createdAt: 0,
    status: "complete",
    replaying: false,
    ablated: false,
    wave: 1,
    totalExpected: null,
    seats: 30,
    liveCount: 4,
    kit: {
      id: "fractions-full",
      name: "Fractions Full",
      isCustom: false,
      itemCount: 8,
      minutes: 10,
      skills: [
        { id: "add", name: "adding fractions", short: "add" },
        { id: "cmp", name: "comparing fractions", short: "cmp" },
      ],
    },
    students: [],
    storms: [],
    plans: [],
    reviews: [],
    heralds: [],
    narratives: {},
    tips: {},
    events: [],
    metrics: {
      students: 4,
      itemsScored: 32,
      accuracy: 0.62,
      diagnosedMisconceptions: 2,
      uninterpretable: 0,
      storms: 1,
      plans: 1,
      reviewsScheduled: 0,
      detEvents: 40,
      detRatio: 1,
      avgPipelineMs: 5,
      skillMastery: { add: 0.55, cmp: 0.3, mul: null },
    },
    ...over,
  };
}

/* ---- fetch stubs ---- */
type FetchCall = { url: string; init: RequestInit };
let calls: FetchCall[];

const json = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), { status });

/** a fetch that always answers with the given handler */
function stubFetch(handler: () => Response): void {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const call = { url: String(input), init: init ?? ({} as RequestInit) };
      calls.push(call);
      return Promise.resolve(handler());
    })
  );
}

/** a fetch that hangs until aborted — like a provider that never answers */
function stubHangingFetch(): void {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_input: unknown, init?: { signal?: AbortSignal }) =>
        new Promise<Response>((_resolve, reject) => {
          const bail = () => {
            const e = new Error("The operation was aborted");
            e.name = "AbortError";
            reject(e);
          };
          if (init?.signal?.aborted) bail();
          else init?.signal?.addEventListener("abort", bail);
        })
    )
  );
}

/* ════════════════════ the key/config store ════════════════════ */

describe("augment config store", () => {
  it("roundtrips a saved config", () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    expect(getAugmentConfig()).toEqual({
      provider: "gemini",
      apiKey: GEMINI_KEY,
      model: undefined,
    });
  });

  it("roundtrips a custom model and sanitizes on save (trims, drops empty model)", () => {
    saveAugmentConfig({ provider: "openai", apiKey: `  ${OPENAI_KEY}  `, model: "   " });
    expect(getAugmentConfig()).toEqual({
      provider: "openai",
      apiKey: OPENAI_KEY,
      model: undefined,
    });
    saveAugmentConfig({ provider: "openai", apiKey: OPENAI_KEY, model: " gpt-4o " });
    expect(getAugmentConfig()?.model).toBe("gpt-4o");
  });

  it("treats corrupt or wrong-shape payloads as no config", () => {
    localStorageStub.setItem(STORE_KEY, "{not json");
    expect(getAugmentConfig()).toBeNull();
    localStorageStub.setItem(STORE_KEY, JSON.stringify({ provider: "claude", apiKey: "x" }));
    expect(getAugmentConfig()).toBeNull();
    localStorageStub.setItem(STORE_KEY, JSON.stringify({ provider: "gemini" }));
    expect(getAugmentConfig()).toBeNull();
    localStorageStub.setItem(
      STORE_KEY,
      JSON.stringify({ provider: "gemini", apiKey: "   " })
    );
    expect(getAugmentConfig()).toBeNull();
  });

  it("clear removes a saved key", () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    expect(getAugmentConfig()).not.toBeNull();
    clearAugmentConfig();
    expect(getAugmentConfig()).toBeNull();
  });

  it("fires change events on save and clear; the unlisten stops them", () => {
    const spy = vi.fn();
    const un = onAugmentChange(spy);
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    expect(spy).toHaveBeenCalledTimes(1);
    clearAugmentConfig();
    expect(spy).toHaveBeenCalledTimes(2);
    un();
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("storage events from other tabs flip subscribers (own key only)", () => {
    const spy = vi.fn();
    onAugmentChange(spy);
    const mine = new Event("storage");
    Object.defineProperty(mine, "key", { value: STORE_KEY });
    windowStub.dispatchEvent(mine);
    expect(spy).toHaveBeenCalledTimes(1);
    const other = new Event("storage");
    Object.defineProperty(other, "key", { value: "someone-elses-key" });
    windowStub.dispatchEvent(other);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("looksLikeKey — soft format hints for both providers", () => {
    expect(looksLikeKey("gemini", GEMINI_KEY)).toBe(true);
    expect(looksLikeKey("gemini", "AIza")).toBe(false); // too short
    expect(looksLikeKey("gemini", OPENAI_KEY)).toBe(false); // wrong family
    expect(looksLikeKey("openai", OPENAI_KEY)).toBe(true);
    expect(looksLikeKey("openai", "sk-short")).toBe(false); // too short
    expect(looksLikeKey("gemini", `  ${GEMINI_KEY}  `)).toBe(true); // trims first
  });

  it("ssr guard — no window: reads null, writes no-op, unlisten works", () => {
    vi.unstubAllGlobals(); // goodbye, window
    expect(getAugmentConfig()).toBeNull();
    expect(() =>
      saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY })
    ).not.toThrow();
    expect(getAugmentConfig()).toBeNull();
    const un = onAugmentChange(() => {});
    expect(typeof un).toBe("function");
    expect(() => un()).not.toThrow();
    expect(() => clearAugmentConfig()).not.toThrow();
  });
});

/* ════════════════════ provider dispatch ════════════════════ */

describe("augmentComplete — provider dispatch (stubbed fetch)", () => {
  it("gemini: posts to generateContent, key in a header and never the url", async () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    stubFetch(() =>
      json({ candidates: [{ content: { parts: [{ text: "one " }, { text: "two" }] } }] })
    );
    const res = await augmentComplete({ system: "be plain", user: "explain this" });
    expect(res).toEqual({
      text: "one two",
      provider: "gemini",
      model: "gemini-2.0-flash",
    });
    expect(calls[0].url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
    );
    expect(calls[0].url).not.toContain(GEMINI_KEY); // the key never rides the url
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe(GEMINI_KEY);
    const body = JSON.parse(calls[0].init.body as string);
    expect(body.systemInstruction).toEqual({ parts: [{ text: "be plain" }] });
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: "explain this" }] }]);
    expect(body.generationConfig).toEqual({ temperature: 0.4, maxOutputTokens: 700 });
  });

  it("gemini: a custom model reaches the url encoded, and no system means no systemInstruction", async () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY, model: "gemini 1.5" });
    stubFetch(() => json({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }));
    const res = await augmentComplete({ user: "hi" });
    expect(res.model).toBe("gemini 1.5");
    expect(calls[0].url).toContain(encodeURIComponent("gemini 1.5"));
    expect(JSON.parse(calls[0].init.body as string).systemInstruction).toBeUndefined();
  });

  it("openai: posts to chat completions with bearer auth and a system message", async () => {
    saveAugmentConfig({ provider: "openai", apiKey: OPENAI_KEY });
    stubFetch(() => json({ choices: [{ message: { content: "an ok read" } }] }));
    const res = await augmentComplete({ system: "be plain", user: "explain this" });
    expect(res).toEqual({ text: "an ok read", provider: "openai", model: "gpt-4o-mini" });
    expect(calls[0].url).toBe("https://api.openai.com/v1/chat/completions");
    expect(calls[0].url).not.toContain(OPENAI_KEY);
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Bearer ${OPENAI_KEY}`);
    const body = JSON.parse(calls[0].init.body as string);
    expect(body.model).toBe("gpt-4o-mini");
    expect(body.messages).toEqual([
      { role: "system", content: "be plain" },
      { role: "user", content: "explain this" },
    ]);
    expect(body.temperature).toBe(0.4);
    expect(body.max_tokens).toBe(700);
  });

  it("no key configured → auth before any wire call", async () => {
    stubFetch(() => new Response("{}"));
    const err = (await augmentComplete({ user: "hi" }).catch((e) => e)) as AugmentError;
    expect(err).toBeInstanceOf(AugmentError);
    expect(err.kind).toBe("auth");
    expect(err.message).toContain("no key configured");
    expect(calls).toHaveLength(0);
  });

  it("401 and 403 → auth, 429 → quota, 500 → server — and the key never leaks into a message", async () => {
    saveAugmentConfig({ provider: "openai", apiKey: OPENAI_KEY });
    for (const [status, kind] of [
      [401, "auth"],
      [403, "auth"],
      [429, "quota"],
      [500, "server"],
    ] as const) {
      stubFetch(() => new Response("denied", { status }));
      const err = (await augmentComplete({ user: "hi" }).catch((e) => e)) as AugmentError;
      expect(err, `status ${status}`).toBeInstanceOf(AugmentError);
      expect(err.kind).toBe(kind);
      expect(err.message).not.toContain(OPENAI_KEY);
    }
    stubFetch(() => new Response("denied", { status: 401 }));
    const err = (await augmentComplete({ user: "hi" }).catch((e) => e)) as AugmentError;
    expect(err.message).toBe("The key was rejected — check it and try again");
    stubFetch(() => new Response("slow down", { status: 429 }));
    const quota = (await augmentComplete({ user: "hi" }).catch((e) => e)) as AugmentError;
    expect(quota.message).toBe("Provider rate limit / quota reached");
  });

  it("network failure (fetch TypeError) → network", async () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    stubFetch(() => {
      throw new TypeError("fetch failed");
    });
    const err = (await augmentComplete({ user: "hi" }).catch((e) => e)) as AugmentError;
    expect(err).toBeInstanceOf(AugmentError);
    expect(err.kind).toBe("network");
  });

  it("missing text → parse (empty parts, blank content, malformed json)", async () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    stubFetch(() => json({ candidates: [{ content: { parts: [] } }] }));
    const a = (await augmentComplete({ user: "hi" }).catch((e) => e)) as AugmentError;
    expect(a.kind).toBe("parse");

    saveAugmentConfig({ provider: "openai", apiKey: OPENAI_KEY });
    stubFetch(() => json({ choices: [{ message: { content: "   " } }] }));
    const b = (await augmentComplete({ user: "hi" }).catch((e) => e)) as AugmentError;
    expect(b.kind).toBe("parse");

    stubFetch(() => new Response("<html>not json</html>", { status: 200 }));
    const c = (await augmentComplete({ user: "hi" }).catch((e) => e)) as AugmentError;
    expect(c.kind).toBe("parse");
  });

  it("timeout (12s default) → network, deterministic via fake timers", async () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    stubHangingFetch();
    vi.useFakeTimers();
    const pending = augmentComplete({ user: "hello" }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(12000);
    const err = (await pending) as AugmentError;
    expect(err).toBeInstanceOf(AugmentError);
    expect(err.kind).toBe("network");
    expect(err.message).toContain("didn't respond in time");
  });

  it("an already-aborted caller signal → network without a wire answer", async () => {
    saveAugmentConfig({ provider: "openai", apiKey: OPENAI_KEY });
    stubHangingFetch();
    const ac = new AbortController();
    ac.abort();
    const err = (await augmentComplete(
      { user: "hi" },
      { signal: ac.signal }
    ).catch((e) => e)) as AugmentError;
    expect(err.kind).toBe("network");
  });
});

/* ════════════════════ prompt builders ════════════════════ */

describe("prompt builders", () => {
  it("storm brief carries the evidence: quotes, names, numbers, plan, room", () => {
    const { system, user } = stormReadPrompt(mkStorm(), mkPlan(), mkSnap());
    expect(system).toBeTruthy();
    expect(user).toContain("whole-number adding");
    expect(user).toContain("adding fractions");
    expect(user).toContain("5th period math");
    for (const q of QUOTES) {
      expect(user).toContain(q.quote); // the students' exact words
      expect(user).toContain(q.name);
    }
    expect(user).toContain("severe");
    expect(user).toContain("(0.72)");
    expect(user).toContain("85%");
    expect(user).toContain("Rebuild the unit before combining");
    expect(user).toContain("Behr et al., 1992");
    expect(user).toContain("3-5 sentences");
    // length sanity: rich enough for a real read, small enough to stay cheap
    expect(user.length).toBeGreaterThan(300);
    expect(user.length).toBeLessThan(4000);
  });

  it("storm brief without a plan says so instead of inventing one", () => {
    const { user } = stormReadPrompt(mkStorm(), null, mkSnap());
    expect(user).toContain("none yet");
    expect(user).not.toContain("Rebuild the unit");
  });

  it("class brief: stats, every storm, per-skill mastery, sentence budget", () => {
    const snap = mkSnap({ storms: [mkStorm("st-a"), mkStorm("st-b")] });
    const { system, user } = classSummaryPrompt(snap);
    expect(system).toBeTruthy();
    expect(user).toContain("62%"); // accuracy
    expect(user).toContain("adding fractions: 55%");
    expect(user).toContain("comparing fractions: 30%");
    expect(user).toContain("mul: no data yet"); // a skill with no data yet
    expect(user).toContain("whole-number adding"); // every storm by name
    expect(user).toContain("(0.72)");
    expect(user).toContain("85%");
    expect(user).toContain("4-6 sentence");
    expect(user.length).toBeLessThan(4000);
  });

  it("class brief flags core-only mode when the layer is ablated", () => {
    expect(classSummaryPrompt(mkSnap({ ablated: true })).user).toContain("ablated");
    expect(classSummaryPrompt(mkSnap({ ablated: false })).user).not.toContain("ablated");
  });

  it("neither prompt ever shames or ranks students", () => {
    const snap = mkSnap({ storms: [mkStorm()], ablated: true });
    const storm = stormReadPrompt(snap.storms[0], null, snap);
    const cls = classSummaryPrompt(snap);
    for (const text of [storm.system, storm.user, cls.system, cls.user]) {
      expect(text).not.toMatch(
        /failing|hopeless|lazy|bad at math|weak student|can't do|worst|stupid/i
      );
    }
  });
});

/* ════════════════════ read orchestration ════════════════════ */

describe("read orchestration + cache", () => {
  it("storm reads are cache-first: one wire call, the same read back", async () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    stubFetch(() =>
      json({ candidates: [{ content: { parts: [{ text: "a warm, concrete read." }] } }] })
    );
    const storm = mkStorm("st-cache");
    const snap = mkSnap();
    const first = await augmentStormRead(storm, null, snap);
    expect(calls).toHaveLength(1);
    const second = await augmentStormRead(storm, null, snap);
    expect(calls).toHaveLength(1); // served from cache — no second wire call
    expect(second).toEqual(first);
  });

  it("a changed storm shape invalidates the cached read; cache helpers enforce the sig", async () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    stubFetch(() => json({ candidates: [{ content: { parts: [{ text: "read" }] } }] }));
    const storm = mkStorm("st-sig");
    await augmentStormRead(storm, null, mkSnap());
    await augmentStormRead({ ...storm, severity: 0.9 }, null, mkSnap()); // shape moved
    expect(calls).toHaveLength(2);

    cacheStormRead("st-x", "sig-a", { provider: "gemini", model: "m", text: "t" });
    expect(getCachedStormRead("st-x", "sig-a")?.text).toBe("t");
    expect(getCachedStormRead("st-x", "sig-b")).toBeNull(); // sig must match
    expect(allStormReads()["st-x"]?.text).toBe("t");
    expect(stormReadSig(mkStorm("any"))).toBe("2:0.72:0.85");
  });

  it("augment errors pass straight through — nothing cached on failure", async () => {
    saveAugmentConfig({ provider: "openai", apiKey: OPENAI_KEY });
    stubFetch(() => new Response("denied", { status: 401 }));
    const storm = mkStorm("st-err");
    await expect(augmentStormRead(storm, null, mkSnap())).rejects.toMatchObject({
      kind: "auth",
    });
    expect(getCachedStormRead("st-err", stormReadSig(storm))).toBeNull();
  });

  it("the class summary is always fresh — never cached", async () => {
    saveAugmentConfig({ provider: "gemini", apiKey: GEMINI_KEY });
    stubFetch(() =>
      json({ candidates: [{ content: { parts: [{ text: "executive read" }] } }] })
    );
    await augmentClassSummary(mkSnap());
    await augmentClassSummary(mkSnap());
    expect(calls).toHaveLength(2);
  });
});
