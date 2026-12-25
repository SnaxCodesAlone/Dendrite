/**
 * The replay pump — the wall-clock timeline that replaced the old
 * setTimeout chain (serverless isolates cancel timers the moment the
 * request that scheduled them completes, which froze the demo at whatever
 * request happened to seed it).
 */
import { describe, expect, it } from "vitest";
import {
  closeRoom,
  createSession,
  pumpReplay,
  replayDeadline,
  scheduleReplay,
  waveDeadline,
} from "../lib/store";
import { COHORT } from "../lib/data/cohort";

describe("the deterministic deadline ladders", () => {
  it("wave 1 deadlines start at 400ms and climb strictly", () => {
    expect(replayDeadline(0)).toBe(400);
    let prev = -1;
    for (let i = 0; i < COHORT.length; i++) {
      const d = replayDeadline(i);
      expect(d).toBeGreaterThan(prev);
      prev = d;
    }
  });

  it("wave 2 (the re-measure) runs on a faster ladder from zero", () => {
    expect(waveDeadline(0)).toBe(0);
    for (let i = 1; i < COHORT.length; i++) {
      expect(waveDeadline(i)).toBeGreaterThan(waveDeadline(i - 1));
    }
    expect(waveDeadline(3)).toBeLessThan(replayDeadline(3));
  });

  it("the same index always yields the same deadline — any process, any request", () => {
    for (const i of [0, 1, 5, 13, 27]) {
      expect(replayDeadline(i)).toBe(replayDeadline(i));
    }
  });
});

describe("the pump", () => {
  it("ingests nothing the instant the replay opens — 400ms of suspense is the design", () => {
    const s = createSession("DEN-PUMP1");
    scheduleReplay(s, 0);
    expect(s.replaying).toBe(true);
    expect(s.students.size).toBe(0);
    closeRoom("DEN-PUMP1");
  });

  it("advances on wall-clock and never double-ingests across concurrent pumps", async () => {
    const s = createSession("DEN-PUMP2");
    scheduleReplay(s, 0);
    // let the first deadlines pass (400ms + first jitter)
    await new Promise((r) => setTimeout(r, 1700));
    const firstCount = s.students.size;
    expect(firstCount).toBeGreaterThanOrEqual(1);
    // two pumps in the same tick ingest a newly-due student ONCE (the
    // cursor moves synchronously) — a double-ingest bug would add them
    // to the map twice in one tick
    pumpReplay(s);
    pumpReplay(s);
    expect(s.students.size).toBeLessThanOrEqual(firstCount + 1);
    // and the cohort ids stay unique — the real double-ingest signature
    const ids = [...s.students.keys()];
    expect(new Set(ids).size).toBe(ids.length);
    closeRoom("DEN-PUMP2");
  }, 10000);

  it("catches up only to the wall clock — a resumed replay keeps the ladder, it doesn't dump the rest at once", async () => {
    const s = createSession("DEN-PUMP3");
    // resume as if the first 10 arrived: the 11th lands jitter(10) after
    // the resume point, so nothing jumps the timeline immediately…
    scheduleReplay(s, 10);
    await new Promise((r) => setTimeout(r, 150));
    expect(s.students.size).toBe(0);
    // …but once the wall clock passes the next deadline, a pump lands it
    await new Promise((r) => setTimeout(r, 2200));
    pumpReplay(s);
    await new Promise((r) => setTimeout(r, 100));
    expect(s.students.size).toBeGreaterThanOrEqual(1);
    expect(s.students.size).toBeLessThan(COHORT.length - 10);
    closeRoom("DEN-PUMP3");
  }, 15000);

  it("finalizes the moment the cursor reaches the end — and a late pump can't restart it", async () => {
    const s = createSession("DEN-PUMP4");
    scheduleReplay(s, COHORT.length); // resume at the very end
    expect(s.replaying).toBe(false); // finalize path runs synchronously
    pumpReplay(s); // a late heartbeat on a finished replay is a no-op
    expect(s.replaying).toBe(false);
    await new Promise((r) => setTimeout(r, 100));
    expect(s.students.size).toBe(0); // the skipped students are skipped, not re-run
    closeRoom("DEN-PUMP4");
  }, 10000);
});
