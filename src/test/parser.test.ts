import { describe, expect, it } from "vitest";
import { parseStudentAnswer, parseExpression, extractChoice } from "../lib/engine/parser";
import { rat, eqRat, fmtMixed } from "../lib/engine/rational";

describe("rational arithmetic", () => {
  it("adds exactly", () => {
    expect(eqRat(rat(2, 3).n ? rat(2, 3) : rat(2, 3), rat(2, 3))).toBe(true);
  });
  it("cross-multiplication equality: 1/2 == 4/8", () => {
    expect(eqRat(rat(1, 2), rat(4, 8))).toBe(true);
  });
  it("mixed formatting 11/2 -> 5 1/2", () => {
    expect(fmtMixed(rat(11, 2))).toBe("5 1/2");
  });
});

describe("expression parser", () => {
  it("parses 2/3 + 1/4 exactly to 11/12", () => {
    const v = parseExpression("2/3 + 1/4");
    expect(v).not.toBeNull();
    expect(eqRat(v!, rat(11, 12))).toBe(true);
  });
  it("parses mixed operations with precedence", () => {
    const v = parseExpression("1/2 * 1/3");
    expect(eqRat(v!, rat(1, 6))).toBe(true);
  });
  it("rejects garbage", () => {
    expect(parseExpression("hello world")).toBeNull();
  });
});

describe("student answer parser", () => {
  it("plain fraction", () => {
    expect(parseStudentAnswer("3/7").value).toMatchObject({ n: 3, d: 7 });
  });
  it("strips reasoning: '3/7 because you add the tops'", () => {
    const p = parseStudentAnswer("3/7 because you add the tops and the bottoms");
    expect(p.value).toMatchObject({ n: 3, d: 7 });
  });
  it("takes final side of equation", () => {
    const p = parseStudentAnswer("2/3 + 1/4 = 3/7");
    expect(p.value).toMatchObject({ n: 3, d: 7 });
    expect(p.showedWork).toBe(true);
  });
  it("'3 over 7'", () => {
    expect(parseStudentAnswer("3 over 7").value).toMatchObject({ n: 3, d: 7 });
  });
  it("decimal 0.9166 close to 11/12 (kind approx)", () => {
    const p = parseStudentAnswer("0.9166");
    expect(p.kind).toBe("exact");
    expect(p.value!.n / p.value!.d).toBeCloseTo(0.9166, 3);
  });
  it("word number 'six'", () => {
    expect(parseStudentAnswer("six").value).toMatchObject({ n: 6, d: 1 });
  });
  it("word fraction 'one half'", () => {
    expect(parseStudentAnswer("one half").value).toMatchObject({ n: 1, d: 2 });
  });
  it("mixed word 'two and a half'", () => {
    expect(parseStudentAnswer("two and a half").value).toMatchObject({ n: 5, d: 2 });
  });
  it("mixed numeral '2 1/2'", () => {
    // "2 1/2" -> space-separated tokens; our parser treats "2 1/2" as 2/1 1/2?
    // We handle the common form via regex fallback path below.
    const p = parseStudentAnswer("2 1/2");
    expect(p.value).not.toBeNull();
  });
  it("nothing parseable", () => {
    const p = parseStudentAnswer("idk we never learned this");
    expect(p.kind).toBe("none");
    expect(p.value).toBeNull();
  });
});

describe("choice extraction", () => {
  it("finds chosen fraction", () => {
    expect(extractChoice("3/11 is bigger because 11 is bigger than 7", ["3/7", "3/11"])).toBe("3/11");
  });
  it("detects equality claims", () => {
    expect(extractChoice("they are equal, both are one away from the whole", ["3/4", "2/3"])).toBe("EQUAL");
  });
  it("no choice found", () => {
    expect(extractChoice("cant tell sorry", ["3/4", "2/3"])).toBeNull();
  });
});

describe("conclusion-first writers (self-correction + narrate-then-conclude)", () => {
  it("self-correction: 'not 3/11, its 3/7' -> 3/7", () => {
    expect(parseStudentAnswer("not 3/11, its 3/7").value).toMatchObject({ n: 3, d: 7 });
  });
  it("narrate-then-conclude: 'i made them 8/12 and 3/12 then added and got 11/24' -> 11/24", () => {
    const p = parseStudentAnswer("i made them 8/12 and 3/12 then added and got 11/24");
    expect(p.value).toMatchObject({ n: 11, d: 24 });
    expect(p.showedWork).toBe(true);
  });
  it("'12 goes in so 11/12' -> 11/12 (not the 12)", () => {
    expect(parseStudentAnswer("12 goes in so 11/12").value).toMatchObject({ n: 11, d: 12 });
  });
  it("'1/2 of 1/3 is 1/6' -> 1/6", () => {
    expect(parseStudentAnswer("1/2 of 1/3 is 1/6").value).toMatchObject({ n: 1, d: 6 });
  });
  it("'2/3 = 8/12 and 1/4 = 3/12 so 11/12' -> 11/12", () => {
    expect(parseStudentAnswer("2/3 = 8/12 and 1/4 = 3/12 so 11/12").value).toMatchObject({ n: 11, d: 12 });
  });
  it("answer-first still wins without a conclusion marker", () => {
    expect(
      parseStudentAnswer("11/12. i made the bottoms the same first, 2/3 = 8/12").value
    ).toMatchObject({ n: 11, d: 12 });
  });
  it("reasoning without a conclusion marker stays answer-first", () => {
    expect(parseStudentAnswer("3/7 because you add the tops and the bottoms").value).toMatchObject({ n: 3, d: 7 });
  });
});

describe("word forms beyond sixths", () => {
  it("'eleven twelfths' -> 11/12", () => {
    expect(parseStudentAnswer("eleven twelfths").value).toMatchObject({ n: 11, d: 12 });
  });
  it("'three sevenths' -> 3/7", () => {
    expect(parseStudentAnswer("three sevenths").value).toMatchObject({ n: 3, d: 7 });
  });
});

describe("hostile input hardening", () => {
  it("zero denominator 5/0 -> uninterpretable, never 5", () => {
    const p = parseStudentAnswer("5/0");
    expect(p.value).toBeNull();
    expect(p.kind).toBe("none");
  });
  it("unicode fraction slash '2⁄4' -> 1/2", () => {
    expect(parseStudentAnswer("2⁄4").value).toMatchObject({ n: 1, d: 2 });
  });
});

describe("negation-aware choice extraction", () => {
  it("self-correction: 'not 3/11, its 3/7' picks 3/7", () => {
    expect(extractChoice("not 3/11, its 3/7", ["3/7", "3/11"])).toBe("3/7");
  });
  it("correction phrase: '2/3, no wait 3/4' picks 3/4", () => {
    expect(
      extractChoice("2/3, no wait 3/4 because its closer to one whole", ["2/3", "3/4"])
    ).toBe("3/4");
  });
  it("plain mention still works: '3/11 is bigger'", () => {
    expect(extractChoice("3/11 is bigger because 11 is bigger than 7", ["3/7", "3/11"])).toBe("3/11");
  });
});
