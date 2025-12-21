import { describe, expect, it } from "vitest";
import { scoreAnswer } from "../lib/engine/rubric";
import {
  fleschKincaid,
  heraldTemplate,
  scheduleReview,
} from "../lib/engine/advisors";
import { Maestro } from "../lib/engine/maestro";
import { COHORT, resolveSeed } from "../lib/data/cohort";
import { detectStorms } from "../lib/engine/pathologist";
import { masteryBand } from "../lib/engine/bkt";
import { FRACTIONS_FULL } from "../lib/data/kits";

describe("Gardener (FSRS)", () => {
  it("wrong answers -> short interval (Again ~ 1 day)", () => {
    const t = scheduleReview("s1", "A", "s2-add-unlike", 0, "redo item");
    expect(t.dueInDays).toBeLessThanOrEqual(2);
  });
  it("correct answers -> longer interval (Easy ~ 8 days)", () => {
    const t = scheduleReview("s1", "A", "s2-add-unlike", 1, "redo item");
    expect(t.dueInDays).toBeGreaterThanOrEqual(6);
  });
  it("every scheduled task carries memory state", () => {
    const t = scheduleReview("s1", "A", "s4-divide", 0, "redo item");
    expect(t.stability).toBeGreaterThan(0);
    expect(t.difficulty).toBeGreaterThan(0);
  });
});

describe("Cohort regression (Judge 2's test)", () => {
  it("intended-correct seeded answers score as correct (>= 95% agreement)", () => {
    let intended = 0;
    let agreed = 0;
    const misses: string[] = [];
    for (const seed of COHORT) {
      const answers = resolveSeed(seed);
      for (const [itemId, [bucket]] of Object.entries(seed.answers)) {
        if (bucket !== "correct") continue;
        intended++;
        const r = scoreAnswer(itemId, answers[itemId]);
        if (r.score >= 0.5) agreed++;
        else misses.push(`${seed.id}/${itemId}: "${answers[itemId].slice(0, 40)}" -> ${r.bucket}`);
      }
    }
    expect(intended).toBeGreaterThan(60);
    expect(agreed / intended).toBeGreaterThanOrEqual(0.95);
    if (misses.length) console.log("MISSES:\n" + misses.join("\n"));
  });

  it("intended signature answers are diagnosed (>= 80% agreement)", () => {
    let intended = 0;
    let agreed = 0;
    for (const seed of COHORT) {
      const answers = resolveSeed(seed);
      for (const [itemId, [bucket]] of Object.entries(seed.answers)) {
        if (!bucket.startsWith("M-")) continue;
        intended++;
        const r = scoreAnswer(itemId, answers[itemId]);
        if (r.diagnosis?.misconceptionId === bucket) agreed++;
      }
    }
    expect(intended).toBeGreaterThan(40);
    expect(agreed / intended).toBeGreaterThanOrEqual(0.8);
  });
});

describe("Herald (readability gate)", () => {
  it("template parent note passes the FK gate (<= 8)", () => {
    const d = heraldTemplate(fakeDiagnosis("Amara Okafor"), "parent");
    expect(d.passed).toBe(true);
    expect(d.gradeLevel).toBeLessThanOrEqual(8);
  });
  it("FK detects dense text", () => {
    expect(
      fleschKincaid("Notwithstanding the aforementioned computational pedagogical frameworks, the student's fractional misconceptions manifest pursuant to longitudinal deficit hypotheses.")
    ).toBeGreaterThan(10);
  });
  it("FK accepts simple text", () => {
    expect(fleschKincaid("Hi. Quick note on Sam's math work this week. Sam is doing well with shapes. A small gap showed up in fractions. Ten minutes of practice at home will help a lot.")).toBeLessThan(8);
  });
});

describe("Pathologist (storms)", () => {
  it("finds the seeded whole-number-bias cluster as class-level storms", async () => {
    const m = new Maestro("TEST"); // deterministic suite: pure rule-based code
    for (const seed of COHORT) {
      await m.ingest({ id: seed.id, name: seed.name, live: false }, resolveSeed(seed));
    }
    const storms = m.recomputeStorms();
    expect(storms.length).toBeGreaterThan(2);
    const mediant = storms.find((s) => s.misconceptionId === "M-MEDIANT");
    expect(mediant).toBeDefined();
    expect(mediant!.size).toBeGreaterThanOrEqual(5);
    // every storm cites verbatim evidence
    for (const s of storms) expect(s.students[0].quote.length).toBeGreaterThan(3);
  });

  it("single students showing a pattern do not form a storm", async () => {
    const m = new Maestro("TEST2");
    await m.ingest(
      { id: "x", name: "Solo Student", live: false },
      { q1: "3/7 because you add the tops and the bottoms" }
    );
    const storms = detectStorms([
      {
        studentId: "x",
        name: "Solo Student",
        results: [...m.session.students.values()][0].results,
        misconceptions: { "M-MEDIANT": 1 },
        undetected: [],
        mastery: {},
      },
    ]);
    expect(storms.length).toBe(0);
  });
});

describe("Maestro (full deterministic pipeline)", () => {
  it("processes the whole 28-student cohort deterministically", async () => {
    const m = new Maestro("TEST3");
    for (const seed of COHORT) {
      await m.ingest({ id: seed.id, name: seed.name, live: false }, resolveSeed(seed));
    }
    m.recomputeStorms();
    expect(m.session.students.size).toBe(28);
    const det = m.session.events.filter((e) => e.engine === "det").length;
    expect(det).toBeGreaterThan(150);
    // fully deterministic run: only the sys and det engines ever fire
    for (const e of m.session.events) {
      expect(e.engine === "det" || e.engine === "sys").toBe(true);
    }
    // everyone got BKT mastery states
    for (const st of m.session.students.values()) {
      expect(Object.keys(st.mastery).length).toBe(5);
    }
    // reviews were scheduled for missed skills
    expect(m.session.analysis.reviews.length).toBeGreaterThan(20);
  });

  it("storm members are band-aware for the Architect policy", async () => {
    const m = new Maestro("TEST4");
    for (const seed of COHORT) {
      await m.ingest({ id: seed.id, name: seed.name, live: false }, resolveSeed(seed));
    }
    m.recomputeStorms();
    // whole-number-bias cluster members should be novice/developing on compare
    const wnb = m.session.students.get("s17")!;
    const band = masteryBand(wnb.mastery["s5-compare"].pLearned);
    expect(["novice", "developing"]).toContain(band);
  });
});

describe("Core-only mode (the deterministic depth switch)", () => {
  it("an ablated run scores every student but produces no storms, plans, narratives, or tips", async () => {
    const m = new Maestro("TEST5", FRACTIONS_FULL, true);
    for (const seed of COHORT) {
      await m.ingest({ id: seed.id, name: seed.name, live: false }, resolveSeed(seed));
    }
    await m.finalize();
    // raw scores still flow: every student has results and mastery states
    expect(m.session.students.size).toBe(28);
    for (const st of m.session.students.values()) {
      expect(st.results.length).toBeGreaterThan(0);
      expect(Object.keys(st.mastery).length).toBe(5);
    }
    // ...but the class-level diagnostic layer is suppressed
    expect(m.recomputeStorms()).toHaveLength(0);
    expect(m.session.analysis.storms).toHaveLength(0);
    expect(m.session.analysis.plans).toHaveLength(0);
    expect(Object.keys(m.session.analysis.narratives)).toHaveLength(0);
    expect(Object.keys(m.session.analysis.tips)).toHaveLength(0);
    expect(m.session.events.some((e) => e.message.includes("CORE-ONLY MODE engaged"))).toBe(false); // only setAblated announces it
  });

  it("restoring the diagnostic layer re-materializes storms and plans instantly", async () => {
    const m = new Maestro("TEST6", FRACTIONS_FULL, true);
    for (const seed of COHORT) {
      await m.ingest({ id: seed.id, name: seed.name, live: false }, resolveSeed(seed));
    }
    m.setAblated(false);
    expect(m.session.ablated).toBe(false);
    const storms = m.session.analysis.storms;
    expect(storms.length).toBeGreaterThan(2); // evidence kept collecting while ablated
    expect(m.session.analysis.plans.length).toBeGreaterThan(0);
    expect(storms.find((s) => s.misconceptionId === "M-MEDIANT")).toBeDefined();
    expect(m.session.events.some((e) => e.message.includes("diagnostic layer restored"))).toBe(true);
    // and core-only strips the layer again
    m.setAblated(true);
    expect(m.session.ablated).toBe(true);
    expect(m.session.analysis.storms).toHaveLength(0);
    expect(m.session.analysis.plans).toHaveLength(0);
    expect(m.session.events.some((e) => e.message.includes("CORE-ONLY MODE engaged"))).toBe(true);
  });
});

function fakeDiagnosis(name: string) {
  return {
    studentId: "x",
    name,
    results: [],
    misconceptions: { "M-MEDIANT": 2 },
    undetected: [],
    mastery: {
      "s2-add-unlike": { p: 0.2, band: "novice" },
      "s3-multiply": { p: 0.8, band: "proficient" },
    },
  };
}
