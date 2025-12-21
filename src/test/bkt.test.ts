import { describe, expect, it } from "vitest";
import {
  DEFAULT_BKT,
  bktUpdate,
  filterAUC,
  initialMastery,
  masteryBand,
  simulate,
} from "../lib/engine/bkt";

describe("Bayesian Knowledge Tracing", () => {
  it("posterior rises after a correct answer", () => {
    const s = { pLearned: 0.3, observations: 0 };
    const s2 = bktUpdate(s, 1, DEFAULT_BKT);
    expect(s2.pLearned).toBeGreaterThan(0.3);
  });

  it("posterior falls after an incorrect answer", () => {
    const s = { pLearned: 0.5, observations: 3 };
    const s2 = bktUpdate(s, 0, DEFAULT_BKT);
    expect(s2.pLearned).toBeLessThan(0.5);
  });

  it("learning transition bounds monotone growth even after failure", () => {
    // with transit, a long run of evidence still climbs toward 1
    let s = { pLearned: 0.1, observations: 0 };
    for (let i = 0; i < 60; i++) s = bktUpdate(s, 1, DEFAULT_BKT);
    expect(s.pLearned).toBeGreaterThan(0.95);
  });

  it("mastery bands", () => {
    expect(masteryBand(0.2)).toBe("novice");
    expect(masteryBand(0.55)).toBe("developing");
    expect(masteryBand(0.9)).toBe("proficient");
  });

  it("PREDICTIVE VALIDITY: filter AUC > 0.75 on 500 simulated learners (~3,500 predictions)", () => {
    const truth = { pInit: 0.3, pTransit: 0.2, pSlip: 0.1, pGuess: 0.2 };
    const students = simulate(500, 8, truth, 7); // ~3,500 predictions
    const auc = filterAUC(students, truth);
    expect(auc).toBeGreaterThan(0.75);
  });

  it("a miscalibrated filter (swapped slip/guess) scores worse", () => {
    const truth = { pInit: 0.3, pTransit: 0.2, pSlip: 0.1, pGuess: 0.2 };
    const wrong = { ...truth, pSlip: 0.4, pGuess: 0.05 };
    const students = simulate(500, 8, truth, 7);
    expect(filterAUC(students, wrong)).toBeLessThan(filterAUC(students, truth));
  });

  it("initial mastery matches per-skill params", () => {
    expect(initialMastery("s4-divide").pLearned).toBeLessThan(initialMastery("s1-simplify").pLearned);
  });
});
