import { describe, expect, it } from "vitest";
import { scoreAnswer } from "../lib/engine/rubric";

describe("rubric scoring", () => {
  it("scores a correct mediant-item answer", () => {
    const r = scoreAnswer("q1", "11/12 because 12 is like the LCM of 3 and 4");
    expect(r.bucket).toBe("correct");
    expect(r.score).toBe(1);
  });

  it("diagnoses mediant addition with lexical confirmation", () => {
    const r = scoreAnswer("q1", "3/7 because you just add the tops and the bottoms");
    expect(r.bucket).toBe("diagnosed");
    expect(r.diagnosis?.misconceptionId).toBe("M-MEDIANT");
    expect(r.diagnosis?.confidence).toBeGreaterThan(0.9);
  });

  it("numeric-only mediant still detected (weaker confidence)", () => {
    const r = scoreAnswer("q1", "i got 3/7");
    expect(r.diagnosis?.misconceptionId).toBe("M-MEDIANT");
    expect(r.diagnosis?.confidence).toBeLessThan(0.9);
    expect(r.diagnosis?.numericMatch).toBe(true);
  });

  it("diagnoses the inverted flip on division", () => {
    const r = scoreAnswer("q4", "1/6. i flipped the first one, 1/3 x 1/2");
    expect(r.diagnosis?.misconceptionId).toBe("M-FLIP");
  });

  it("diagnoses subtractive reduction on simplification", () => {
    const r = scoreAnswer("q5", "2/4. take 2 off the top and 2 off the bottom");
    expect(r.diagnosis?.misconceptionId).toBe("M-REDSUB");
  });

  it("diagnoses whole-number bias on comparison items", () => {
    const r = scoreAnswer("q2", "3/11 is bigger because 11 is bigger than 7");
    expect(r.bucket).toBe("diagnosed");
    expect(r.diagnosis?.misconceptionId).toBe("M-WNB");
  });

  it("diagnoses gap thinking (equal claim)", () => {
    const r = scoreAnswer("q8", "they are equal, both are one away from the whole");
    expect(r.diagnosis?.misconceptionId).toBe("M-GAP");
  });

  it("classifies unclassifiable wrong answers honestly", () => {
    const r = scoreAnswer("q1", "7 i counted on my fingers");
    expect(r.bucket).toBe("undetected-error");
    expect(r.score).toBe(0);
  });

  it("uninterpretable stays uninterpretable", () => {
    const r = scoreAnswer("q1", "idk we never learned this");
    expect(r.bucket).toBe("uninterpretable");
  });

  it("lexical-only match is weak evidence, never a full diagnosis", () => {
    // student says "add tops" but the number is not the mediant
    const r = scoreAnswer("q1", "i got 5/8, add the tops and the bottoms");
    expect(r.diagnosis).not.toBeNull();
    expect(r.diagnosis!.confidence).toBeLessThan(0.5);
  });

  it("accepts decimal equivalents at half credit", () => {
    const r = scoreAnswer("q1", "0.9167");
    expect(r.score).toBeGreaterThan(0);
    expect(r.correct).toBe(true);
  });
});
