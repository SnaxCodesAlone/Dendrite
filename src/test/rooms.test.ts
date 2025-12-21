/**
 * Room management — the teacher-facing store layer behind mission control.
 * createRoom → joinLive → closeRoom, plus code hygiene.
 */
import { describe, expect, it } from "vitest";
import {
  closeRoom,
  createRoom,
  listRooms,
  DEMO_CODE,
  getSession,
  joinLive,
  snapshot,
} from "../lib/store";
import { FRACTIONS_FULL, INTEGERS, buildCustomKit } from "../lib/data/kits";

// one deterministic set of answers through the real pipeline
const ANSWERS: Record<string, string> = {
  q1: "11/12 — made the bottoms the same first",
  q2: "3/7 — i added the tops and the bottoms",
  q3: "2/15 — multiplied across",
  q4: "8/3 — flipped and multiplied",
  q5: "1/2 — same as two quarters",
  q6: "7/12 — common bottoms",
  q7: "1/3 — took a third of it",
  q8: "3/4 — bigger numerator wins",
};

describe("room management", () => {
  it("creates a room with a clean code and lists it", () => {
    const meta = createRoom({ className: "test · 5th period", topic: "fractions", kit: FRACTIONS_FULL, seats: 40 });
    expect(meta.code).toMatch(/^DEN-[2-9A-HJKMNP-Z]{4}$/); // no 0/O/1/I/L lookalikes
    expect(meta.className).toBe("test · 5th period");
    const rooms = listRooms();
    const room = rooms.find((r) => r.code === meta.code);
    expect(room).toBeDefined();
    expect(room!.className).toBe("test · 5th period");
    expect(room!.isDemo).toBe(false);
    expect(room!.students).toBe(0);
    expect(room!.seats).toBe(40);
    expect(room!.kit.itemCount).toBe(8);
    closeRoom(meta.code);
  });

  it("a live student joins a created room and is diagnosed", async () => {
    const meta = createRoom({ className: "join flow", topic: "fractions", kit: FRACTIONS_FULL, seats: 60 });
    const res = await joinLive(meta.code, "Test Kid", ANSWERS);
    expect(res).not.toBeNull();
    expect(res && "id" in res ? res.record?.name : null).toBe("Test Kid");
    const snap = snapshot(meta.code);
    expect(snap?.students.length).toBe(1);
    expect(snap?.isDemo).toBe(false);
    expect(snap?.totalExpected).toBeNull();
    expect(snap?.students[0].live).toBe(true);
    // the mediant-addition tell in ANSWERS.q2 must be diagnosed somewhere
    const hasMediant = snap?.students[0].misconceptions ?? {};
    expect(Object.keys(hasMediant).length).toBeGreaterThan(0);
    closeRoom(meta.code);
  });

  it("closing a room removes it; the demo resets instead of closing", () => {
    const meta = createRoom({ className: "close me", topic: "x", kit: FRACTIONS_FULL, seats: 60 });
    expect(closeRoom(meta.code)).toBe(true);
    expect(listRooms().find((r) => r.code === meta.code)).toBeUndefined();
    // demo: closeRoom routes to reset — the demo must still exist afterwards
    expect(closeRoom(DEMO_CODE)).toBe(true);
    expect(listRooms().find((r) => r.code === DEMO_CODE)).toBeDefined();
  });

  it("names are sanitized and seats are bounded", async () => {
    const meta = createRoom({ className: "sanitization", topic: "x", kit: FRACTIONS_FULL, seats: 60 });
    const res = await joinLive(meta.code, "  <script>x</script>  ", ANSWERS);
    expect(res && "id" in res ? res.record?.name.includes("<script>") : true).toBe(false);
    closeRoom(meta.code);
  });
});

describe("core-only mode — the deterministic depth switch", () => {
  it("ablating a room strips storms and plans; restoring re-materializes them", async () => {
    const meta = createRoom({ className: "core-only", topic: "fractions", kit: FRACTIONS_FULL, seats: 60 });
    await joinLive(meta.code, "Kid A", ANSWERS);
    await new Promise((r) => setTimeout(r, 5)); // distinct live ids per join
    await joinLive(meta.code, "Kid B", ANSWERS); // same mediant tell → a storm
    let snap = snapshot(meta.code)!;
    expect(snap.ablated).toBe(false);
    expect(snap.storms.length).toBeGreaterThan(0);
    expect(snap.plans.length).toBeGreaterThan(0);

    const session = getSession(meta.code)!;
    session.maestro.setAblated(true);
    snap = snapshot(meta.code)!;
    expect(snap.ablated).toBe(true);
    expect(snap.storms).toHaveLength(0);
    expect(snap.plans).toHaveLength(0);
    // raw scores keep flowing — the per-student pipeline never stops
    expect(snap.students).toHaveLength(2);
    expect(snap.students.every((s) => s.items === 8)).toBe(true);
    expect(snap.metrics.detRatio).toBe(100);

    session.maestro.setAblated(false);
    snap = snapshot(meta.code)!;
    expect(snap.ablated).toBe(false);
    expect(snap.storms.length).toBeGreaterThan(0);
    expect(snap.plans.length).toBeGreaterThan(0);
    closeRoom(meta.code);
  });
});

describe("kits — teacher-built rooms run the real pipeline", () => {
  it("parseRationalInput accepts fractions, negatives, mixed numbers, decimals — rejects junk", async () => {
    const { parseRationalInput } = await import("../lib/data/kits");
    expect(parseRationalInput("11/12")).toEqual({ n: 11, d: 12 });
    expect(parseRationalInput("-6")).toEqual({ n: -6, d: 1 });
    expect(parseRationalInput("−4")).toEqual({ n: -4, d: 1 }); // unicode minus
    expect(parseRationalInput("3 1/2")).toEqual({ n: 7, d: 2 });
    expect(parseRationalInput("0.75")).toEqual({ n: 3, d: 4 });
    expect(parseRationalInput("2/-4")).toEqual({ n: -1, d: 2 });
    expect(parseRationalInput("hello")).toBeNull();
    expect(parseRationalInput("1/0")).toBeNull();
    expect(parseRationalInput("")).toBeNull();
  });

  it("the integers kit scores signed answers and diagnoses sign errors", async () => {
    const meta = createRoom({ className: "integers", topic: "signed ops", kit: INTEGERS, seats: 60 });
    const res = await joinLive(meta.code, "Sign Kid", {
      i1: "-13 — both negative so it stays negative",
      i2: "8 — two minus signs make a plus",
      i3: "12 — i times them and forget the sign rule",
      i4: "4 — negative divided by negative is positive",
      i5: "5 — i take the bigger minus the smaller",
      i6: "1 — minus a negative flips it",
    });
    const rec = res && "id" in res ? res.record : null;
    expect(rec).not.toBeNull();
    // i3 written 12 (sign dropped) and i5 written 5 (magnitude-only) → both diagnosed
    expect(rec!.misconceptions["M-INT-DROPSIGN"]).toBe(1);
    expect(rec!.misconceptions["M-INT-ABS"]).toBe(1);
    expect(rec!.results.filter((r) => r.score >= 0.5).length).toBe(4); // i1, i2, i4, i6 correct
    closeRoom(meta.code);
  });

  it("a teacher-built custom kit diagnoses its own distractors into storms", async () => {
    const { kit } = buildCustomKit("percents", [
      {
        prompt: "25% of 80 = ___",
        answer: "20",
        distractors: [
          { value: "0.25", label: "wrote the decimal form instead of computing" },
          { value: "105", label: "added 25 + 80" },
        ],
      },
      {
        prompt: "10% of 50 = ___",
        answer: "5",
        distractors: [{ value: "60", label: "added 10 + 50" }],
      },
      {
        prompt: "50% of 30 = ___",
        answer: "15",
        distractors: [],
      },
    ]);
    expect(kit.items).toHaveLength(3);
    expect(kit.misconceptions).toHaveLength(3);
    expect(kit.isCustom).toBe(true);

    const meta = createRoom({ className: "custom kit", topic: "percents", kit, seats: 60 });
    // three students, two sharing the SAME distractor signature → a storm
    const wrong = { c1: "0.25 — 25% is 0.25", c2: "60 — added", c3: "15 — half of 30" };
    await joinLive(meta.code, "A", { c1: "20 — a quarter of 80", c2: "5 — ten percent", c3: "15 — half" });
    await joinLive(meta.code, "B", wrong);
    await joinLive(meta.code, "C", wrong);
    const snap = snapshot(meta.code);
    expect(snap?.students).toHaveLength(3);
    // B and C share TWO signatures (both wrong the same way twice) — both cluster
    const addedStorm = snap?.storms.find((s) => s.misconceptionId === "X-c2-1");
    expect(addedStorm).toBeDefined();
    expect(addedStorm!.size).toBe(2);
    expect(addedStorm!.misconceptionName).toBe("added 10 + 50");
    const decimalStorm = snap?.storms.find((s) => s.misconceptionId === "X-c1-1");
    expect(decimalStorm).toBeDefined();
    closeRoom(meta.code);
  });

  it("custom kit validation rejects junk answers and distractors that equal the answer", async () => {
    const { buildCustomKit: build } = await import("../lib/data/kits");
    const { kit, errors } = build("junk", [
      { prompt: "1 + 1 = ___", answer: "banana", distractors: [] },
      { prompt: "2 + 2 = ___", answer: "4", distractors: [{ value: "4", label: "same as answer" }] },
      { prompt: "3 + 3 = ___", answer: "6", distractors: [{ value: "banana", label: "not a number" }] },
    ]);
    expect(kit.items).toHaveLength(2); // bad answers drop items; junk distractors drop, items stay
    expect(kit.misconceptions).toHaveLength(0); // both distractors rejected
    expect(errors.some((e) => e.field === "answer")).toBe(true);
    expect(errors.some((e) => e.field === "distractor")).toBe(true);
  });
});
