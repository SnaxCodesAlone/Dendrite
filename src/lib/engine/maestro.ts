/**
 * Maestro — the orchestrator.
 *
 * A typed event bus + pipeline runner. Every agent action becomes a
 * structured EngineEvent streamed to the teacher's console. Maestro routes,
 * times, enforces contracts, and emits — the entire pipeline is deterministic,
 * rule-based code.
 */
import { RubricResult, scoreAnswer } from "./rubric";
import {
  MasteryState,
  bktUpdate,
  initialMastery,
  masteryBand,
  SKILL_BKT,
} from "./bkt";
import {
  Storm,
  StudentDiagnosis,
  detectStorms,
} from "./pathologist";
import {
  HeraldDraft,
  InterventionPlan,
  ReviewTask,
  designIntervention,
  heraldTemplate,
  scheduleReview,
} from "./advisors";
import { Misconception } from "../data/taxonomy";
import { FRACTIONS_FULL, Kit, kitMcById } from "../data/kits";
import { Skill } from "../data/items";

export type EventLevel = "info" | "ok" | "warn" | "error";
export type EventEngine = "sys" | "det";

export interface EngineEvent {
  seq: number;
  ts: number;
  agent: string; // agent id: scribe | tracer | ... | maestro
  level: EventLevel;
  engine: EventEngine;
  ms: number;
  message: string;
  /** structured payload for UI panels */
  data?: unknown;
}

export interface StudentRecord {
  id: string;
  name: string;
  live: boolean; // true = joined via phone (judge/participant)
  answers: Record<string, string>;
  results: RubricResult[];
  mastery: Record<string, MasteryState>;
  misconceptions: Record<string, number>;
  undetected: string[];
  scannedAt: number;
}

/** Class-level analysis. CORE-ONLY MODE (session.ablated) suppresses
 * storms, plans, narratives, and tips — raw per-student scores keep flowing. */
export interface SessionAnalysis {
  storms: Storm[];
  plans: InterventionPlan[];
  reviews: ReviewTask[];
  heralds: HeraldDraft[];
  narratives: Record<string, string>;
  tips: Record<string, string>;
}

export interface ScanSession {
  code: string;
  createdAt: number;
  /** CORE-ONLY MODE: when true the class-level diagnostic layer (storms,
   * plans, narratives, tips) is suppressed — raw per-student scores only. */
  ablated: boolean;
  status: "live" | "complete";
  replaying: boolean;
  students: Map<string, StudentRecord>;
  events: EngineEvent[];
  subscribers: Set<(e: EngineEvent) => void>;
  analysis: SessionAnalysis;
  wave: number; // 1 = initial scan, 2 = re-measure
  /** the item bank this room runs on (curated or teacher-built) */
  kit: Kit;
}

/** Architect's standing coaching tip — fixed by the policy table, zero prose generation. */
const COACHING_TIP =
  "Run the diagnostic item as a 'predict before you compute' warm-up first — students argue their intuition out loud before the reveal.";

export class Maestro {
  session: ScanSession;
  private seq = 0;
  private MC: Record<string, Misconception>;
  private skills: Skill[];

  constructor(code: string, kit: Kit = FRACTIONS_FULL, ablated = false) {
    this.MC = kitMcById(kit);
    this.skills = kit.skills;
    this.session = {
      code,
      createdAt: Date.now(),
      ablated,
      status: "live",
      replaying: false,
      students: new Map(),
      events: [],
      subscribers: new Set(),
      analysis: {
        storms: [],
        plans: [],
        reviews: [],
        heralds: [],
        narratives: {},
        tips: {},
      },
      wave: 1,
      kit,
    };
  }

  emit(
    agent: string,
    message: string,
    opts: { level?: EventLevel; engine?: EventEngine; ms?: number; data?: unknown } = {}
  ) {
    const e: EngineEvent = {
      seq: ++this.seq,
      ts: Date.now(),
      agent,
      level: opts.level ?? "info",
      engine: opts.engine ?? "det",
      ms: opts.ms ?? 0,
      message,
      data: opts.data,
    };
    this.session.events.push(e);
    // keep memory bounded
    if (this.session.events.length > 4000) this.session.events.splice(0, 1000);
    for (const sub of this.session.subscribers) {
      try {
        sub(e);
      } catch {
        /* subscriber went away */
      }
    }
  }

  /** Run the full pipeline for one student submission. */
  async ingest(student: { id: string; name: string; live: boolean }, answers: Record<string, string>) {
    const t0 = Date.now();
    const entries = Object.entries(answers).filter(([, v]) => v && v.trim().length);
    this.emit("maestro", `${student.live ? "live" : "seed"} student ${student.name} → pipeline (wave ${this.session.wave})`, {
      engine: "sys",
      level: "info",
      data: { student: student.id, items: entries.length },
    });

    // --- 1. SCRIBE: parse ------------------------------------------------
    const t1 = Date.now();
    const results: RubricResult[] = [];
    for (const [itemId, raw] of entries) {
      const r = scoreAnswer(itemId, raw, this.session.kit);
      results.push(r);
    }
    this.emit("scribe", `parsed ${results.length} answers · ${results.filter((r) => r.parsed.value).length} exact rationals · ${results.filter((r) => r.bucket === "uninterpretable").length} uninterpretable`, {
      engine: "det",
      ms: Date.now() - t1,
      data: { student: student.id },
    });
    for (const r of results) {
      if (r.bucket === "uninterpretable") {
        this.emit("scribe", `could not read an answer for ${student.name}: "${r.quote}" → needs teacher eyes`, {
          level: "warn",
          ms: 2,
          data: { itemId: r.itemId },
        });
      }
    }

    // --- 2. TRACER: BKT updates ------------------------------------------
    const t2 = Date.now();
    const mastery: Record<string, MasteryState> = {};
    for (const skill of this.skills) mastery[skill.id] = initialMastery(skill.id);
    const prev = this.session.students.get(student.id);
    if (prev) for (const [k, v] of Object.entries(prev.mastery)) mastery[k] = { ...v };
    const updates: string[] = [];
    for (const r of results) {
      const before = mastery[r.skill].pLearned;
      mastery[r.skill] = bktUpdate(mastery[r.skill], r.score, SKILL_BKT[r.skill]);
      const after = mastery[r.skill].pLearned;
      if (Math.abs(after - before) > 0.005) {
        updates.push(
          `${r.skill} ${before.toFixed(2)}→${after.toFixed(2)} (${masteryBand(after)})`
        );
      }
    }
    this.emit("tracer", `BKT update ${student.name}: ${updates.length ? updates.slice(0, 3).join(" · ") : "no material change"}`, {
      ms: Date.now() - t2,
      data: { student: student.id, mastery },
    });

    // --- 3. PATHOLOGIST: signatures ----------------------------------------
    const t3 = Date.now();
    const misconceptions: Record<string, number> = {};
    const undetected: string[] = [];
    for (const r of results) {
      if (r.bucket === "correct") continue;
      if (r.diagnosis) {
        misconceptions[r.diagnosis.misconceptionId] =
          (misconceptions[r.diagnosis.misconceptionId] ?? 0) + 1;
        const mc = this.MC[r.diagnosis.misconceptionId];
        this.emit("pathologist", `signature ${mc?.name} × ${student.name} (conf ${(r.diagnosis.confidence * 100) | 0}%) — "${r.quote}"`, {
          level: "warn",
          ms: Date.now() - t3,
          data: { itemId: r.itemId, student: student.id, mc: r.diagnosis.misconceptionId },
        });
      } else if (r.bucket === "undetected-error") {
        undetected.push(r.itemId);
      }
    }
    if (undetected.length) {
      this.emit("pathologist", `${undetected.length} wrong answer(s) from ${student.name} matched NO known signature → unclustered, flagged for teacher`, {
        level: "warn",
        ms: 1,
        data: { student: student.id, items: undetected },
      });
    }

    // --- 4. store + CARTOGRAPHER ------------------------------------------
    const rec: StudentRecord = {
      id: student.id,
      name: student.name,
      live: student.live,
      answers,
      results,
      mastery,
      misconceptions,
      undetected,
      scannedAt: Date.now(),
    };
    this.session.students.set(student.id, rec);
    this.emit("cartographer", `knowledge map updated — ${this.session.students.size} students, ${Math.round(Object.values(mastery).filter((m) => m.observations > 0).length)} skills observed for ${student.name}`, {
      ms: 1,
      data: { student: student.id },
    });

    // --- 5. GARDENER: schedule follow-ups for missed skills ----------------
    const t5 = Date.now();
    const newReviews: ReviewTask[] = [];
    const seenSkills = new Set<string>();
    for (const r of results) {
      if (r.score < 1 && !seenSkills.has(r.skill)) {
        seenSkills.add(r.skill);
        const item = r.itemId;
        newReviews.push(
          scheduleReview(
            student.id,
            student.name,
            r.skill,
            r.score,
            `2-min retrieval: redo ${r.itemId === item ? "the diagnostic item" : item} variant (${r.skill.split("-")[0]})`,
            r.diagnosis?.misconceptionId
          )
        );
      }
    }
    // keep the freshest review per (student, skill)
    for (const nr of newReviews) {
      this.session.analysis.reviews = this.session.analysis.reviews.filter(
        (x) => !(x.studentId === nr.studentId && x.skill === nr.skill)
      );
      this.session.analysis.reviews.push(nr);
    }
    if (newReviews.length) {
      this.emit("gardener", `FSRS scheduled ${newReviews.length} retrieval check${newReviews.length > 1 ? "s" : ""} for ${student.name} (next due in ${Math.min(...newReviews.map((r) => r.dueInDays))}d)`, {
        ms: Date.now() - t5,
        data: { student: student.id },
      });
    }

    this.emit("maestro", `pipeline complete for ${student.name} in ${Date.now() - t0}ms engine time`, {
      engine: "sys",
      level: "ok",
      ms: Date.now() - t0,
    });
    return rec;
  }

  /** Draft the gated parent note for one student (used at finalize AND for live joins). */
  draftHerald(rec: StudentRecord) {
    const diag: StudentDiagnosis = {
      studentId: rec.id,
      name: rec.name,
      results: rec.results,
      misconceptions: rec.misconceptions,
      undetected: rec.undetected,
      mastery: Object.fromEntries(
        Object.entries(rec.mastery).map(([k, v]) => [k, { p: v.pLearned, band: masteryBand(v.pLearned) }])
      ),
    };
    const draft = heraldTemplate(diag, "parent", this.session.kit);
    this.session.analysis.heralds = this.session.analysis.heralds.filter(
      (h) => h.studentName !== rec.name
    );
    this.session.analysis.heralds.push(draft);
    this.emit("herald", `parent note drafted for ${rec.name} (template · FK ${draft.gradeLevel || "ok"} · gate ${draft.passed ? "PASSED" : "FAILED"})`, {
      engine: "det",
      level: "ok",
      data: { student: rec.id },
    });
    return draft;
  }

  /** Recompute class-level storms (cheap: n<=40). Core-only mode: none. */
  recomputeStorms(): Storm[] {
    if (this.session.ablated) {
      this.session.analysis.storms = [];
      return this.session.analysis.storms;
    }
    const diags: StudentDiagnosis[] = [...this.session.students.values()].map((s) => ({
      studentId: s.id,
      name: s.name,
      results: s.results,
      misconceptions: s.misconceptions,
      undetected: s.undetected,
      mastery: Object.fromEntries(
        Object.entries(s.mastery).map(([k, v]) => [k, { p: v.pLearned, band: masteryBand(v.pLearned) }])
      ),
    }));
    const storms = detectStorms(diags, this.MC);
    this.session.analysis.storms = storms;
    return storms;
  }

  /**
   * CORE-ONLY MODE switch. Engaged: the class-level diagnostic layer is
   * suppressed — no storms, no intervention plans, no narratives or tips;
   * raw per-student scores keep streaming. Disengaged: the whole layer
   * re-materializes instantly from the evidence the pipeline kept collecting.
   */
  setAblated(on: boolean) {
    this.session.ablated = on;
    if (on) {
      this.session.analysis.storms = [];
      this.session.analysis.plans = [];
      this.session.analysis.narratives = {};
      this.session.analysis.tips = {};
      this.emit(
        "maestro",
        "CORE-ONLY MODE engaged — diagnostic layer down: raw scores only, no storms, no reteach plans",
        { level: "warn", engine: "sys" }
      );
    } else {
      const storms = this.recomputeStorms();
      this.redesignPlans(storms);
      this.emit(
        "maestro",
        `diagnostic layer restored — ${storms.length} storm${storms.length === 1 ? "" : "s"} · ${this.session.analysis.plans.length} plan${this.session.analysis.plans.length === 1 ? "" : "s"} re-designed from the policy table`,
        { level: "ok", engine: "sys" }
      );
    }
  }

  /** Design (or clear) intervention plans for the top storms from the policy table. */
  private redesignPlans(storms: Storm[]) {
    this.session.analysis.plans =
      this.session.ablated || !storms.length
        ? []
        : storms.slice(0, 4).map((s) => designIntervention(s, this.session.kit));
  }

  /** Called when a scan wave completes: design plans, narrate storms. */
  async finalize() {
    const storms = this.recomputeStorms();
    if (this.session.ablated) {
      this.session.analysis.plans = [];
      this.session.analysis.narratives = {};
      this.session.analysis.tips = {};
      this.emit("pathologist", `core-only mode — class clustering suppressed: ${this.session.students.size} students scored, raw results only`, {
        level: "warn",
        ms: 1,
      });
    } else {
      this.emit("pathologist", `class clustering complete — ${storms.length} misconception storm${storms.length === 1 ? "" : "s"} found across ${this.session.students.size} students`, {
        level: storms.length ? "warn" : "ok",
        ms: 3,
      });

      // Architect: station plans for the top 4 storms from the policy table
      this.emit("architect", `designing station plans for top ${Math.min(4, storms.length)} storms from the policy table`, { ms: 1 });
      this.redesignPlans(storms);

      for (let i = 0; i < Math.min(3, this.session.analysis.plans.length); i++) {
        const p = this.session.analysis.plans[i];
        this.session.analysis.tips[p.stormId] = COACHING_TIP;
        this.emit("architect", `plan ready: ${p.headline} · 3 stations`, {
          engine: "det",
          ms: 1,
          level: "ok",
          data: { plan: p.stormId },
        });
      }

      // Pathologist narrative for the top 2 storms (deterministic template)
      for (const s of storms.slice(0, 2)) {
        const mc = this.MC[s.misconceptionId];
        this.session.analysis.narratives[s.id] = `${s.size} students produced the same signature of "${mc.name}" across independent items — a conceptual gap, not careless slips.`;
        this.emit("pathologist", `storm narrative (template): ${s.misconceptionName} × ${s.size}`, {
          engine: "det",
          ms: 1,
          data: { storm: s.id },
        });
      }
    }

    // Herald: parent notes for live students (or a sample when demo)
    const targets = [...this.session.students.values()].filter((s) => s.live);
    const sample = targets.length ? targets : [...this.session.students.values()].slice(0, 3);
    for (const s of sample.slice(0, 5)) {
      this.draftHerald(s);
    }

    this.session.status = "complete";
    this.emit("maestro", `scan wave ${this.session.wave} complete — ${this.session.students.size} students · ${storms.length} storms · ${this.session.analysis.plans.length} plans · ${this.session.analysis.reviews.length} retrieval tasks scheduled${this.session.ablated ? " · CORE-ONLY" : ""}`, {
      engine: "sys",
      level: "ok",
    });
  }
}
