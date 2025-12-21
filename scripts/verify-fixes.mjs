// Verify every judge-reported bug is fixed, against the local dev server
const BASE = "http://127.0.0.1:3000";
const results = [];

async function check(name, fn) {
  try { await fn(); results.push(`PASS ${name}`); }
  catch (e) { results.push(`FAIL ${name}: ${e.message.slice(0, 100)}`); }
}
async function post(path, body) {
  const r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Zero-denominator no longer crashes (was HTTP 500)
await check("no crash on 5/0", async () => {
  const { status } = await post("/api/scan/DEN-4721/join", { name: "Zero Kid", answers: { q1: "5/0" } });
  if (status !== 200) throw new Error(`status ${status}`);
});
// 2. Non-string answers rejected cleanly
await check("non-string answers -> 400", async () => {
  const { status } = await post("/api/scan/DEN-4721/join", { name: "Type Kid", answers: { q1: 123 } });
  if (status !== 400) throw new Error(`status ${status}`);
});
// 3. Unknown item IDs dropped, not crashing
await check("unknown itemId ignored", async () => {
  const { status } = await post("/api/scan/DEN-4721/join", { name: "Ghost Kid", answers: { zzz: "1/2", q1: "11/12" } });
  if (status !== 200) throw new Error(`status ${status}`);
});
// 4. Parent note never calls a 0/8 student "strong" — join with all-wrong answers
await check("strength floor in parent note", async () => {
  const { data } = await post("/api/scan/DEN-4721/join", { name: "Floor Kid", answers: {
    q1: "3/7 because you add the tops and the bottoms", q2: "3/11 because 11 is bigger",
    q3: "2/5", q4: "1/6 i flipped the first one", q5: "2/4 i took 2 off each",
    q6: "3/7", q7: "2/10", q8: "they are equal, both are one away" } });
  const r = await fetch(BASE + "/api/scan/DEN-4721");
  const snap = await r.json();
  const note = snap.heralds.find((h) => h.studentName === "Floor Kid");
  if (!note) throw new Error("no parent note");
  if (/strong on/i.test(note.text)) throw new Error(`still says strong: ${note.text}`);
  if (!/still mapping|practice/i.test(note.text)) throw new Error(`no fallback: ${note.text}`);
});
// 5. Gap-thinking "equal" claim no longer scores correct (tie-first)
await check("gap thinking detected via tie language", async () => {
  const { data } = await post("/api/scan/DEN-4721/join", { name: "Gap Kid", answers: { q8: "same. 3/4 is one away and 2/3 is one away so they tie" } });
  if (data.correct > 0) throw new Error("tie answer scored correct");
});
// 6. Leading-answer parse: "11/12. i made the bottoms the same first, 2/3 = 8/12" scores correct
await check("leading-fraction answer parses", async () => {
  const { data } = await post("/api/scan/DEN-4721/join", { name: "Lead Kid", answers: { q1: "11/12. i made the bottoms the same first, 2/3 = 8/12 and 1/4 = 3/12, then 8+3 = 11" } });
  if (data.correct < 1) throw new Error(`correct=${data.correct}`);
});
// 7. Mixed numeral "2 1/2" on q4 (3 - 1/2 = 2 1/2, OPCONF) parses as 5/2
await check("mixed numeral parses", async () => {
  const { data } = await post("/api/scan/DEN-4721/join", { name: "Mixed Kid", answers: { q4: "2 1/2. 3 minus a half is 2 and a half" } });
  if (data.diagnosis?.name !== "Operation confusion") throw new Error(`diagnosis: ${data.diagnosis?.name}`);
});

// 8. Re-measure: healed answers are parseable — uninterpretable count must NOT explode
await sleep(3000);
await check("re-measure wave reads healed answers", async () => {
  const before = await (await fetch(BASE + "/api/scan/DEN-4721")).json();
  await post("/api/scan/DEN-4721/remeasure", {});
  await sleep(12000);
  const after = await (await fetch(BASE + "/api/scan/DEN-4721")).json();
  const scribeWarn = after.events.filter((e) => e.message.includes("could not read an answer for")).length;
  const scribeWarnBefore = before.events.filter((e) => e.message.includes("could not read an answer for")).length;
  // healed students now produce parseable answers: new unreadable warnings must stay low
  if (scribeWarn > scribeWarnBefore + 15) throw new Error(`unreadable exploded: ${scribeWarnBefore} -> ${scribeWarn}`);
});

console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
