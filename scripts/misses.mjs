import { scoreAnswer } from "../src/lib/engine/rubric.ts";
import { COHORT, resolveSeed } from "../src/lib/data/cohort.ts";
for (const seed of COHORT) {
  const answers = resolveSeed(seed);
  for (const [itemId, [bucket]] of Object.entries(seed.answers)) {
    if (bucket !== "correct") continue;
    const r = scoreAnswer(itemId, answers[itemId]);
    if (r.score < 0.5) console.log(`${seed.id}/${itemId} [${r.bucket}]: "${answers[itemId]}"`);
  }
}
