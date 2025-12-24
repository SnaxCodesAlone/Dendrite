/**
 * analysisPdf unit tests — the pure-logic parts of the report pipeline:
 * winansi sanitization, filename hygiene, the pre-marshalled ReportData
 * model, empty states, and the rendered byte output itself.
 */
import { describe, expect, it } from "vitest";
import {
  buildAnalysisPdf,
  buildReportData,
  renderAnalysisPdfBytes,
  reportFileName,
  sanitize,
} from "@/lib/report/analysisPdf";
import type { Snap } from "@/lib/types/console";
import { buildSampleSnap, SAMPLE_EXTRAS } from "../../../scripts/render-report-sample";

const snap = buildSampleSnap();

describe("sanitize — winansi gate for the standard-14 fonts", () => {
  it("maps arrows and comparison operators to safe ascii", () => {
    expect(sanitize("2/3 → 8/12")).toBe("2/3 -> 8/12");
    expect(sanitize("score ≥ 0.5")).toBe("score >= 0.5");
    expect(sanitize("stability ≤ 3")).toBe("stability <= 3");
    expect(sanitize("≈ 62%")).toBe("~ 62%");
  });

  it("strips emoji and demotes stray non-winansi bmp glyphs", () => {
    expect(sanitize("a🎉b")).toBe("ab"); // astral plane: gone entirely
    expect(sanitize("nice 🎉")).toBe("nice ");
    expect(sanitize("a∅b")).toBe("a-b"); // 0x2205 is not in cp1252
  });

  it("maps decorative marks to nothing or an asterisk", () => {
    expect(sanitize("✦spark")).toBe("spark");
    expect(sanitize("copied ✓")).toBe("copied *");
    expect(sanitize("★")).toBe("*");
  });

  it("keeps the punctuation the report actually uses", () => {
    expect(sanitize("students’ “own words”")).toBe("students’ “own words”");
    expect(sanitize("×3 · 4–5 — ok")).toBe("×3 · 4–5 — ok");
    expect(sanitize("first\nsecond")).toBe("first\nsecond"); // wrap survives
  });
});

describe("reportFileName", () => {
  it("builds the canonical name from a clean room code", () => {
    expect(reportFileName(snap)).toBe("dendrite-DEN-4721-analysis.pdf");
  });

  it("uppercases and dashes anything outside [A-Z0-9-]", () => {
    expect(reportFileName({ ...snap, code: "den 4721" })).toBe("dendrite-DEN-4721-analysis.pdf");
    expect(reportFileName({ ...snap, code: "a/b c" })).toBe("dendrite-A-B-C-analysis.pdf");
  });

  it("falls back when the code has no usable characters", () => {
    expect(reportFileName({ ...snap, code: "···" })).toBe("dendrite-ROOM-analysis.pdf");
  });
});

describe("buildReportData — the pre-marshalled model", () => {
  const data = buildReportData(snap, SAMPLE_EXTRAS);

  it("counts every section from the fixture", () => {
    expect(data.code).toBe("DEN-4721");
    expect(data.students).toHaveLength(28);
    expect(data.storms).toHaveLength(11);
    expect(data.plans).toHaveLength(4);
    expect(data.reviews).toHaveLength(8);
    expect(data.skillRows).toHaveLength(5);
    expect(data.metaChips).toHaveLength(7);
    expect(data.glanceChips).toHaveLength(8);
  });

  it("uses dossier-style case numbers and resolves skill names", () => {
    expect(data.storms[0].caseNo).toBe("ST-01");
    expect(data.storms[0].misconceptionName).toBe("Mediant addition");
    expect(data.storms[0].skillName).toBe("Adding fractions with unlike denominators");
  });

  it("derives glance stats from the roster (accuracy, diagnosed)", () => {
    const items = snap.students.reduce((a, s) => a + s.items, 0);
    const correct = snap.students.reduce((a, s) => a + s.correct, 0);
    const diagnosed = snap.students.reduce(
      (a, s) => a + Object.values(s.misconceptions).reduce((x, n) => x + n, 0),
      0
    );
    const chip = (label: string) =>
      data.glanceChips.find((c) => c.label === label)?.value as string;
    expect(chip("items scored")).toBe(String(items));
    expect(chip("accuracy")).toBe(`${Math.round((correct / items) * 100)}%`);
    expect(chip("diagnosed misconceptions")).toBe(String(diagnosed));
    expect(chip("reviews scheduled")).toBe("8");
  });

  it("resolves flagged misconception names from the storms", () => {
    const marcus = data.students.find((s) => s.name === "Marcus Reed");
    expect(marcus?.flagged).toEqual(["Mediant addition ×3", "Whole-number bias ×2"]);
    // resolvable names come lowercased? no — taxonomy casing stays as shipped
    expect(marcus?.weakestSkill).toBe("Adding fractions with unlike denominators");
  });

  it("renders unresolvable misconception ids as-is", () => {
    const ghost = structuredClone(snap);
    ghost.students[0].misconceptions = { "X-GHOST": 2 };
    const d = buildReportData(ghost);
    expect(d.students[0].flagged).toEqual(["X-GHOST ×2"]);
  });

  it("clamps mastery and severity into 0-100 even when fed garbage", () => {
    const wild = structuredClone(snap);
    wild.metrics.skillMastery["s1-simplify"] = 1.4; // 140% — corrupt
    wild.students[0].mastery = {
      "s1-simplify": 2.5,
      "s2-add-unlike": 2.5,
      "s3-multiply": 2.5,
      "s4-divide": 2.5,
      "s5-compare": 2.5,
    };
    wild.students[1].mastery = {
      "s1-simplify": -0.3,
      "s2-add-unlike": -0.3,
      "s3-multiply": -0.3,
      "s4-divide": -0.3,
      "s5-compare": -0.3,
    };
    wild.storms[0].severity = 1.7;
    const d = buildReportData(wild);
    expect(d.skillRows.find((r) => r.id === "s1-simplify")?.avgPct).toBe(100);
    expect(d.students[0].avgMasteryPct).toBe(100); // over-range clamps down
    expect(d.students[1].avgMasteryPct).toBe(0); // negative clamps up
    expect(d.storms[0].severityPct).toBe(100);
    for (const r of d.skillRows) {
      if (r.avgPct !== null) {
        expect(r.avgPct).toBeGreaterThanOrEqual(0);
        expect(r.avgPct).toBeLessThanOrEqual(100);
      }
    }
    for (const s of d.students) {
      if (s.avgMasteryPct !== null) {
        expect(s.avgMasteryPct).toBeGreaterThanOrEqual(0);
        expect(s.avgMasteryPct).toBeLessThanOrEqual(100);
      }
    }
  });

  it("marshals the ai extras: executive read + per-storm augment reads", () => {
    expect(data.aiSummary).not.toBeNull();
    expect(data.aiSummary?.provider).toBe("anthropic");
    expect(data.aiSummary?.model).toBe("claude-sonnet-4-5");
    expect(data.aiSummary?.text).toContain("Fraction-bar rebuild");
    const mediant = data.storms.find((s) => s.id === "s2-add-unlike::M-MEDIANT");
    expect(mediant?.read?.provider).toBe("anthropic");
    expect(mediant?.read?.text).toContain("mediant");
    // storms without a read stay honestly null
    expect(data.storms.find((s) => s.id === "s1-simplify::M-REDSUB")?.read).toBeNull();
  });

  it("drops an empty ai summary instead of rendering an empty box", () => {
    const d = buildReportData(snap, { aiSummary: { provider: "x", model: "y", text: "   " } });
    expect(d.aiSummary).toBeNull();
    const none = buildReportData(snap, {});
    expect(none.aiSummary).toBeNull();
  });

  it("shows the undetected column only when someone has undetected errors", () => {
    expect(data.showUndetected).toBe(true); // carlos silva: 2 undetected
    const clean = structuredClone(snap);
    for (const st of clean.students) st.undetected = 0;
    expect(buildReportData(clean).showUndetected).toBe(false);
  });
});

describe("buildReportData — empty and degraded states", () => {
  function emptied(s: Snap): Snap {
    const e = structuredClone(s);
    e.students = [];
    e.storms = [];
    e.plans = [];
    e.reviews = [];
    e.metrics = {
      ...e.metrics,
      students: 0,
      itemsScored: 0,
      accuracy: 0,
      diagnosedMisconceptions: 0,
      uninterpretable: 0,
      storms: 0,
      plans: 0,
      reviewsScheduled: 0,
      skillMastery: Object.fromEntries(e.kit.skills.map((sk) => [sk.id, null])),
    };
    return e;
  }

  it("handles a room with zero students, storms, plans and reviews", () => {
    const d = buildReportData(emptied(snap));
    expect(d.students).toHaveLength(0);
    expect(d.storms).toHaveLength(0);
    expect(d.plans).toHaveLength(0);
    expect(d.reviews).toHaveLength(0);
    expect(d.stormEmpty).toContain("No storms formed");
    expect(d.planEmpty).toBeTruthy();
    expect(d.rosterEmpty).toBeTruthy();
    expect(d.showUndetected).toBe(false);
    expect(d.skillRows.every((r) => r.avgPct === null && r.observed === 0)).toBe(true);
    expect(d.glanceChips.find((c) => c.label === "students")?.value).toBe("0");
    expect(d.glanceChips.find((c) => c.label === "accuracy")?.value).toBe("0%");
  });

  it("flags core-only mode in the header chips", () => {
    const abl = emptied(structuredClone(snap));
    abl.ablated = true;
    const d = buildReportData(abl);
    expect(d.ablated).toBe(true);
    expect(d.metaChips.find((c) => c.label === "mode")?.value).toBe("core-only");
    const full = buildReportData(snap);
    expect(full.ablated).toBe(false);
    expect(full.metaChips.find((c) => c.label === "mode")?.value).toBe("full pipeline");
  });
});

describe("renderAnalysisPdfBytes — real pdf output", () => {
  it("returns non-trivial bytes that start with %PDF", async () => {
    const bytes = await renderAnalysisPdfBytes(snap, SAMPLE_EXTRAS);
    expect(bytes.byteLength).toBeGreaterThan(20480); // 20 kb floor
    expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe("%PDF-");
  });

  it("renders the empty room without throwing", async () => {
    const e = structuredClone(snap);
    e.students = [];
    e.storms = [];
    e.plans = [];
    e.reviews = [];
    const bytes = await renderAnalysisPdfBytes(e);
    expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe("%PDF-");
    expect(bytes.byteLength).toBeGreaterThan(1000);
  });

  it("produces a real multi-page report for the fixture", () => {
    const doc = buildAnalysisPdf(snap, SAMPLE_EXTRAS);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(4);
  });
});
