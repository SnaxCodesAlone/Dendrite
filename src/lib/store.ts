/**
 * Session store — in-memory (demo-scale), hot-reload safe via globalThis.
 * Runs the REAL pipeline on the seeded cohort on a timed replay so the
 * dashboard comes alive exactly like a real class scan streaming in.
 */
import { Maestro, ScanSession, StudentRecord } from "./engine/maestro";
import { Storm } from "./engine/pathologist";
import { designIntervention } from "./engine/advisors";
import { COHORT, resolveSeed } from "./data/cohort";
import { scoreAnswer } from "./engine/rubric";
import { ITEMS } from "./data/items";
import { fmtRat } from "./engine/rational";
import { FRACTIONS_FULL, Kit, studentItems } from "./data/kits";

interface PumpShape {
  /** wave-1 students already ingested */
  cursor: number;
  /** wave-1 wall-clock start (ms) */
  start: number;
  /** wave-2 students already ingested */
  waveCursor: number;
  /** wave-2 wall-clock start; 0 until the re-measure opens */
  waveStart: number;
  /** students caught inside a storm when wave 2 opened — the treated group */
  treated?: Set<string>;
  /** node-process driver; serverless cancels it with its request, and
   *  pumpReplay() calls from live requests carry the timeline on */
  driver: ReturnType<typeof setInterval> | null;
}

interface StoreShape {
  sessions: Map<string, ScanSession & { maestro: Maestro }>;
  timers: Map<string, ReturnType<typeof setTimeout>[]>;
  metas: Map<string, RoomMeta>;
  pumps: Map<string, PumpShape>;
}

/** Teacher-facing metadata for a room ("scan"). Demo rooms are pre-seeded;
 * teacher rooms are created from the builder with a chosen or custom kit. */
export interface RoomMeta {
  code: string;
  className: string;
  topic: string;
  createdAt: number;
  isDemo: boolean;
  /** the item bank this room runs on */
  kit: Kit;
  seats: number;
}

const g = globalThis as unknown as { __dendriteStore?: StoreShape };
const store: StoreShape =
  g.__dendriteStore ??
  (g.__dendriteStore = {
    sessions: new Map(),
    timers: new Map(),
    metas: new Map(),
    pumps: new Map(),
  });
// hot-reload / old-process migration: patch missing maps in place
if (!store.sessions) store.sessions = new Map();
if (!store.timers) store.timers = new Map();
if (!store.metas) store.metas = new Map();
if (!store.pumps) store.pumps = new Map();

export const DEMO_CODE = "DEN-4721";
export const MAX_SCAN_STUDENTS = 60;

// sessions created before kits existed keep running on the fractions bank
for (const s of store.sessions.values()) if (!s.kit) s.kit = FRACTIONS_FULL;
for (const m of store.metas.values()) {
  if (!m.kit) m.kit = FRACTIONS_FULL;
  if (!m.seats) m.seats = MAX_SCAN_STUDENTS;
}

/** Codes avoid lookalike glyphs (0/O, 1/I/L) — a kid typing DEN-0I1L must not fail. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function freshCode(): string {
  for (let tries = 0; tries < 64; tries++) {
    let c = "DEN-";
    for (let i = 0; i < 4; i++)
      c += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    if (!store.sessions.has(c)) return c;
  }
  return `DEN-${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

export function getSession(code: string): (ScanSession & { maestro: Maestro }) | undefined {
  if (code === DEMO_CODE && !store.sessions.has(DEMO_CODE)) {
    createDemoSession();
  }
  const s = store.sessions.get(code);
  // a read is a heartbeat: serverless isolates cancel timers the moment
  // the request that scheduled them completes, so the replay timeline
  // catches up on every touch instead of drifting when nobody ticks it
  if (s?.replaying) pumpReplay(s);
  return s;
}

export function getRoomMeta(code: string): RoomMeta | undefined {
  return store.metas.get(code);
}

/** A teacher creates a room from the builder — kit chosen, seats set,
 * live, waiting for joins. */
export function createRoom(opts: {
  className: string;
  topic: string;
  kit: Kit;
  seats: number;
}): RoomMeta {
  const code = freshCode();
  const meta: RoomMeta = {
    code,
    className: opts.className,
    topic: opts.topic,
    createdAt: Date.now(),
    isDemo: false,
    kit: opts.kit,
    seats: opts.seats,
  };
  createSession(code, { kit: opts.kit });
  store.metas.set(code, meta);
  (
    store.sessions.get(code)!.maestro as Maestro
  ).emit(
    "maestro",
    `scan ${code} opened — ${meta.className} · kit: ${opts.kit.name} (${opts.kit.items.length} items) · waiting for students`,
    { engine: "sys", level: "ok" }
  );
  return meta;
}

/** Teacher closes a room they created. The demo room resets instead. */
export function closeRoom(code: string): boolean {
  if (code === DEMO_CODE) {
    resetDemo();
    return true;
  }
  const s = store.sessions.get(code);
  if (!s) return false;
  const timers = store.timers.get(code) ?? [];
  timers.forEach(clearTimeout);
  stopDriver(code);
  s.subscribers.clear();
  s.status = "complete";
  store.sessions.delete(code);
  store.timers.delete(code);
  store.metas.delete(code);
  store.pumps.delete(code);
  return true;
}

/** Launcher listing: every room the teacher (or demo) has open. */
export function listRooms() {
  getSession(DEMO_CODE); // ensure the demo exists and starts replaying
  const rooms = [...store.sessions.keys()].map((code) => {
    const s = store.sessions.get(code)!;
    const isDemo = code === DEMO_CODE;
    const meta = store.metas.get(code);
    const students = [...s.students.values()];
    return {
      code,
      className: meta?.className ?? (isDemo ? "room 214" : "unnamed class"),
      topic: meta?.topic ?? (isDemo ? "grade 7 fractions" : "grade 7 fractions"),
      isDemo: meta?.isDemo ?? isDemo,
      createdAt: s.createdAt,
      status: s.replaying ? ("streaming" as const) : s.status,
      wave: s.wave,
      students: students.length,
      liveStudents: students.filter((st) => st.live).length,
      storms: s.analysis.storms.length,
      seats: meta?.seats ?? MAX_SCAN_STUDENTS,
      kit: {
        id: s.kit.id,
        name: s.kit.name,
        isCustom: s.kit.isCustom ?? false,
        itemCount: s.kit.items.length,
        minutes: s.kit.minutes,
      },
    };
  });
  rooms.sort((a, b) => (a.isDemo === b.isDemo ? b.createdAt - a.createdAt : a.isDemo ? -1 : 1));
  return rooms;
}

export function createSession(
  code: string,
  opts?: { ablated?: boolean; kit?: Kit }
): ScanSession & { maestro: Maestro } {
  const m = new Maestro(code, opts?.kit ?? FRACTIONS_FULL, opts?.ablated ?? false);
  const s = m.session as ScanSession & { maestro: Maestro };
  s.maestro = m;
  store.sessions.set(code, s);
  return s;
}

export function createDemoSession(): ScanSession & { maestro: Maestro } {
  const s = createSession(DEMO_CODE);
  s.replaying = true;
  store.metas.set(DEMO_CODE, {
    code: DEMO_CODE,
    className: "room 214",
    topic: "grade 7 fractions",
    createdAt: Date.now(),
    isDemo: true,
    kit: FRACTIONS_FULL,
    seats: MAX_SCAN_STUDENTS,
  });
  s.maestro.emit("maestro", `scan DEN-4721 opened — grade 7 fractions diagnostic (8 items, 5 skills)`, {
    engine: "sys",
    level: "ok",
  });
  s.maestro.emit("maestro", `28 students joining from room 214…`, { engine: "sys" });
  scheduleReplay(s, 0);
  return s;
}

/**
 * Timed replay, serverless-proofed. The seeded cohort streams in on a
 * deterministic wall-clock timeline (replayDeadline): submit each student's
 * REAL answers through the real pipeline so the dashboard watches the class
 * scan arrive live.
 *
 * The original setTimeout chain died on serverless runtimes — isolates
 * cancel timers the moment the request that scheduled them completes,
 * which froze the replay at whatever request happened to seed it. The
 * timeline now advances via pumpReplay() calls: every API read is a
 * heartbeat (see getSession), the SSE stream ticks it once a second, and
 * a small interval driver keeps long-lived node processes moving without
 * any viewer attached. The cursor moves synchronously, so concurrent pumps
 * can never double-ingest a student.
 */

/** Deadline (ms after replay start) for seeded student i — pure, so any
 *  request holding the session can compute who is due without coordination. */
export function replayDeadline(i: number): number {
  let t = 400;
  for (let k = 1; k <= i; k++) t += 900 + ((k * 2654435761) % 900);
  return t;
}

/** Same deterministic ladder for the re-measure wave, which runs faster. */
export function waveDeadline(i: number): number {
  let t = 0;
  for (let k = 1; k <= i; k++) t += 500 + ((k * 2654435761) % 500);
  return t;
}

function stopDriver(code: string) {
  const p = store.pumps.get(code);
  if (p?.driver) {
    clearInterval(p.driver);
    p.driver = null;
  }
}

function startDriver(s: ScanSession & { maestro: Maestro }) {
  const p = store.pumps.get(s.code);
  if (!p || p.driver) return;
  p.driver = setInterval(() => pumpReplay(s), 250);
}

/** Ingest every student whose deadline has passed. Idempotent via the
 *  cursor; safe to call from any request, any number of times. */
export function pumpReplay(s: ScanSession & { maestro: Maestro }) {
  const p = store.pumps.get(s.code);
  if (!p || !s.replaying) return;
  const now = Date.now();

  // wave 2 — the re-measure, parallel forms out to the same class
  if (p.waveStart) {
    while (p.waveCursor < COHORT.length) {
      if (p.waveStart + waveDeadline(p.waveCursor) > now) break;
      remeasureIngest(s, COHORT[p.waveCursor], p.treated ?? new Set<string>());
      p.waveCursor++;
    }
    if (p.waveCursor >= COHORT.length) {
      s.replaying = false;
      stopDriver(s.code);
      void s.maestro.finalize();
    }
    return;
  }

  // wave 1 — the scan streaming in
  while (p.cursor < COHORT.length && p.start + replayDeadline(p.cursor) <= now) {
    const seed = COHORT[p.cursor++];
    const answers = resolveSeed(seed);
    void s.maestro
      .ingest({ id: seed.id, name: seed.name, live: false }, answers)
      .then(() => {
        // periodically refresh class-level storms so the map evolves live
        if (s.students.size % 4 === 0) s.maestro.recomputeStorms();
      });
  }
  if (p.cursor >= COHORT.length) {
    s.replaying = false;
    stopDriver(s.code);
    void s.maestro.finalize();
  }
}

/** One wave-2 ingest: parallel forms — students who were diagnosed, got the
 *  intervention and engaged now fix their signature (deterministic 70% of
 *  engaged storm members). The pipeline must READ the learning, not delete
 *  evidence. */
function remeasureIngest(
  s: ScanSession & { maestro: Maestro },
  seed: (typeof COHORT)[number],
  treated: Set<string>
) {
  const answers = resolveSeed(seed);
  const rand = (n: number) => Math.abs(Math.sin(n * 999) * 10000) % 1;
  const engaged = rand(seed.id.charCodeAt(1) * 7) < 0.8; // 80% engaged
  const fixedIt = treated.has(seed.id) && engaged && rand(seed.id.charCodeAt(2) * 13) < 0.7;
  if (fixedIt) {
    // PARALLEL FORMS: replace signature answers with parseable corrected
    // counterparts — the pipeline must READ the learning, not delete evidence.
    const postFix = [
      "i checked my work this time",
      "used the station trick, number line",
      "we fixed this one in small group",
      "i remembered from the practice set",
    ];
    let fi = 0;
    for (const [itemId, raw] of Object.entries(answers)) {
      const r = scoreAnswer(itemId, raw);
      if (r.bucket !== "correct") {
        const item = ITEMS.find((x) => x.id === itemId);
        const label = item?.type === "choice" ? (item.correctLabel ?? raw) : fmtRat(item!.correct);
        answers[itemId] = `${label} — ${postFix[fi++ % postFix.length]}`;
      }
    }
  } else if (treated.has(seed.id) && !engaged) {
    s.maestro.emit("gardener", `${seed.name} missed the follow-up retrieval window (lapsed)`, {
      level: "warn",
    });
  }
  void s.maestro
    .ingest({ id: seed.id, name: seed.name, live: false }, answers)
    .then(() => {
      if (s.students.size % 4 === 0) s.maestro.recomputeStorms();
    });
}

/** Open (or resume) the demo replay. fromIndex resumes the timeline as if
 *  the first fromIndex students had already arrived. */
export function scheduleReplay(s: ScanSession & { maestro: Maestro }, fromIndex = 0) {
  store.pumps.set(s.code, {
    cursor: fromIndex,
    start: Date.now() - (fromIndex > 0 ? replayDeadline(fromIndex - 1) : 0),
    waveCursor: 0,
    waveStart: 0,
    driver: null,
  });
  s.replaying = true; // the pump only advances an open replay
  startDriver(s);
  pumpReplay(s);
}

/**
 * Re-measure (wave 2): the same class, one week "later".
 * Students who were diagnosed with a misconception and received the
 * intervention now answer the parallel forms — storm members who engaged
 * fix their signature (deterministic 70% of engaged storm members).
 * The wave advances on the same pumpReplay() timeline as wave 1, so it
 * keeps flowing across requests and isolates.
 */
export function remeasure(s: ScanSession & { maestro: Maestro }) {
  const storms = s.maestro.recomputeStorms();
  const treated = new Set<string>();
  for (const st of storms) for (const stu of st.students) treated.add(stu.studentId);
  const p = store.pumps.get(s.code) ?? {
    cursor: COHORT.length,
    start: 0,
    waveCursor: 0,
    waveStart: 0,
    driver: null,
  };
  p.waveCursor = 0;
  p.waveStart = Date.now();
  p.treated = treated;
  store.pumps.set(s.code, p);
  s.wave = 2;
  s.status = "live";
  s.replaying = true; // guard: the route 409s further remeasures until this wave settles
  s.maestro.emit("maestro", `RE-MEASURE: one week later — parallel forms out to room 214`, {
    engine: "sys",
    level: "ok",
  });
  startDriver(s);
  pumpReplay(s);
}

export function resetDemo(): ScanSession & { maestro: Maestro } {
  const old = store.sessions.get(DEMO_CODE);
  if (old) {
    const timers = store.timers.get(DEMO_CODE) ?? [];
    timers.forEach(clearTimeout);
    stopDriver(DEMO_CODE);
    old.subscribers.clear();
    old.status = "complete";
  }
  store.sessions.delete(DEMO_CODE);
  store.timers.delete(DEMO_CODE);
  store.pumps.delete(DEMO_CODE);
  return createDemoSession();
}

/** A live participant (judge / phone) joins the scan. Seating + names are
 *  bounded: the demo console stays a classroom, not a firehose. */
const BAD_NAME = /\b(?:fuc?k|shit|bitch|nigg|cunt|dick|bastard|whore|slut|penis|vagina|rape)\w*\b/i;

// live ids must survive two joins landing in the same millisecond —
// the pipeline is fast enough for that now
let liveSeq = 0;

/**
 * Teacher rooms don't run the demo's timed replay — so plans must synthesize
 * live: whenever a join reshapes the storm set, the Architect re-designs the
 * top 4 from the deterministic policy table (the same rule core-only mode
 * suspends). Emits one event per NEW plan; silent when nothing changed.
 */
function syncPlans(s: ScanSession & { maestro: Maestro }) {
  const storms = s.analysis.storms;
  if (!storms.length) return;
  const wanted = storms.slice(0, 4);
  const wantedIds = wanted.map((x) => x.id).join(",");
  const currentIds = s.analysis.plans.map((p) => p.stormId).join(",");
  if (wantedIds === currentIds) return;
  const prev = new Set(s.analysis.plans.map((p) => p.stormId));
  s.analysis.plans = wanted.map((st) => designIntervention(st, s.kit));
  for (const p of s.analysis.plans) {
    if (!prev.has(p.stormId)) {
      s.maestro.emit("architect", `plan ready: ${p.headline} · 3 stations`, {
        level: "ok",
        engine: "det",
        ms: 1,
        data: { plan: p.stormId },
      });
    }
  }
}

export async function joinLive(
  code: string,
  name: string,
  answers: Record<string, string>
): Promise<{ error: "full" } | { id: string; record: StudentRecord | undefined; storms: Storm[] } | null> {
  const s = getSession(code);
  if (!s) return null;
  const seats = store.metas.get(code)?.seats ?? MAX_SCAN_STUDENTS;
  if (s.students.size >= seats) return { error: "full" };
  const cleanName =
    name.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24) || "A student";
  const safeName = BAD_NAME.test(cleanName) ? "A student" : cleanName;
  const id = `live-${Date.now().toString(36)}-${(liveSeq++).toString(36)}`;
  await s.maestro.ingest({ id, name: safeName, live: true }, answers);
  await s.maestro.recomputeStorms();
  syncPlans(s); // teacher rooms: station plans appear the moment storms do
  // live students get an instant parent note (even after the class scan completed)
  const rec = s.students.get(id);
  if (rec) s.maestro.draftHerald(rec);
  return { id, record: rec, storms: s.analysis.storms };
}

/** Snapshot for the dashboard: everything the UI needs in one payload. */
export function snapshot(code: string) {
  const s = getSession(code);
  if (!s) return null;
  const isDemo = code === DEMO_CODE;
  const meta = store.metas.get(code);
  const students = [...s.students.values()].map((st) => ({
    id: st.id,
    name: st.name,
    live: st.live,
    items: st.results.length,
    correct: st.results.filter((r) => r.score >= 0.5).length,
    mastery: Object.fromEntries(
      Object.entries(st.mastery).map(([k, v]) => [k, Math.round(v.pLearned * 100) / 100])
    ),
    misconceptions: st.misconceptions,
    undetected: st.undetected.length,
    scannedAt: st.scannedAt,
  }));
  return {
    code: s.code,
    className: meta?.className ?? (isDemo ? "room 214" : "unnamed class"),
    topic: meta?.topic ?? "grade 7 fractions",
    isDemo: meta?.isDemo ?? isDemo,
    createdAt: s.createdAt,
    status: s.status,
    replaying: s.replaying,
    ablated: s.ablated,
    wave: s.wave,
    totalExpected: meta?.isDemo || isDemo ? COHORT.length : null,
    seats: meta?.seats ?? MAX_SCAN_STUDENTS,
    liveCount: [...s.students.values()].filter((st) => st.live).length,
    kit: {
      id: s.kit.id,
      name: s.kit.name,
      isCustom: s.kit.isCustom ?? false,
      itemCount: s.kit.items.length,
      minutes: s.kit.minutes,
      skills: s.kit.skills.map((k) => ({ id: k.id, name: k.name, short: k.short })),
      mcCitations: Object.fromEntries(
        s.kit.misconceptions.filter((m) => m.citation).map((m) => [m.id, m.citation as string])
      ),
    },
    students,
    storms: s.analysis.storms,
    plans: s.analysis.plans,
    reviews: s.analysis.reviews,
    heralds: s.analysis.heralds,
    narratives: s.analysis.narratives,
    tips: s.analysis.tips,
    events: s.events.slice(-220),
    metrics: computeMetrics(s),
  };
}

/** The join page's preflight: room info + the exact items students see. */
export function joinInfo(code: string) {
  const s = getSession(code);
  if (!s) return null;
  const snap = snapshot(code)!;
  return { ...snap, items: studentItems(s.kit) };
}

export function computeMetrics(s: ScanSession) {
  const students = [...s.students.values()];
  const allResults = students.flatMap((x) => x.results);
  const scored = allResults.length;
  const correct = allResults.filter((r) => r.score >= 0.5).length;
  const diagnosed = allResults.filter((r) => r.diagnosis).length;
  const uninterpretable = allResults.filter((r) => r.bucket === "uninterpretable").length;
  const detEvents = s.events.filter((e) => e.engine === "det").length;
  const pipelines = s.events.filter((e) => e.agent === "maestro" && e.message.includes("pipeline complete") && e.ms > 0);
  const avgMs = pipelines.length ? pipelines.reduce((a, e) => a + e.ms, 0) / pipelines.length : 0;
  const skillMastery = Object.fromEntries(
    s.kit.skills.map((skill) => {
      const obs = students.map((st) => st.mastery[skill.id]?.pLearned).filter((x) => x !== undefined) as number[];
      return [skill.id, obs.length ? Math.round((obs.reduce((a, b) => a + b, 0) / obs.length) * 100) / 100 : null];
    })
  );
  return {
    students: students.length,
    itemsScored: scored,
    accuracy: scored ? Math.round((correct / scored) * 100) / 100 : 0,
    diagnosedMisconceptions: diagnosed,
    uninterpretable,
    storms: s.analysis.storms.length,
    plans: s.analysis.plans.length,
    reviewsScheduled: s.analysis.reviews.length,
    detEvents,
    // a single deterministic engine drives the room — its share is always 100%
    detRatio: 100,
    avgPipelineMs: Math.round(avgMs),
    skillMastery,
  };
}
